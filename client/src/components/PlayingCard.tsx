import type { Card, Rank, Suit } from '@shared/types';

const RANK_LABELS: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

const SUIT_SYMBOLS: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  dimmed?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-5 h-7 sm:w-7 sm:h-10 rounded-[4px] sm:rounded-[5px] text-[8px] sm:text-[10px]',
  sm: 'w-8 h-11 sm:w-10 sm:h-14 rounded-md sm:rounded-lg text-[10px] sm:text-xs',
  md: 'w-10 h-[56px] sm:w-14 sm:h-20 rounded-lg sm:rounded-xl text-xs sm:text-sm',
  lg: 'w-11 h-[62px] sm:w-16 sm:h-[92px] rounded-lg sm:rounded-xl text-sm sm:text-base',
};

export function PlayingCard({
  card,
  faceDown = false,
  size = 'md',
  highlighted = false,
  dimmed = false,
  className = '',
}: PlayingCardProps) {
  const sizeCls = SIZE_CLASSES[size];

  if (faceDown || !card) {
    return (
      <div
        className={`${sizeCls} card-back-pattern relative shrink-0 select-none border-2 border-white shadow-md transition-transform ${
          dimmed ? 'opacity-50' : ''
        } ${className}`}
      >
        <div className="absolute inset-[3px] rounded-[4px] border border-white/40" />
      </div>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const rankText = RANK_LABELS[card.rank];
  const suitSymbol = SUIT_SYMBOLS[card.suit];

  return (
    <div
      className={`${sizeCls} animate-card-pop relative flex shrink-0 select-none flex-col justify-between bg-white p-1 sm:p-1.5 font-bold shadow-[0_3px_0_rgba(15,23,42,0.14),0_4px_10px_rgba(15,23,42,0.12)] border transition-all ${
        highlighted
          ? 'border-amber-400 ring-2 ring-amber-400 -translate-y-1.5 shadow-[0_6px_16px_rgba(245,158,11,0.45)]'
          : 'border-slate-200/90'
      } ${dimmed ? 'opacity-45 grayscale-[30%]' : ''} ${
        isRed ? 'text-rose-500' : 'text-slate-800'
      } ${className}`}
    >
      {/* Top-left corner index */}
      <div className="flex flex-col items-start leading-none">
        <span className="tracking-tighter">{rankText}</span>
        <span className={size === 'xs' ? 'text-[9px]' : 'text-[0.8em]'}>{suitSymbol}</span>
      </div>

      {/* Center large suit */}
      <div
        className={`pointer-events-none absolute inset-0 flex items-center justify-center ${
          size === 'xs'
            ? 'text-sm opacity-85'
            : size === 'sm'
              ? 'text-xl opacity-90'
              : size === 'md'
                ? 'text-2xl sm:text-3xl opacity-90'
                : 'text-3xl sm:text-4xl opacity-90'
        }`}
      >
        {suitSymbol}
      </div>

      {/* Bottom-right corner index */}
      {size !== 'xs' && (
        <div className="flex flex-col items-end leading-none rotate-180">
          <span className="tracking-tighter">{rankText}</span>
        </div>
      )}
    </div>
  );
}
