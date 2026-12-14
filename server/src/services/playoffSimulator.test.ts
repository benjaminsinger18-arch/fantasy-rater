import { describe, expect, it } from 'vitest';
import { shuffle, simulatePlayoffProbabilities, type SimTeam } from './playoffSimulator.js';

// Mulberry32: small seeded PRNG so runs are reproducible.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const league = (): SimTeam[] =>
  Array.from({ length: 10 }, (_, i) => ({
    name: `Team ${i + 1}`,
    wins: 5 - Math.floor(i / 2),
    losses: 3 + Math.floor(i / 2),
    ties: 0,
    currentPoints: 900 - i * 20,
  }));

describe('simulatePlayoffProbabilities', () => {
  it('returns a percentage in [0, 100] for every team', () => {
    const odds = simulatePlayoffProbabilities(league(), 4, 6, 500, seeded(1));
    expect(Object.keys(odds)).toHaveLength(10);
    for (const p of Object.values(odds)) {
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(100);
    }
  });

  it('playoff odds sum to roughly playoffSpots x 100', () => {
    const odds = simulatePlayoffProbabilities(league(), 4, 6, 1000, seeded(2));
    const sum = Object.values(odds).reduce((a, b) => a + b, 0);
    // Each team is rounded to a whole percent, so allow +/-1 per team.
    expect(Math.abs(sum - 400)).toBeLessThanOrEqual(10);
  });

  it('gives a mathematically locked-in team ~100%', () => {
    const teams = league();
    teams[0] = { ...teams[0], wins: 13, losses: 0, currentPoints: 2000 };
    const odds = simulatePlayoffProbabilities(teams, 4, 2, 500, seeded(3));
    expect(odds['Team 1']).toBe(100);
  });

  it('with no weeks left, odds follow current standings', () => {
    const odds = simulatePlayoffProbabilities(league(), 4, 0, 50, seeded(4));
    expect(odds['Team 1']).toBe(100);
    expect(odds['Team 4']).toBe(100);
    expect(odds['Team 5']).toBe(0);
  });

  it('is deterministic for a given seed', () => {
    const a = simulatePlayoffProbabilities(league(), 4, 6, 300, seeded(42));
    const b = simulatePlayoffProbabilities(league(), 4, 6, 300, seeded(42));
    expect(a).toEqual(b);
  });
});

describe('shuffle', () => {
  it('keeps every element', () => {
    const out = shuffle([...Array(10).keys()], seeded(5));
    expect([...out].sort((a, b) => a - b)).toEqual([...Array(10).keys()]);
  });

  it('is roughly uniform over positions', () => {
    const rng = seeded(6);
    const n = 4;
    const runs = 40000;
    const counts = Array.from({ length: n }, () => Array(n).fill(0));
    for (let r = 0; r < runs; r++) {
      shuffle([...Array(n).keys()], rng).forEach((v, pos) => counts[v][pos]++);
    }
    for (const row of counts) for (const c of row) expect(Math.abs(c / runs - 1 / n)).toBeLessThan(0.02);
  });
});
