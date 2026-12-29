import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  PlayerActionType,
  RoomAuthResponse,
  RoomConfig,
  RoomStateView,
} from '@shared/types';
import { HomePage } from './pages/HomePage';
import { RoomPage } from './pages/RoomPage';
import { clearRoomToken, getRoomToken, saveRoomToken } from './utils/session';
import { getSocket } from './utils/socket';

function extractRoomCodeFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/room\/([A-Za-z0-9]{4,10})\/?$/);
  return match ? match[1].toUpperCase() : null;
}

export default function App() {
  const [urlRoomCode, setUrlRoomCode] = useState<string | null>(() => extractRoomCodeFromUrl());
  const [roomState, setRoomState] = useState<RoomStateView | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeRoomRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const navigateToRoom = useCallback((code: string) => {
    const upper = code.toUpperCase();
    activeRoomRef.current = upper;
    setUrlRoomCode(upper);
    const targetPath = `/room/${upper}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, []);

  const navigateHome = useCallback(() => {
    activeRoomRef.current = null;
    setUrlRoomCode(null);
    setRoomState(null);
    setErrorMessage(null);
    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
  }, []);

  // Listen to browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const code = extractRoomCodeFromUrl();
      setUrlRoomCode(code);
      if (!code) {
        getSocket().emit('room:leave');
        activeRoomRef.current = null;
        setRoomState(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Subscribe to socket room state & automatic mobile reconnect
  useEffect(() => {
    const socket = getSocket();

    const onRoomState = (state: RoomStateView) => {
      setRoomState(state);
      activeRoomRef.current = state.roomCode;
      setConnecting(false);
      setReconnecting(false);
      setActionPending(false);
    };

    const onConnect = () => {
      const targetCode = activeRoomRef.current || extractRoomCodeFromUrl();
      if (!targetCode) return;
      const savedToken = getRoomToken(targetCode);
      if (!savedToken) return;

      setReconnecting(true);
      socket.emit(
        'room:reconnect',
        { roomCode: targetCode, sessionToken: savedToken },
        (res: RoomAuthResponse) => {
          setReconnecting(false);
          if (!res.ok) {
            // Token no longer valid (e.g. server restarted) -> fall back to nickname join
            clearRoomToken(targetCode);
            setRoomState(null);
            activeRoomRef.current = null;
          }
        }
      );
    };

    socket.on('room:state', onRoomState);
    socket.on('connect', onConnect);

    // If socket is already connected on mount and URL has room token, attempt auto-reconnect
    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('room:state', onRoomState);
      socket.off('connect', onConnect);
    };
  }, []);

  const handleCreateRoom = (nickname: string, avatar: string, config: RoomConfig) => {
    setConnecting(true);
    setErrorMessage(null);
    getSocket().emit(
      'room:create',
      { nickname, avatar, config },
      (res: RoomAuthResponse) => {
        setConnecting(false);
        if (!res.ok || !res.roomCode || !res.sessionToken) {
          setErrorMessage(res.error || '创建房间失败，请稍后重试');
          return;
        }
        saveRoomToken(res.roomCode, res.sessionToken);
        navigateToRoom(res.roomCode);
      }
    );
  };

  const handleJoinRoom = (roomCode: string, nickname: string, avatar: string) => {
    setConnecting(true);
    setErrorMessage(null);
    const existingToken = getRoomToken(roomCode);
    getSocket().emit(
      'room:join',
      { roomCode, nickname, avatar, sessionToken: existingToken ?? undefined },
      (res: RoomAuthResponse) => {
        setConnecting(false);
        if (!res.ok || !res.roomCode || !res.sessionToken) {
          setErrorMessage(res.error || '加入房间失败');
          return;
        }
        saveRoomToken(res.roomCode, res.sessionToken);
        navigateToRoom(res.roomCode);
      }
    );
  };

  const handleStartGame = () => {
    setActionPending(true);
    getSocket().emit('room:start', (res: { ok: boolean; error?: string }) => {
      setActionPending(false);
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleNextHand = () => {
    getSocket().emit('room:next_hand', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleAction = (action: PlayerActionType, amount?: number) => {
    setActionPending(true);
    getSocket().emit(
      'game:action',
      { action, amount },
      (res: { ok: boolean; error?: string }) => {
        setActionPending(false);
        if (!res.ok && res.error) showToast(res.error);
      }
    );
  };

  const handleSit = () => {
    getSocket().emit('room:sit', undefined, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) showToast(res.error);
      else showToast('已申请入座');
    });
  };

  const handleStand = () => {
    getSocket().emit('room:stand', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleRebuy = (targetPlayerId: string, amount: number) => {
    getSocket().emit(
      'room:rebuy',
      { targetPlayerId, amount },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) showToast(res.error);
        else showToast('补码成功！');
      }
    );
  };

  const handleEndGame = () => {
    getSocket().emit('room:end_game', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleResetGame = () => {
    getSocket().emit('room:reset_game', undefined, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleShowCards = () => {
    getSocket().emit('room:show_cards', (res: { ok: boolean }) => {
      if (res.ok) showToast('已向全桌亮出底牌');
    });
  };

  const handleLeaveRoom = () => {
    getSocket().emit('room:leave');
    navigateHome();
  };

  if (reconnecting && !roomState) {
    return (
      <div className="h-dvh w-full flex flex-col items-center justify-center bg-[#EAF5F0] text-slate-700 gap-3">
        <div className="h-10 w-10 rounded-full border-4 border-emerald-200 border-t-emerald-500 animate-spin" />
        <p className="text-sm font-bold">正在为你自动重连牌桌…</p>
      </div>
    );
  }

  if (roomState) {
    return (
      <RoomPage
        room={roomState}
        actionPending={actionPending}
        toastMessage={toastMessage}
        onStartGame={handleStartGame}
        onNextHand={handleNextHand}
        onAction={handleAction}
        onSit={handleSit}
        onStand={handleStand}
        onRebuy={handleRebuy}
        onEndGame={handleEndGame}
        onResetGame={handleResetGame}
        onShowCards={handleShowCards}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  return (
    <HomePage
      initialJoinCode={urlRoomCode}
      connecting={connecting}
      errorMessage={errorMessage}
      onCreateRoom={handleCreateRoom}
      onJoinRoom={handleJoinRoom}
    />
  );
}
