import type { EvaluatedHand, PotPayout, PotSlice } from '../../shared/types.js';

export interface BetContribution {
  playerId: string;
  nickname: string;
  seatIndex: number;
  totalHandBet: number;
  folded: boolean;
}

export interface PotCalculationResult {
  pots: PotSlice[];
  uncalledRefunds: Map<string, number>;
}

/**
 * Builds Main Pot and Side Pots from all player contributions in a hand.
 * Any strictly uncalled excess from a single bettor is separated into uncalledRefunds.
 */
export function calculatePots(contributions: BetContribution[]): PotCalculationResult {
  const activeContribs = contributions.filter((c) => c.totalHandBet > 0);
  const uncalledRefunds = new Map<string, number>();

  if (activeContribs.length === 0) {
    return { pots: [], uncalledRefunds };
  }

  const levels = Array.from(new Set(activeContribs.map((c) => c.totalHandBet))).sort(
    (a, b) => a - b
  );

  const rawPots: PotSlice[] = [];
  let prevLevel = 0;

  for (const level of levels) {
    const delta = level - prevLevel;
    const contributorsAtLevel = activeContribs.filter((c) => c.totalHandBet >= level);
    const sliceAmount = delta * contributorsAtLevel.length;
    const eligible = contributorsAtLevel
      .filter((c) => !c.folded)
      .map((c) => c.playerId);

    if (contributorsAtLevel.length === 1 && eligible.length === 1) {
      // Strictly uncalled excess chips from the highest bettor
      const soleId = contributorsAtLevel[0].playerId;
      uncalledRefunds.set(soleId, (uncalledRefunds.get(soleId) ?? 0) + sliceAmount);
    } else if (sliceAmount > 0) {
      const prevPot = rawPots[rawPots.length - 1];
      const sameEligible =
        prevPot &&
        prevPot.eligiblePlayerIds.length === eligible.length &&
        prevPot.eligiblePlayerIds.every((id) => eligible.includes(id));

      if (sameEligible) {
        prevPot.amount += sliceAmount;
      } else {
        rawPots.push({
          amount: sliceAmount,
          eligiblePlayerIds: eligible,
        });
      }
    }

    prevLevel = level;
  }

  return { pots: rawPots, uncalledRefunds };
}

/**
 * Distributes each pot among the highest-ranking eligible player(s).
 * Odd chips from split pots go clockwise starting from the seat left of the dealer button.
 */
export function distributePots(params: {
  pots: PotSlice[];
  evaluatedHands: Map<string, EvaluatedHand>;
  playerMeta: Map<string, { nickname: string; seatIndex: number }>;
  dealerSeatIndex: number;
  maxSeats: number;
}): {
  payouts: PotPayout[];
  winningsByPlayer: Map<string, number>;
} {
  const { pots, evaluatedHands, playerMeta, dealerSeatIndex, maxSeats } = params;
  const payouts: PotPayout[] = [];
  const winningsByPlayer = new Map<string, number>();

  const clockwiseDistanceFromDealer = (seatIndex: number): number => {
    const dist = (seatIndex - dealerSeatIndex + maxSeats) % maxSeats;
    return dist === 0 ? maxSeats : dist;
  };

  pots.forEach((pot, potIndex) => {
    if (pot.amount <= 0 || pot.eligiblePlayerIds.length === 0) return;

    let winnerIds: string[] = [];
    let bestHand: EvaluatedHand | undefined;

    if (pot.eligiblePlayerIds.length === 1) {
      winnerIds = [pot.eligiblePlayerIds[0]];
      bestHand = evaluatedHands.get(winnerIds[0]);
    } else {
      let bestScore = -1;
      for (const pid of pot.eligiblePlayerIds) {
        const hand = evaluatedHands.get(pid);
        if (!hand) continue;
        if (hand.score > bestScore) {
          bestScore = hand.score;
          winnerIds = [pid];
          bestHand = hand;
        } else if (hand.score === bestScore) {
          winnerIds.push(pid);
        }
      }
    }

    if (winnerIds.length === 0) return;

    // Sort winners clockwise from left of dealer for odd chip distribution
    winnerIds.sort((a, b) => {
      const seatA = playerMeta.get(a)?.seatIndex ?? 0;
      const seatB = playerMeta.get(b)?.seatIndex ?? 0;
      return clockwiseDistanceFromDealer(seatA) - clockwiseDistanceFromDealer(seatB);
    });

    const baseShare = Math.floor(pot.amount / winnerIds.length);
    const remainder = pot.amount % winnerIds.length;

    winnerIds.forEach((pid, idx) => {
      const share = baseShare + (idx < remainder ? 1 : 0);
      winningsByPlayer.set(pid, (winningsByPlayer.get(pid) ?? 0) + share);
    });

    payouts.push({
      potIndex,
      amount: pot.amount,
      winnerIds,
      winnerNames: winnerIds.map((id) => playerMeta.get(id)?.nickname ?? '玩家'),
      handLabelZh: bestHand?.labelZh,
      bestFive: bestHand?.bestFive,
    });
  });

  return { payouts, winningsByPlayer };
}
