import { FormatId, Match, Player, Standing, matchPlayers } from "./types";

export function computeStandings(players: Player[], matches: Match[], format: FormatId = "pickleball"): Standing[] {
  const table = new Map<string, Standing>();
  for (const p of players) {
    table.set(p.id, { playerId: p.id, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0, diff: 0, played: 0 });
  }

  for (const m of matches) {
    if (m.is_fun || m.status !== "confirmed" || m.score_a === null || m.score_b === null) continue;
    const sides: Array<[(string | null)[], number, number]> = [
      [[m.a1, m.a2], m.score_a, m.score_b],
      [[m.b1, m.b2], m.score_b, m.score_a],
    ];
    for (const [ids, mine, theirs] of sides) {
      for (const id of ids) {
        const s = id ? table.get(id) : undefined;
        if (!s) continue;
        s.played += 1;
        s.pf += mine;
        s.pa += theirs;
        s.diff += mine - theirs;
        if (mine > theirs) s.wins += 1;
        else if (mine < theirs) s.losses += 1;
        else s.ties += 1;
      }
    }
  }

  // padel: individual leaderboard is total points scored, wins break ties.
  // pickleball: most wins, then point difference.
  const byPoints = (x: Standing, y: Standing): number => y.pf - x.pf || y.wins - x.wins || y.diff - x.diff;
  const byWins = (x: Standing, y: Standing): number => y.wins - x.wins || y.diff - x.diff || y.pf - x.pf;
  return [...table.values()].sort(format === "padel" ? byPoints : byWins);
}

/** Rank index per player; players tied on wins and diff share a rank. */
export function rankIndex(standings: Standing[]): Map<string, number> {
  const ranks = new Map<string, number>();
  standings.forEach((s) => {
    const better = standings.filter(
      (o) => o.wins > s.wins || (o.wins === s.wins && o.diff > s.diff),
    ).length;
    ranks.set(s.playerId, better);
  });
  return ranks;
}

export { matchPlayers };
