import { describe, expect, it } from 'vitest';
import type { EvaluatedHand } from '../../../shared/types.js';
import { calculatePots, distributePots } from '../pots.js';

function fakeHand(score: number, labelZh = '高牌'): EvaluatedHand {
  return {
    category: 'high_card',
    categoryRank: 0,
    labelZh,
    bestFive: [],
    tiebreakers: [],
    score,
  };
}

describe('Pot & Side-Pot Calculator', () => {
  it('builds main pot and side pots with folded dead money', () => {
    const { pots, uncalledRefunds } = calculatePots([
      { playerId: 'p1', nickname: 'A', seatIndex: 0, totalHandBet: 100, folded: false },
      { playerId: 'p2', nickname: 'B', seatIndex: 1, totalHandBet: 300, folded: false },
      { playerId: 'p3', nickname: 'C', seatIndex: 2, totalHandBet: 300, folded: false },
      { playerId: 'p4', nickname: 'D', seatIndex: 3, totalHandBet: 50, folded: true },
    ]);

    expect(uncalledRefunds.size).toBe(0);
    expect(pots).toHaveLength(2);
    expect(pots[0]).toEqual({ amount: 350, eligiblePlayerIds: ['p1', 'p2', 'p3'] });
    expect(pots[1]).toEqual({ amount: 400, eligiblePlayerIds: ['p2', 'p3'] });
  });

  it('refunds strictly uncalled excess chips from the highest bettor', () => {
    const { pots, uncalledRefunds } = calculatePots([
      { playerId: 'p1', nickname: 'A', seatIndex: 0, totalHandBet: 100, folded: false },
      { playerId: 'p2', nickname: 'B', seatIndex: 1, totalHandBet: 500, folded: false },
    ]);

    expect(pots).toEqual([{ amount: 200, eligiblePlayerIds: ['p1', 'p2'] }]);
    expect(uncalledRefunds.get('p2')).toBe(400);
  });

  it('splits pot evenly and awards odd chip clockwise left of dealer', () => {
    const pots = [{ amount: 101, eligiblePlayerIds: ['p0', 'p2'] }];
    const evaluatedHands = new Map<string, EvaluatedHand>([
      ['p0', fakeHand(500, '同花')],
      ['p2', fakeHand(500, '同花')],
    ]);
    const playerMeta = new Map([
      ['p0', { nickname: 'Seat0', seatIndex: 0 }],
      ['p2', { nickname: 'Seat2', seatIndex: 2 }],
    ]);

    // Dealer is seat 0 -> seat 2 is first clockwise after dealer, gets odd chip (51)
    const result = distributePots({
      pots,
      evaluatedHands,
      playerMeta,
      dealerSeatIndex: 0,
      maxSeats: 9,
    });

    expect(result.winningsByPlayer.get('p2')).toBe(51);
    expect(result.winningsByPlayer.get('p0')).toBe(50);
  });
});
