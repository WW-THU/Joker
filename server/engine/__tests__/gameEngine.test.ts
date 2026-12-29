import { describe, expect, it } from 'vitest';
import type { Card, Rank, Suit } from '../../../shared/types.js';
import { createDeck } from '../deck.js';
import { PokerTableEngine } from '../gameEngine.js';

function card(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

/**
 * Builds a 52-card deck whose TOP (end of array, since engine pops from end)
 * matches the exact sequence of dealt cards (hole cards round 1, round 2, burn+flop, burn+turn, burn+river).
 */
function riggedDeck(dealSequence: Card[]): Card[] {
  const used = new Set(dealSequence.map((c) => `${c.rank}-${c.suit}`));
  const rest = createDeck().filter((c) => !used.has(`${c.rank}-${c.suit}`));
  return [...rest, ...[...dealSequence].reverse()];
}

describe('PokerTableEngine', () => {
  it('enforces Heads-Up (2-player) special blind and turn order rules', () => {
    const engine = new PokerTableEngine('HU0001', {
      maxPlayers: 9,
      initialChips: 1000,
      smallBlind: 10,
      bigBlind: 20,
      totalHands: 10,
    });
    engine.addPlayer({ id: 'p1', token: 't1', nickname: 'Alice', avatar: '🦊', isHost: true });
    engine.addPlayer({ id: 'p2', token: 't2', nickname: 'Bob', avatar: '🐼', isHost: false });

    const startRes = engine.startGame('p1');
    expect(startRes.ok).toBe(true);
    expect(engine.phase).toBe('playing');
    expect(engine.handNumber).toBe(1);

    // In Heads-Up: Seat 0 (p1) is Dealer AND Small Blind, and acts FIRST preflop
    expect(engine.dealerSeatIndex).toBe(0);
    expect(engine.smallBlindSeatIndex).toBe(0);
    expect(engine.bigBlindSeatIndex).toBe(1);
    expect(engine.turnPlayerId).toBe('p1');

    // p1 calls 10 -> p2 checks -> Flop dealt, p2 (BB / non-dealer) acts FIRST postflop
    expect(engine.performAction('p1', 'call').ok).toBe(true);
    expect(engine.turnPlayerId).toBe('p2');
    expect(engine.performAction('p2', 'check').ok).toBe(true);
    expect(engine.street).toBe('flop');
    expect(engine.communityCards).toHaveLength(3);
    expect(engine.turnPlayerId).toBe('p2');

    // Anti-cheat check: p1 cannot see p2's hole cards during active play
    const viewForP1 = engine.getStateViewForPlayer('p1');
    expect(viewForP1.players.find((p) => p.id === 'p1')?.holeCards).toHaveLength(2);
    expect(viewForP1.players.find((p) => p.id === 'p2')?.holeCards).toBeNull();
  });

  it('handles multi-way All-In side pots, bust-to-spectator, and host rebuy accounting', () => {
    // 3 players: p1 (short stack 100), p2 (500), p3 (500)
    // p1 gets AA (wins main pot), p2 gets KK (wins side pot), p3 gets QQ (loses everything to p1+p2)
    const sequence: Card[] = [
      // Hole round 1 (p1, p2, p3)
      card(14, 'spades'),
      card(13, 'spades'),
      card(12, 'spades'),
      // Hole round 2 (p1, p2, p3)
      card(14, 'hearts'),
      card(13, 'hearts'),
      card(12, 'hearts'),
      // Burn + Flop (2c, 5d, 8s)
      card(3, 'clubs'),
      card(2, 'clubs'),
      card(5, 'diamonds'),
      card(8, 'spades'),
      // Burn + Turn (9c)
      card(4, 'clubs'),
      card(9, 'clubs'),
      // Burn + River (Jd)
      card(6, 'clubs'),
      card(11, 'diamonds'),
    ];

    const engine = new PokerTableEngine(
      'SP0001',
      {
        maxPlayers: 9,
        initialChips: 500,
        smallBlind: 10,
        bigBlind: 20,
        totalHands: 5,
        allowHostRebuy: true,
      },
      { shuffleFn: () => riggedDeck(sequence) }
    );

    engine.addPlayer({ id: 'p1', token: 't1', nickname: 'Host', avatar: '🦊', isHost: true });
    engine.addPlayer({ id: 'p2', token: 't2', nickname: 'Mid', avatar: '🐼', isHost: false });
    engine.addPlayer({ id: 'p3', token: 't3', nickname: 'Deep', avatar: '🐱', isHost: false });

    // Give p1 a short stack of 100 (totalBuyIn remains 100 for clean math)
    engine.players.get('p1')!.chips = 100;
    engine.players.get('p1')!.totalBuyIn = 100;

    expect(engine.startGame('p1').ok).toBe(true);
    // 3 players: D=p1(0), SB=p2(1), BB=p3(2), UTG=p1(0)
    expect(engine.turnPlayerId).toBe('p1');

    // All three go All-In preflop
    expect(engine.performAction('p1', 'all_in').ok).toBe(true);
    expect(engine.performAction('p2', 'all_in').ok).toBe(true);
    expect(engine.performAction('p3', 'all_in').ok).toBe(true);

    expect(engine.autoRunoutPending).toBe(true);
    engine.runoutToShowdown();

    expect(engine.phase).toBe('hand_result');
    // Main pot = 100 * 3 = 300 -> p1 (AA)
    // Side pot = 400 * 2 = 800 -> p2 (KK)
    // p3 (QQ) = 0 -> busted spectator!
    expect(engine.players.get('p1')!.chips).toBe(300);
    expect(engine.players.get('p2')!.chips).toBe(800);
    expect(engine.players.get('p3')!.chips).toBe(0);
    expect(engine.players.get('p3')!.status).toBe('busted');
    expect(engine.players.get('p3')!.seatIndex).toBeNull();

    // Host grants Rebuy of 500 to busted p3
    const rebuyRes = engine.grantHostRebuy('p1', 'p3', 500);
    expect(rebuyRes.ok).toBe(true);
    expect(engine.players.get('p3')!.chips).toBe(500);
    expect(engine.players.get('p3')!.totalBuyIn).toBe(1000);
    expect(engine.players.get('p3')!.rebuyCount).toBe(1);
    expect(engine.players.get('p3')!.seatIndex).toBe(2);

    // Finish game and verify net profit calculation accounts for Rebuy
    engine.finishGame('测试结算');
    expect(engine.settlement).not.toBeNull();
    const p3Entry = engine.settlement!.find((s) => s.playerId === 'p3')!;
    expect(p3Entry.totalBuyIn).toBe(1000);
    expect(p3Entry.finalChips).toBe(500);
    expect(p3Entry.netProfit).toBe(-500);
  });

  it('prevents reopening raising on a short All-In raise', () => {
    const engine = new PokerTableEngine('SHORT1', {
      maxPlayers: 9,
      initialChips: 1000,
      smallBlind: 10,
      bigBlind: 20,
      totalHands: 10,
    });
    engine.addPlayer({ id: 'p1', token: 't1', nickname: 'P1', avatar: '🦊', isHost: true });
    engine.addPlayer({ id: 'p2', token: 't2', nickname: 'P2', avatar: '🐼', isHost: false });
    engine.addPlayer({ id: 'p3', token: 't3', nickname: 'P3', avatar: '🐱', isHost: false });

    // p3 has only 90 total chips
    engine.players.get('p3')!.chips = 90;

    engine.startGame('p1');
    // D=p1, SB=p2(10), BB=p3(20), UTG=p1
    // p1 raises to 80 (raise increment = 60)
    expect(engine.performAction('p1', 'raise', 80).ok).toBe(true);
    // p2 calls 80
    expect(engine.performAction('p2', 'call').ok).toBe(true);
    // p3 goes All-In for 90 (only +10 over 80, which is < minRaiseIncrement 60!)
    expect(engine.performAction('p3', 'all_in').ok).toBe(true);

    // Action returns to p1 who ALREADY acted on the full raise to 80:
    // p1 can call the extra 10 or fold, but CANNOT re-raise!
    expect(engine.turnPlayerId).toBe('p1');
    const p1Opts = engine.computeActionOptions('p1')!;
    expect(p1Opts.canCall).toBe(true);
    expect(p1Opts.callAmount).toBe(10);
    expect(p1Opts.canRaise).toBe(false);
    expect(engine.performAction('p1', 'raise', 200).ok).toBe(false);
  });

  it('escalates blinds every N hands and finishes when totalHands is reached', () => {
    const engine = new PokerTableEngine('BLIND1', {
      maxPlayers: 9,
      initialChips: 1000,
      smallBlind: 10,
      bigBlind: 20,
      blindMode: 'escalating',
      blindIntervalHands: 2,
      totalHands: 3,
    });
    engine.addPlayer({ id: 'p1', token: 't1', nickname: 'P1', avatar: '🦊', isHost: true });
    engine.addPlayer({ id: 'p2', token: 't2', nickname: 'P2', avatar: '🐼', isHost: false });

    // Hand 1: 10/20
    engine.startGame('p1');
    expect(engine.getBlindInfo(engine.handNumber).smallBlind).toBe(10);
    expect(engine.getBlindInfo(engine.handNumber).bigBlind).toBe(20);
    expect(engine.getBlindInfo(engine.handNumber).handsUntilBlindUp).toBe(2);
    engine.performAction(engine.turnPlayerId!, 'fold');

    // Hand 2: still 10/20, 1 hand left until blind up
    engine.startNextHand();
    expect(engine.handNumber).toBe(2);
    expect(engine.getBlindInfo(engine.handNumber).smallBlind).toBe(10);
    expect(engine.getBlindInfo(engine.handNumber).handsUntilBlindUp).toBe(1);
    engine.performAction(engine.turnPlayerId!, 'fold');

    // Hand 3: blinds double to 20/40!
    engine.startNextHand();
    expect(engine.handNumber).toBe(3);
    expect(engine.getBlindInfo(engine.handNumber).smallBlind).toBe(20);
    expect(engine.getBlindInfo(engine.handNumber).bigBlind).toBe(40);
    engine.performAction(engine.turnPlayerId!, 'fold');

    // Trying to start Hand 4 hits totalHands=3 -> finished!
    engine.startNextHand();
    expect(engine.phase).toBe('finished');
    expect(engine.settlement).toHaveLength(2);
  });
});
