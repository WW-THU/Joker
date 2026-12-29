import { describe, expect, it } from 'vitest';
import type { Card, Rank, Suit } from '../../../shared/types.js';
import { compareEvaluatedHands, evaluateBestHand, evaluateFiveCards } from '../evaluator.js';

function c(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

describe('Hand Evaluator', () => {
  it('ranks all 10 hand categories in strict ascending order', () => {
    const highCard = evaluateFiveCards([
      c(14, 'spades'),
      c(12, 'hearts'),
      c(9, 'diamonds'),
      c(6, 'clubs'),
      c(2, 'spades'),
    ]);
    const onePair = evaluateFiveCards([
      c(10, 'spades'),
      c(10, 'hearts'),
      c(14, 'diamonds'),
      c(7, 'clubs'),
      c(3, 'spades'),
    ]);
    const twoPair = evaluateFiveCards([
      c(13, 'spades'),
      c(13, 'hearts'),
      c(8, 'diamonds'),
      c(8, 'clubs'),
      c(4, 'spades'),
    ]);
    const trips = evaluateFiveCards([
      c(9, 'spades'),
      c(9, 'hearts'),
      c(9, 'diamonds'),
      c(14, 'clubs'),
      c(2, 'spades'),
    ]);
    const wheel = evaluateFiveCards([
      c(14, 'spades'),
      c(2, 'hearts'),
      c(3, 'diamonds'),
      c(4, 'clubs'),
      c(5, 'spades'),
    ]);
    const straight6 = evaluateFiveCards([
      c(6, 'spades'),
      c(2, 'hearts'),
      c(3, 'diamonds'),
      c(4, 'clubs'),
      c(5, 'spades'),
    ]);
    const flush = evaluateFiveCards([
      c(14, 'hearts'),
      c(11, 'hearts'),
      c(8, 'hearts'),
      c(5, 'hearts'),
      c(2, 'hearts'),
    ]);
    const fullHouse = evaluateFiveCards([
      c(7, 'spades'),
      c(7, 'hearts'),
      c(7, 'diamonds'),
      c(14, 'clubs'),
      c(14, 'spades'),
    ]);
    const quads = evaluateFiveCards([
      c(5, 'spades'),
      c(5, 'hearts'),
      c(5, 'diamonds'),
      c(5, 'clubs'),
      c(14, 'spades'),
    ]);
    const straightFlush = evaluateFiveCards([
      c(9, 'clubs'),
      c(8, 'clubs'),
      c(7, 'clubs'),
      c(6, 'clubs'),
      c(5, 'clubs'),
    ]);
    const royalFlush = evaluateFiveCards([
      c(14, 'diamonds'),
      c(13, 'diamonds'),
      c(12, 'diamonds'),
      c(11, 'diamonds'),
      c(10, 'diamonds'),
    ]);

    expect(highCard.category).toBe('high_card');
    expect(onePair.category).toBe('one_pair');
    expect(twoPair.category).toBe('two_pair');
    expect(trips.category).toBe('three_of_a_kind');
    expect(wheel.category).toBe('straight');
    expect(straight6.category).toBe('straight');
    expect(flush.category).toBe('flush');
    expect(fullHouse.category).toBe('full_house');
    expect(quads.category).toBe('four_of_a_kind');
    expect(straightFlush.category).toBe('straight_flush');
    expect(royalFlush.category).toBe('royal_flush');

    const ordered = [
      highCard,
      onePair,
      twoPair,
      trips,
      wheel,
      straight6,
      flush,
      fullHouse,
      quads,
      straightFlush,
      royalFlush,
    ];

    for (let i = 0; i < ordered.length - 1; i++) {
      expect(compareEvaluatedHands(ordered[i + 1], ordered[i])).toBeGreaterThan(0);
    }
  });

  it('selects best 5 out of 7 cards and breaks kicker ties accurately', () => {
    const board: Card[] = [
      c(14, 'spades'),
      c(13, 'hearts'),
      c(10, 'clubs'),
      c(7, 'diamonds'),
      c(2, 'spades'),
    ];
    const p1 = evaluateBestHand([...board, c(14, 'hearts'), c(12, 'clubs')]); // Pair of Aces, K-Q-10 kickers
    const p2 = evaluateBestHand([...board, c(14, 'diamonds'), c(11, 'clubs')]); // Pair of Aces, K-J-10 kickers
    const p3 = evaluateBestHand([...board, c(14, 'clubs'), c(12, 'diamonds')]); // Same as p1

    expect(p1.category).toBe('one_pair');
    expect(compareEvaluatedHands(p1, p2)).toBeGreaterThan(0);
    expect(compareEvaluatedHands(p1, p3)).toBe(0);
  });

  it('detects wheel straight flush (A-2-3-4-5 suited) from 7 cards', () => {
    const hand = evaluateBestHand([
      c(14, 'hearts'),
      c(2, 'hearts'),
      c(3, 'hearts'),
      c(4, 'hearts'),
      c(5, 'hearts'),
      c(13, 'hearts'),
      c(12, 'spades'),
    ]);
    expect(hand.category).toBe('straight_flush');
    expect(hand.bestFive[0].rank).toBe(5);
    expect(hand.bestFive[4].rank).toBe(14);
  });
});
