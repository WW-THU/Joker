const PROFILE_KEY = 'joker_poker_profile_v1';
const ROOM_TOKENS_KEY = 'joker_poker_room_tokens_v1';
const MUTE_KEY = 'joker_poker_muted_v1';

export interface SavedProfile {
  nickname: string;
  avatar: string;
}

export function loadProfile(): SavedProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        nickname: typeof parsed.nickname === 'string' ? parsed.nickname : '',
        avatar: typeof parsed.avatar === 'string' ? parsed.avatar : '🦊',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { nickname: '', avatar: '🦊' };
}

export function saveProfile(profile: SavedProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function getRoomToken(roomCode: string): string | null {
  try {
    const raw = localStorage.getItem(ROOM_TOKENS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[roomCode.toUpperCase()] ?? null;
  } catch {
    return null;
  }
}

export function saveRoomToken(roomCode: string, token: string): void {
  try {
    const raw = localStorage.getItem(ROOM_TOKENS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    map[roomCode.toUpperCase()] = token;
    // Keep at most 20 recent room tokens
    const keys = Object.keys(map);
    if (keys.length > 20) {
      delete map[keys[0]];
    }
    localStorage.setItem(ROOM_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function clearRoomToken(roomCode: string): void {
  try {
    const raw = localStorage.getItem(ROOM_TOKENS_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, string>;
    delete map[roomCode.toUpperCase()];
    localStorage.setItem(ROOM_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}

export async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
