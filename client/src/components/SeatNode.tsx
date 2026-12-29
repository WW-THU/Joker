import type { Card, PlayerLastAction, PlayerView } from '@shared/types';
import { PlayingCard } from './PlayingCard';

function formatLastAction(action?: PlayerLastAction): { text: string; tone: string } | null {
  if (!action) return null;
  switch (action.type) {
    case 'fold':
      return { text: '弃牌', tone: 'bg-slate-200/90 text-slate-600' };
    case 'check':
      return { text: '过牌', tone: 'bg-emerald-100 text-emerald-700' };
    case 'call':
      return { text: `跟注 ${action.amount ?? ''}`, tone: 'bg-sky-100 text-sky-700' };
    case 'bet':
      return { text: `下注 ${action.amount ?? ''}`, tone: 'bg-amber-100 text-amber-800' };
    case 'raise':
      return { text: `加注 ${action.amount ?? ''}`, tone: 'bg-amber-200 text-amber-900' };
    case 'all_in':
      return { text: 'ALL-IN', tone: 'bg-rose-500 text-white' };
    case 'post_sb':
      return { text: `小盲 ${action.amount ?? ''}`, tone: 'bg-sky-50 text-sky-700' };
    case 'post_bb':
      return { text: `大盲 ${action.amount ?? ''}`, tone: 'bg-violet-50 text-violet-700' };
    default:
      return null;
  }
}

function cardMatchesBest(card: Card, bestFive?: Card[]): boolean {
  if (!bestFive) return false;
  return bestFive.some((b) => b.rank === card.rank && b.suit === card.suit);
}

interface SeatNodeProps {
  player: PlayerView;
  isSelf: boolean;
  isWinner: boolean;
  winningBestFive?: Card[];
  turnCountdownSec: number | null;
  compact?: boolean;
}

export function SeatNode({
  player,
  isSelf,
  isWinner,
  winningBestFive,
  turnCountdownSec,
  compact = false,
}: SeatNodeProps) {
  const isFolded = player.status === 'folded';
  const actionBadge = formatLastAction(player.lastAction);

  return (
    <div
      className={`relative flex flex-col items-center select-none transition-all duration-200 ${
        isFolded ? 'opacity-60' : ''
      }`}
    >
      {/* Opponent Hole Cards (Self cards are shown larger in bottom HUD) */}
      {!isSelf && (player.holeCards || player.hasCards) && (
        <div className="mb-1 flex -space-x-2">
          {player.holeCards ? (
            player.holeCards.map((card, i) => (
              <PlayingCard
                key={i}
                card={card}
                size={compact ? 'xs' : 'sm'}
                highlighted={isWinner && cardMatchesBest(card, winningBestFive)}
                dimmed={isFolded}
              />
            ))
          ) : (
            <>
              <PlayingCard faceDown size="xs" dimmed={isFolded} />
              <PlayingCard faceDown size="xs" dimmed={isFolded} />
            </>
          )}
        </div>
      )}

      {/* Main Seat Card */}
      <div
        className={`relative flex items-center gap-1.5 sm:gap-2 rounded-2xl px-2 py-1.5 sm:px-2.5 sm:py-2 bg-white/95 backdrop-blur-sm border-2 shadow-[0_6px_16px_rgba(15,23,42,0.14)] transition-all ${
          compact ? 'min-w-[92px] max-w-[116px]' : 'min-w-[108px] max-w-[144px]'
        } ${
          isWinner
            ? 'border-amber-400 ring-2 ring-amber-300/80 bg-amber-50/95'
            : player.isTurn
              ? 'border-amber-400 animate-turn-pulse'
              : isSelf
                ? 'border-emerald-400'
                : 'border-white/90'
        }`}
      >
        {/* Avatar */}
        <div className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-lg sm:text-xl border border-emerald-100">
          <span>{player.avatar}</span>
          {!player.connected && (
            <span
              title="暂时离线"
              className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-slate-400 ring-2 ring-white"
            />
          )}
          {player.isHost && (
            <span
              title="房主"
              className="absolute -top-1.5 -left-1 rounded-full bg-amber-400 px-1 text-[8px] font-extrabold text-amber-950 shadow-sm"
            >
              房
            </span>
          )}
        </div>

        {/* Name & Chips */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="truncate text-[11px] sm:text-xs font-bold text-slate-800">
              {player.nickname}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[11px] sm:text-xs font-extrabold text-emerald-700">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-400 shrink-0" />
            <span className="truncate">{player.chips.toLocaleString()}</span>
          </div>
        </div>

        {/* Position Pills (D / SB / BB) */}
        <div className="absolute -top-2.5 right-1.5 flex items-center gap-0.5">
          {player.isDealer && (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-[10px] font-black text-amber-950 shadow border border-white">
              D
            </span>
          )}
          {player.isSmallBlind && (
            <span className="rounded-full bg-sky-500 px-1.5 py-0.5 text-[9px] font-bold text-white shadow border border-white">
              SB
            </span>
          )}
          {player.isBigBlind && (
            <span className="rounded-full bg-violet-500 px-1.5 py-0.5 text-[9px] font-bold text-white shadow border border-white">
              BB
            </span>
          )}
        </div>

        {/* Turn Countdown Badge */}
        {player.isTurn && turnCountdownSec !== null && (
          <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-black text-white shadow">
            {turnCountdownSec}s
          </div>
        )}
      </div>

      {/* Showdown hand label or Win amount or Current street bet */}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
        {player.wonAmount && player.wonAmount > 0 ? (
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] sm:text-xs font-black text-amber-950 shadow">
            +{player.wonAmount.toLocaleString()}
            {player.evaluatedHand ? ` · ${player.evaluatedHand.labelZh}` : ''}
          </span>
        ) : player.evaluatedHand ? (
          <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-slate-700 shadow-sm">
            {player.evaluatedHand.labelZh}
          </span>
        ) : actionBadge ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm ${actionBadge.tone}`}
          >
            {actionBadge.text}
          </span>
        ) : null}

        {player.currentBet > 0 && !player.wonAmount && (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-950/75 px-2 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur-xs">
            <span>●</span>
            <span>{player.currentBet}</span>
          </span>
        )}
      </div>
    </div>
  );
}
