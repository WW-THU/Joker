import Peer, { type DataConnection } from 'peerjs';
import type {
  CreateRoomPayload,
  JoinRoomPayload,
  PlayerActionPayload,
  RebuyPayload,
  ReconnectPayload,
  RoomAuthResponse,
  RoomConfig,
  RoomStateView,
} from '@shared/types';
import { secureRandomInt } from '@engine/deck';
import { PokerTableEngine } from '@engine/gameEngine';
import type { RoomTransport, SimpleAck } from './types';

const ROOM_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'joker-holdem-v1-';
const AUTO_NEXT_HAND_MS = 5000;
const AUTO_RUNOUT_STEP_MS = 1100;

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.miwifi.com:3478' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

type WireMessage =
  | { type: 'req'; reqId: string; event: string; payload?: unknown }
  | { type: 'ack'; reqId: string; res: unknown }
  | { type: 'state'; state: RoomStateView }
  | { type: 'ping' }
  | { type: 'pong' };

function randomHex(byteLen: number): string {
  const bytes = new Uint8Array(byteLen);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[secureRandomInt(ROOM_CODE_CHARS.length)];
  }
  return code;
}

function hostPeerIdForRoom(roomCode: string): string {
  return `${PEER_PREFIX}${roomCode.trim().toUpperCase()}`;
}

export class P2PRoomTransport implements RoomTransport {
  public readonly mode = 'p2p' as const;

  private stateListeners = new Set<(state: RoomStateView) => void>();
  private reconnectListeners = new Set<() => void>();

  // Active role
  private role: 'idle' | 'host' | 'guest' = 'idle';
  private peer: Peer | null = null;

  // Host state
  private engine: PokerTableEngine | null = null;
  private hostPlayerId: string | null = null;
  private connToPlayer = new Map<string, string>();
  private playerToConn = new Map<string, DataConnection>();
  private turnTimer: number | null = null;
  private turnDeadline: number | null = null;
  private runoutTimer: number | null = null;
  private nextHandTimer: number | null = null;
  private autoNextHandAt: number | null = null;

  // Guest state
  private hostConn: DataConnection | null = null;
  private pendingAcks = new Map<string, (res: unknown) => void>();
  private pingTimer: number | null = null;

  private beforeUnloadHandler = (e: BeforeUnloadEvent) => {
    if (this.role === 'host' && this.engine && this.engine.phase !== 'finished') {
      e.preventDefault();
      e.returnValue = '你是当前房主，关闭页面会导致房间解散，确定离开吗？';
    }
  };

  public onState(listener: (state: RoomStateView) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public onReconnectNeeded(listener: () => void): () => void {
    this.reconnectListeners.add(listener);
    queueMicrotask(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }

  private emitLocalState(state: RoomStateView): void {
    for (const fn of this.stateListeners) {
      fn(state);
    }
  }

  private clearAllTimers(): void {
    if (this.turnTimer !== null) {
      window.clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    this.turnDeadline = null;
    if (this.runoutTimer !== null) {
      window.clearTimeout(this.runoutTimer);
      this.runoutTimer = null;
    }
    if (this.nextHandTimer !== null) {
      window.clearTimeout(this.nextHandTimer);
      this.nextHandTimer = null;
    }
    this.autoNextHandAt = null;
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTurnTimer(): void {
    if (this.turnTimer !== null) {
      window.clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    this.turnDeadline = null;
  }

  private clearNextHandTimer(): void {
    if (this.nextHandTimer !== null) {
      window.clearTimeout(this.nextHandTimer);
      this.nextHandTimer = null;
    }
    this.autoNextHandAt = null;
  }

  private teardown(): void {
    window.removeEventListener('beforeunload', this.beforeUnloadHandler);
    this.clearAllTimers();

    for (const resolve of this.pendingAcks.values()) {
      resolve({ ok: false, error: '连接已断开' });
    }
    this.pendingAcks.clear();

    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }

    for (const conn of this.playerToConn.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.playerToConn.clear();
    this.connToPlayer.clear();

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    this.engine = null;
    this.hostPlayerId = null;
    this.role = 'idle';
  }

  private broadcastHostState(): void {
    if (!this.engine || !this.hostPlayerId) return;

    const extras = {
      turnDeadline: this.turnDeadline,
      autoNextHandAt: this.autoNextHandAt,
    };

    // Update host's own UI immediately
    this.emitLocalState(this.engine.getStateViewForPlayer(this.hostPlayerId, extras));

    // Send per-player sanitized view to every connected guest
    for (const [playerId, conn] of this.playerToConn.entries()) {
      if (conn.open) {
        try {
          const view = this.engine.getStateViewForPlayer(playerId, extras);
          conn.send({ type: 'state', state: view } satisfies WireMessage);
        } catch {
          // ignore transient send error
        }
      }
    }
  }

  private syncHostAutomation(): void {
    const engine = this.engine;
    if (!engine) return;

    // 1. Stepped auto-runout when All-In
    if (engine.phase === 'playing' && engine.autoRunoutPending) {
      this.clearTurnTimer();
      this.clearNextHandTimer();
      if (this.runoutTimer === null) {
        this.runoutTimer = window.setTimeout(() => {
          this.runoutTimer = null;
          if (!this.engine) return;
          this.engine.stepAutoRunout();
          this.syncHostAutomation();
          this.broadcastHostState();
        }, AUTO_RUNOUT_STEP_MS);
      }
      return;
    }

    // 2. Optional turn timer
    if (engine.phase === 'playing' && engine.turnPlayerId) {
      this.clearNextHandTimer();
      this.clearTurnTimer();
      const timeoutSec = engine.config.turnTimeoutSec;
      if (timeoutSec > 0) {
        const expectedTurnId = engine.turnPlayerId;
        const expectedHand = engine.handNumber;
        this.turnDeadline = Date.now() + timeoutSec * 1000;
        this.turnTimer = window.setTimeout(() => {
          this.turnTimer = null;
          this.turnDeadline = null;
          if (
            this.engine &&
            this.engine.phase === 'playing' &&
            this.engine.handNumber === expectedHand &&
            this.engine.turnPlayerId === expectedTurnId
          ) {
            const p = this.engine.players.get(expectedTurnId);
            if (p) {
              this.engine.addLog(`${p.nickname} 行动超时，系统自动处理`, 'system');
            }
            this.engine.performTimeoutAction(expectedTurnId);
            this.syncHostAutomation();
            this.broadcastHostState();
          }
        }, timeoutSec * 1000);
      }
      return;
    }

    // 3. Auto next hand countdown
    if (engine.phase === 'hand_result') {
      this.clearTurnTimer();
      if (this.nextHandTimer === null) {
        this.autoNextHandAt = Date.now() + AUTO_NEXT_HAND_MS;
        this.nextHandTimer = window.setTimeout(() => {
          this.nextHandTimer = null;
          this.autoNextHandAt = null;
          if (this.engine && this.engine.phase === 'hand_result') {
            this.engine.startNextHand();
            this.syncHostAutomation();
            this.broadcastHostState();
          }
        }, AUTO_NEXT_HAND_MS);
      }
      return;
    }

    // 4. Lobby / paused / finished
    this.clearTurnTimer();
    this.clearNextHandTimer();
    if (this.runoutTimer !== null) {
      window.clearTimeout(this.runoutTimer);
      this.runoutTimer = null;
    }
  }

  private bindGuestConnection(conn: DataConnection, playerId: string): void {
    const prevConn = this.playerToConn.get(playerId);
    if (prevConn && prevConn.peer !== conn.peer) {
      this.connToPlayer.delete(prevConn.peer);
      try {
        prevConn.close();
      } catch {
        // ignore
      }
    }

    this.connToPlayer.set(conn.peer, playerId);
    this.playerToConn.set(playerId, conn);
    const player = this.engine?.players.get(playerId);
    if (player) {
      player.connected = true;
    }
  }

  private handleHostIncomingConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      const msg = raw as WireMessage;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'ping') {
        if (conn.open) conn.send({ type: 'pong' } satisfies WireMessage);
        return;
      }

      if (msg.type !== 'req') return;

      const reply = (res: unknown) => {
        if (conn.open) {
          conn.send({ type: 'ack', reqId: msg.reqId, res } satisfies WireMessage);
        }
      };

      const engine = this.engine;
      if (!engine) {
        reply({ ok: false, error: '房间未就绪' });
        return;
      }

      switch (msg.event) {
        case 'room:join': {
          const payload = msg.payload as JoinRoomPayload;
          if (payload?.sessionToken) {
            const existing = Array.from(engine.players.values()).find(
              (p) => p.token === payload.sessionToken
            );
            if (existing) {
              this.bindGuestConnection(conn, existing.id);
              reply({
                ok: true,
                roomCode: engine.roomCode,
                playerId: existing.id,
                sessionToken: existing.token,
              } satisfies RoomAuthResponse);
              this.broadcastHostState();
              return;
            }
          }

          const nickname = (payload?.nickname ?? '').trim();
          if (!nickname) {
            reply({ ok: false, error: '请输入你的昵称' });
            return;
          }

          const playerId = randomHex(8);
          const sessionToken = randomHex(16);
          engine.addPlayer({
            id: playerId,
            token: sessionToken,
            nickname,
            avatar: payload.avatar || '🐼',
            isHost: false,
          });
          this.bindGuestConnection(conn, playerId);
          reply({
            ok: true,
            roomCode: engine.roomCode,
            playerId,
            sessionToken,
          } satisfies RoomAuthResponse);
          this.broadcastHostState();
          return;
        }

        case 'room:reconnect': {
          const payload = msg.payload as ReconnectPayload;
          const existing = Array.from(engine.players.values()).find(
            (p) => p.token === payload?.sessionToken
          );
          if (!existing) {
            reply({ ok: false, error: '未找到历史会话，请重新输入昵称加入' });
            return;
          }
          this.bindGuestConnection(conn, existing.id);
          reply({
            ok: true,
            roomCode: engine.roomCode,
            playerId: existing.id,
            sessionToken: existing.token,
          } satisfies RoomAuthResponse);
          this.broadcastHostState();
          return;
        }

        case 'game:action': {
          const pid = this.connToPlayer.get(conn.peer);
          if (!pid) return reply({ ok: false, error: '未加入房间' });
          const payload = msg.payload as PlayerActionPayload;
          const res = engine.performAction(pid, payload.action, payload.amount);
          reply(res);
          if (res.ok) {
            this.syncHostAutomation();
            this.broadcastHostState();
          }
          return;
        }

        case 'room:sit': {
          const pid = this.connToPlayer.get(conn.peer);
          if (!pid) return reply({ ok: false, error: '未加入房间' });
          const res = engine.requestSeat(pid, msg.payload as number | undefined);
          reply(res);
          if (res.ok) this.broadcastHostState();
          return;
        }

        case 'room:stand': {
          const pid = this.connToPlayer.get(conn.peer);
          if (!pid) return reply({ ok: false, error: '未加入房间' });
          const res = engine.standUpToSpectate(pid);
          reply(res);
          if (res.ok) this.broadcastHostState();
          return;
        }

        case 'room:show_cards': {
          const pid = this.connToPlayer.get(conn.peer);
          if (!pid) return reply({ ok: false });
          const ok = engine.showFoldWinnerCards(pid);
          reply({ ok });
          if (ok) this.broadcastHostState();
          return;
        }

        case 'room:leave': {
          this.detachGuestConn(conn);
          reply({ ok: true });
          return;
        }

        default:
          reply({ ok: false, error: '不支持的操作' });
      }
    });

    conn.on('close', () => {
      this.detachGuestConn(conn);
    });

    conn.on('error', () => {
      this.detachGuestConn(conn);
    });
  }

  private detachGuestConn(conn: DataConnection): void {
    const pid = this.connToPlayer.get(conn.peer);
    if (!pid) return;
    this.connToPlayer.delete(conn.peer);
    const current = this.playerToConn.get(pid);
    if (current && current.peer === conn.peer) {
      this.playerToConn.delete(pid);
      const player = this.engine?.players.get(pid);
      if (player) {
        player.connected = false;
        this.broadcastHostState();
      }
    }
  }

  public async createRoom(payload: CreateRoomPayload): Promise<RoomAuthResponse> {
    const nickname = (payload.nickname ?? '').trim();
    if (!nickname) {
      return { ok: false, error: '请输入你的昵称' };
    }

    this.teardown();
    const roomCode = generateRoomCode();
    const peerId = hostPeerIdForRoom(roomCode);

    return new Promise<RoomAuthResponse>((resolve) => {
      let settled = false;
      const peer = new Peer(peerId, {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });

      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.teardown();
          resolve({
            ok: false,
            error: '连接公共信令服务器超时，请检查网络后重试',
          });
        }
      }, 15000);

      peer.on('open', () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);

        const engine = new PokerTableEngine(roomCode, payload.config);
        const playerId = randomHex(8);
        const sessionToken = randomHex(16);
        engine.addPlayer({
          id: playerId,
          token: sessionToken,
          nickname,
          avatar: payload.avatar || '🦊',
          isHost: true,
        });

        this.role = 'host';
        this.peer = peer;
        this.engine = engine;
        this.hostPlayerId = playerId;

        window.addEventListener('beforeunload', this.beforeUnloadHandler);

        peer.on('connection', (conn) => {
          this.handleHostIncomingConnection(conn);
        });

        peer.on('disconnected', () => {
          if (this.peer && !this.peer.destroyed) {
            try {
              this.peer.reconnect();
            } catch {
              // ignore
            }
          }
        });

        this.broadcastHostState();
        resolve({ ok: true, roomCode, playerId, sessionToken });
      });

      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          this.teardown();
          resolve({
            ok: false,
            error: `建房连接失败（${err.type || 'network'}），请重试`,
          });
        }
      });
    });
  }

  private connectToHost(roomCode: string): Promise<{ ok: boolean; error?: string }> {
    this.teardown();
    const hostPeerId = hostPeerIdForRoom(roomCode);

    return new Promise((resolve) => {
      let settled = false;
      const peer = new Peer({
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });

      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.teardown();
          resolve({
            ok: false,
            error: '连接房主超时：请确认房间号正确、房主页面保持打开，或稍后重试',
          });
        }
      }, 15000);

      peer.on('open', () => {
        const conn = peer.connect(hostPeerId, { reliable: true });

        conn.on('open', () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeout);

          this.role = 'guest';
          this.peer = peer;
          this.hostConn = conn;

          this.pingTimer = window.setInterval(() => {
            if (this.hostConn?.open) {
              try {
                this.hostConn.send({ type: 'ping' } satisfies WireMessage);
              } catch {
                // ignore
              }
            }
          }, 10000);

          resolve({ ok: true });
        });

        conn.on('data', (raw) => {
          const msg = raw as WireMessage;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'state') {
            this.emitLocalState(msg.state);
          } else if (msg.type === 'ack') {
            const cb = this.pendingAcks.get(msg.reqId);
            if (cb) {
              this.pendingAcks.delete(msg.reqId);
              cb(msg.res);
            }
          }
        });

        conn.on('close', () => {
          for (const cb of this.pendingAcks.values()) {
            cb({ ok: false, error: '与房主连接已断开' });
          }
          this.pendingAcks.clear();
        });

        conn.on('error', () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            this.teardown();
            resolve({ ok: false, error: '无法连接到房主，请检查房间号或网络环境' });
          }
        });
      });

      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          this.teardown();
          const msg =
            err.type === 'peer-unavailable'
              ? '房间不存在或房主已关闭网页，请核对房间号'
              : `连接房间失败（${err.type || 'network'}），请稍后重试`;
          resolve({ ok: false, error: msg });
        }
      });
    });
  }

  private sendGuestRequest<T>(event: string, payload?: unknown): Promise<T> {
    return new Promise<T>((resolve) => {
      if (!this.hostConn || !this.hostConn.open) {
        resolve({ ok: false, error: '与房主连接已断开，请刷新重连' } as T);
        return;
      }
      const reqId = randomHex(6);
      const timer = window.setTimeout(() => {
        if (this.pendingAcks.has(reqId)) {
          this.pendingAcks.delete(reqId);
          resolve({ ok: false, error: '房主响应超时，请重试' } as T);
        }
      }, 10000);

      this.pendingAcks.set(reqId, (res) => {
        window.clearTimeout(timer);
        resolve(res as T);
      });

      try {
        this.hostConn.send({ type: 'req', reqId, event, payload } satisfies WireMessage);
      } catch {
        window.clearTimeout(timer);
        this.pendingAcks.delete(reqId);
        resolve({ ok: false, error: '发送失败，请重试' } as T);
      }
    });
  }

  public async joinRoom(payload: JoinRoomPayload): Promise<RoomAuthResponse> {
    const code = (payload.roomCode ?? '').trim().toUpperCase();
    if (!code) return { ok: false, error: '请输入 6 位房间号' };

    const connRes = await this.connectToHost(code);
    if (!connRes.ok) {
      return { ok: false, error: connRes.error };
    }
    return this.sendGuestRequest<RoomAuthResponse>('room:join', {
      ...payload,
      roomCode: code,
    });
  }

  public async reconnectRoom(payload: ReconnectPayload): Promise<RoomAuthResponse> {
    const code = (payload.roomCode ?? '').trim().toUpperCase();
    if (!code || !payload.sessionToken) {
      return { ok: false, error: '无效重连参数' };
    }
    // If we are already the active host for this room, just re-emit state
    if (this.role === 'host' && this.engine?.roomCode === code && this.hostPlayerId) {
      this.broadcastHostState();
      return {
        ok: true,
        roomCode: code,
        playerId: this.hostPlayerId,
        sessionToken: payload.sessionToken,
      };
    }

    const connRes = await this.connectToHost(code);
    if (!connRes.ok) {
      return { ok: false, error: connRes.error };
    }
    return this.sendGuestRequest<RoomAuthResponse>('room:reconnect', {
      roomCode: code,
      sessionToken: payload.sessionToken,
    });
  }

  public async startGame(): Promise<SimpleAck> {
    if (this.role === 'host' && this.engine && this.hostPlayerId) {
      const res = this.engine.startGame(this.hostPlayerId);
      if (res.ok) {
        this.syncHostAutomation();
        this.broadcastHostState();
      }
      return res;
    }
    return { ok: false, error: '只有房主可以开始游戏' };
  }

  public async nextHand(): Promise<SimpleAck> {
    if (this.role === 'host' && this.engine) {
      if (this.engine.phase !== 'hand_result' && this.engine.phase !== 'paused_for_rebuy') {
        return { ok: false, error: '当前阶段无法开始下一手' };
      }
      this.clearNextHandTimer();
      const res = this.engine.startNextHand();
      if (res.ok) {
        this.syncHostAutomation();
        this.broadcastHostState();
      }
      return res;
    }
    return { ok: false, error: '只有房主可以开始下一手' };
  }

  public async performAction(payload: PlayerActionPayload): Promise<SimpleAck> {
    if (this.role === 'host' && this.engine && this.hostPlayerId) {
      const res = this.engine.performAction(this.hostPlayerId, payload.action, payload.amount);
      if (res.ok) {
        this.syncHostAutomation();
        this.broadcastHostState();
      }
      return res;
    }
    return this.sendGuestRequest<SimpleAck>('game:action', payload);
  }

  public async sit(preferredSeat?: number): Promise<SimpleAck> {
    if (this.role === 'host' && this.engine && this.hostPlayerId) {
      const res = this.engine.requestSeat(this.hostPlayerId, preferredSeat);
      if (res.ok) this.broadcastHostState();
      return res;
    }
    return this.sendGuestRequest<SimpleAck>('room:sit', preferredSeat);
  }

  public async stand(): Promise<SimpleAck> {
    if (this.role === 'host' && this.engine && this.hostPlayerId) {
      const res = this.engine.standUpToSpectate(this.hostPlayerId);
      if (res.ok) this.broadcastHostState();
      return res;
    }
    return this.sendGuestRequest<SimpleAck>('room:stand');
  }

  public async rebuy(payload: RebuyPayload): Promise<SimpleAck> {
    if (this.role === 'host' && this.engine && this.hostPlayerId) {
      const res = this.engine.grantHostRebuy(
        this.hostPlayerId,
        payload.targetPlayerId,
        payload.amount
      );
      if (res.ok) this.broadcastHostState();
      return res;
    }
    return { ok: false, error: '只有房主可以进行补码操作' };
  }

  public async endGame(): Promise<SimpleAck> {
    if (this.role === 'host' && this.engine) {
      this.clearAllTimers();
      this.engine.finishGame('房主提前结束了本场对局');
      this.broadcastHostState();
      return { ok: true };
    }
    return { ok: false, error: '只有房主可以结束本场对局' };
  }

  public async resetGame(newConfig?: Partial<RoomConfig>): Promise<SimpleAck> {
    if (this.role === 'host' && this.engine && this.hostPlayerId) {
      this.clearAllTimers();
      const res = this.engine.resetForNewGame(this.hostPlayerId, newConfig);
      if (res.ok) this.broadcastHostState();
      return res;
    }
    return { ok: false, error: '只有房主可以重新开局' };
  }

  public async showCards(): Promise<{ ok: boolean }> {
    if (this.role === 'host' && this.engine && this.hostPlayerId) {
      const ok = this.engine.showFoldWinnerCards(this.hostPlayerId);
      if (ok) this.broadcastHostState();
      return { ok };
    }
    return this.sendGuestRequest<{ ok: boolean }>('room:show_cards');
  }

  public leaveRoom(): void {
    if (this.role === 'guest' && this.hostConn?.open) {
      try {
        this.hostConn.send({ type: 'req', reqId: 'leave', event: 'room:leave' } satisfies WireMessage);
      } catch {
        // ignore
      }
    }
    this.teardown();
  }
}
