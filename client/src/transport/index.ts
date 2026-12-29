import { RelayRoomTransport } from './relayTransport';
import { SocketRoomTransport } from './socketTransport';
import type { RoomTransport } from './types';

export const IS_P2P_MODE = import.meta.env.VITE_DEPLOY_MODE === 'p2p';

let instance: RoomTransport | null = null;

export function getRoomTransport(): RoomTransport {
  if (!instance) {
    instance = IS_P2P_MODE ? new RelayRoomTransport() : new SocketRoomTransport();
  }
  return instance;
}

export function buildRoomShareUrl(roomCode: string): string {
  const code = roomCode.trim().toUpperCase();
  if (IS_P2P_MODE) {
    const url = new URL(window.location.href);
    url.searchParams.set('room', code);
    url.hash = '';
    return url.toString();
  }
  return `${window.location.origin}/room/${code}`;
}

export function extractRoomCodeFromLocation(): string | null {
  const params = new URLSearchParams(window.location.search);
  const queryCode = params.get('room');
  if (queryCode && /^[A-Za-z0-9]{4,10}$/.test(queryCode.trim())) {
    return queryCode.trim().toUpperCase();
  }
  const match = window.location.pathname.match(/\/room\/([A-Za-z0-9]{4,10})\/?$/);
  return match ? match[1].toUpperCase() : null;
}
