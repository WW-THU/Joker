import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioc, type Socket } from 'socket.io-client';
import type { RoomAuthResponse, RoomStateView } from '../../../shared/types.js';
import { createPokerServer } from '../../index.js';

function waitForState(
  socket: Socket,
  predicate: (state: RoomStateView) => boolean,
  timeoutMs = 5000
): Promise<RoomStateView> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('room:state', handler);
      reject(new Error('Timed out waiting for matching room:state'));
    }, timeoutMs);

    const handler = (state: RoomStateView) => {
      if (predicate(state)) {
        clearTimeout(timer);
        socket.off('room:state', handler);
        resolve(state);
      }
    };
    socket.on('room:state', handler);
  });
}

describe('Live Socket.IO Multiplayer Room Flow', () => {
  const srv = createPokerServer();
  let baseUrl = '';

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      srv.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = srv.httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    srv.roomManager.dispose();
    await new Promise<void>((resolve) => srv.io.close(() => resolve()));
  });

  it('runs create -> join -> start -> anti-cheat -> fold -> reconnect -> settlement end-to-end', async () => {
    const hostSocket = ioc(baseUrl, { transports: ['websocket'] });
    const guestSocket = ioc(baseUrl, { transports: ['websocket'] });

    await Promise.all([
      new Promise<void>((r) => hostSocket.once('connect', () => r())),
      new Promise<void>((r) => guestSocket.once('connect', () => r())),
    ]);

    // 1. Host creates room (1 hand limit, escalating blinds enabled)
    const createRes = await new Promise<RoomAuthResponse>((resolve) => {
      hostSocket.emit(
        'room:create',
        {
          nickname: '房主小明',
          avatar: '🦊',
          config: {
            roomName: '测试好友局',
            maxPlayers: 9,
            initialChips: 1000,
            smallBlind: 10,
            bigBlind: 20,
            blindMode: 'escalating',
            blindIntervalHands: 5,
            totalHands: 1,
            allowHostRebuy: true,
            turnTimeoutSec: 0,
          },
        },
        resolve
      );
    });
    expect(createRes.ok).toBe(true);
    expect(createRes.roomCode).toHaveLength(6);

    // 2. Guest joins via roomCode
    const joinRes = await new Promise<RoomAuthResponse>((resolve) => {
      guestSocket.emit(
        'room:join',
        {
          roomCode: createRes.roomCode,
          nickname: '好友小红',
          avatar: '🐼',
        },
        resolve
      );
    });
    expect(joinRes.ok).toBe(true);

    // 3. Host starts game; verify anti-cheat hole card isolation on both clients
    const hostPlayPromise = waitForState(hostSocket, (s) => s.phase === 'playing');
    const guestPlayPromise = waitForState(guestSocket, (s) => s.phase === 'playing');

    const startRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      hostSocket.emit('room:start', resolve);
    });
    expect(startRes.ok).toBe(true);

    const [hostView, guestView] = await Promise.all([hostPlayPromise, guestPlayPromise]);
    expect(hostView.handNumber).toBe(1);
    expect(hostView.players.find((p) => p.id === createRes.playerId)?.holeCards).toHaveLength(2);
    expect(hostView.players.find((p) => p.id === joinRes.playerId)?.holeCards).toBeNull();
    expect(guestView.players.find((p) => p.id === joinRes.playerId)?.holeCards).toHaveLength(2);
    expect(guestView.players.find((p) => p.id === createRes.playerId)?.holeCards).toBeNull();

    // 4. Guest disconnects and reconnects with sessionToken -> restores hole cards!
    guestSocket.disconnect();
    const guestReconnected = ioc(baseUrl, { transports: ['websocket'] });
    await new Promise<void>((r) => guestReconnected.once('connect', () => r()));

    const reconnStatePromise = waitForState(guestReconnected, (s) => s.phase === 'playing');
    const reconnRes = await new Promise<RoomAuthResponse>((resolve) => {
      guestReconnected.emit(
        'room:reconnect',
        { roomCode: createRes.roomCode, sessionToken: joinRes.sessionToken },
        resolve
      );
    });
    expect(reconnRes.ok).toBe(true);
    const reconnState = await reconnStatePromise;
    expect(reconnState.players.find((p) => p.id === joinRes.playerId)?.holeCards).toHaveLength(2);

    // 5. Turn player folds -> hand finishes -> host advances -> hits totalHands=1 -> finished with settlement
    const resultPromise = waitForState(hostSocket, (s) => s.phase === 'hand_result');
    const actorSocket = hostView.turnPlayerId === createRes.playerId ? hostSocket : guestReconnected;
    const foldRes = await new Promise<{ ok: boolean }>((resolve) => {
      actorSocket.emit('game:action', { action: 'fold' }, resolve);
    });
    expect(foldRes.ok).toBe(true);
    await resultPromise;

    const finishPromise = waitForState(hostSocket, (s) => s.phase === 'finished');
    await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket.emit('room:next_hand', resolve);
    });
    const finalState = await finishPromise;
    expect(finalState.settlement).toHaveLength(2);

    hostSocket.disconnect();
    guestReconnected.disconnect();
  });
});
