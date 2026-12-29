import {
  HAND_CATEGORY_LABELS_ZH,
  type Card,
  type EvaluatedHand,
  type HandCategory,
} from '../../shared/types.js';

const CATEGORY_RANK: Record<HandCategory, number> = {
  high_card: 0,
  one_pair: 1,
  two_pair: 2,
  three_of_a_kind: 3,
  straight: 4,
  flush: 5,
  full_house: 6,
  four_of_a_kind: 7,
  straight_flush: 8,
  royal_flush: 9,
};

function computeScore(categoryRank: number, tiebreakers: number[]): number {
  let score = categoryRank;
  for (let i = 0; i < 5; i++) {
    score = score * 16 + (tiebreakers[i] ?? 0);
  }
  return score;
}

/**
 * Evaluates an exact 5-card poker hand.
 */
export function evaluateFiveCards(cards: Card[]): EvaluatedHand {
  if (cards.length !== 5) {
    throw new Error(`Expected 5 cards, got ${cards.length}`);
  }

  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);

  // Count occurrences per rank
  const countMap = new Map<number, Card[]>();
  for (const card of sorted) {
    const list = countMap.get(card.rank) ?? [];
    list.push(card);
    countMap.set(card.rank, list);
  }

  // Sort groups by (count desc, rank desc)
  const groups = Array.from(countMap.entries()).sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    return b[0] - a[0];
  });

  // Check straight (all 5 ranks distinct)
  let isStraight = false;
  let straightHigh = 0;
  let straightCards: Card[] = sorted;

  if (groups.length === 5) {
    const r0 = sorted[0].rank;
    const r4 = sorted[4].rank;
    if (r0 - r4 === 4) {
      isStraight = true;
      straightHigh = r0;
    } else if (
      sorted[0].rank === 14 &&
      sorted[1].rank === 5 &&
      sorted[2].rank === 4 &&
      sorted[3].rank === 3 &&
      sorted[4].rank === 2
    ) {
      // Wheel straight: A-2-3-4-5
      isStraight = true;
      straightHigh = 5;
      straightCards = [sorted[1], sorted[2], sorted[3], sorted[4], sorted[0]];
    }
  }

  let category: HandCategory;
  let tiebreakers: number[];
  let bestFive: Card[];

  if (isFlush && isStraight) {
    if (straightHigh === 14) {
      category = 'royal_flush';
    } else {
      category = 'straight_flush';
    }
    tiebreakers = [straightHigh, 0, 0, 0, 0];
    bestFive = straightCards;
  } else if (groups[0][1].length === 4) {
    category = 'four_of_a_kind';
    tiebreakers = [groups[0][0], groups[1][0], 0, 0, 0];
    bestFive = [...groups[0][1], ...groups[1][1]];
  } else if (groups[0][1].length === 3 && groups[1][1].length === 2) {
    category = 'full_house';
    tiebreakers = [groups[0][0], groups[1][0], 0, 0, 0];
    bestFive = [...groups[0][1], ...groups[1][1]];
  } else if (isFlush) {
    category = 'flush';
    tiebreakers = sorted.map((c) => c.rank);
    bestFive = sorted;
  } else if (isStraight) {
    category = 'straight';
    tiebreakers = [straightHigh, 0, 0, 0, 0];
    bestFive = straightCards;
  } else if (groups[0][1].length === 3) {
    category = 'three_of_a_kind';
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0], 0, 0];
    bestFive = [...groups[0][1], ...groups[1][1], ...groups[2][1]];
  } else if (groups[0][1].length === 2 && groups[1][1].length === 2) {
    category = 'two_pair';
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0], 0, 0];
    bestFive = [...groups[0][1], ...groups[1][1], ...groups[2][1]];
  } else if (groups[0][1].length === 2) {
    category = 'one_pair';
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0], groups[3][0], 0];
    bestFive = [...groups[0][1], ...groups[1][1], ...groups[2][1], ...groups[3][1]];
  } else {
    category = 'high_card';
    tiebreakers = sorted.map((c) => c.rank);
    bestFive = sorted;
  }

  const categoryRank = CATEGORY_RANK[category];
  return {
    category,
    categoryRank,
    labelZh: HAND_CATEGORY_LABELS_ZH[category],
    bestFive,
    tiebreakers,
    score: computeScore(categoryRank, tiebreakers),
  };
}

/**
 * Evaluates the best 5-card Texas Hold'em hand out of 5 to 7 cards.
 */
export function evaluateBestHand(cards: Card[]): EvaluatedHand {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`Expected 5 to 7 cards, got ${cards.length}`);
  }
  if (cards.length === 5) {
    return evaluateFiveCards(cards);
  }

  let best: EvaluatedHand | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const candidate = evaluateFiveCards([
              cards[a],
              cards[b],
              cards[c],
              cards[d],
              cards[e],
            ]);
            if (!best || candidate.score > best.score) {
              best = candidate;
            }
          }
        }
      }
    }
  }

  return best!;
}

export function compareEvaluatedHands(a: EvaluatedHand, b: EvaluatedHand): number {
  return a.score - b.score;
}
