export interface SimTeam {
  name: string;
  wins: number;
  losses: number;
  ties: number;
  currentPoints: number;
}

export type Rng = () => number;

function gaussianRandom(mean: number, sigma: number, rng: Rng): number {
  const u = Math.max(Number.EPSILON, rng());
  const v = Math.max(Number.EPSILON, rng());
  return mean + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Fisher-Yates: unbiased, unlike sort(() => Math.random() - 0.5).
export function shuffle<T>(arr: T[], rng: Rng = Math.random): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function simulatePlayoffProbabilities(
  teams: SimTeam[],
  playoffSpots: number,
  weeksRemaining: number,
  simCount = 500,
  rng: Rng = Math.random,
): Record<string, number> {
  const n = teams.length;
  const playoffCounts: Record<string, number> = {};
  for (const t of teams) playoffCounts[t.name] = 0;

  for (let sim = 0; sim < simCount; sim++) {
    const simWins = teams.map(t => t.wins);
    const simPts = teams.map(t => t.currentPoints);

    for (let week = 0; week < weeksRemaining; week++) {
      const indices = shuffle([...Array(n).keys()], rng);
      for (let i = 0; i + 1 < indices.length; i += 2) {
        const a = indices[i], b = indices[i + 1];
        const gamesA = Math.max(1, teams[a].wins + teams[a].losses + teams[a].ties + week);
        const gamesB = Math.max(1, teams[b].wins + teams[b].losses + teams[b].ties + week);
        const avgA = simPts[a] / gamesA;
        const avgB = simPts[b] / gamesB;
        const scoreA = Math.max(0, gaussianRandom(avgA, avgA * 0.22, rng));
        const scoreB = Math.max(0, gaussianRandom(avgB, avgB * 0.22, rng));
        simPts[a] += scoreA;
        simPts[b] += scoreB;
        if (scoreA > scoreB) simWins[a]++;
        else if (scoreB > scoreA) simWins[b]++;
      }
    }

    const ranked = teams
      .map((t, i) => ({ name: t.name, wins: simWins[i], pts: simPts[i] }))
      .sort((a, b) => b.wins !== a.wins ? b.wins - a.wins : b.pts - a.pts);

    for (let i = 0; i < Math.min(playoffSpots, ranked.length); i++) {
      playoffCounts[ranked[i].name]++;
    }
  }

  const result: Record<string, number> = {};
  for (const [name, count] of Object.entries(playoffCounts)) {
    result[name] = Math.round((count / simCount) * 100);
  }
  return result;
}
