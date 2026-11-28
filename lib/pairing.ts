import { Match, NewMatch, Player } from "./types";
import { computeStandings, rankIndex } from "./standings";

interface Unit {
  ids: string[];
}

const ITERATIONS = 600;

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

function bump(map: Map<string, number>, a: string | null, b: string | null): void {
  if (!a || !b) return;
  const k = pairKey(a, b);
  map.set(k, (map.get(k) ?? 0) + 1);
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

interface Court {
  players: string[];
  teams: [string, string, string, string];
  cost: number;
}

/**
 * Generate the matches for one round.
 * - Couples (mutual fixed partners) always stay together.
 * - Players who have played fewer scoring games get priority for a real court.
 * - Similar-ranked players are grouped together (winners with winners).
 * - Repeat partners / repeat opponents are heavily penalised.
 * - Leftover players (when fewer than courts*4) get a non-scoring "fun" match on the next free court.
 */
export function generateRound(
  players: Player[],
  history: Match[],
  courts: number,
  round: number,
): NewMatch[] {
  const active = players.filter((p) => p.active);
  const activeIds = new Set(active.map((p) => p.id));
  const courtCount = Math.min(courts, Math.floor(active.length / 4));
  if (courtCount < 1) throw new Error("Need at least 4 active players to start a round");

  const playedCount = new Map<string, number>();
  const partnered = new Map<string, number>();
  const opposed = new Map<string, number>();
  for (const m of history) {
    bump(partnered, m.a1, m.a2);
    bump(partnered, m.b1, m.b2);
    for (const a of [m.a1, m.a2]) for (const b of [m.b1, m.b2]) bump(opposed, a, b);
    if (!m.is_fun) {
      for (const id of [m.a1, m.a2, m.b1, m.b2]) {
        if (id) playedCount.set(id, (playedCount.get(id) ?? 0) + 1);
      }
    }
  }

  const ranks = rankIndex(computeStandings(players, history));
  const rankOf = (id: string): number => ranks.get(id) ?? 0;
  const coupleOf = new Map<string, string>();
  for (const p of active) {
    if (p.partner_id && activeIds.has(p.partner_id)) coupleOf.set(p.id, p.partner_id);
  }

  const units: Unit[] = [];
  const seen = new Set<string>();
  for (const p of active) {
    if (seen.has(p.id)) continue;
    const partner = coupleOf.get(p.id);
    if (partner && coupleOf.get(partner) === p.id) {
      units.push({ ids: [p.id, partner] });
      seen.add(partner);
    } else {
      units.push({ ids: [p.id] });
    }
    seen.add(p.id);
  }

  const avgPlayed = (u: Unit): number =>
    u.ids.reduce((s, id) => s + (playedCount.get(id) ?? 0), 0) / u.ids.length;

  const slotsNeeded = courtCount * 4;
  let best: { courts: Court[]; leftover: string[]; cost: number } | null = null;

  for (let i = 0; i < ITERATIONS; i++) {
    // 1. who gets a real court: fewest scoring games first, random among ties
    const prioritised = shuffle(units).sort((a, b) => avgPlayed(a) - avgPlayed(b));
    const chosen: Unit[] = [];
    const rest: Unit[] = [];
    let slots = 0;
    // only take a unit if the remaining units can still fill the courts exactly
    // (otherwise couples + odd singles strand a partial court and the round loses a court)
    let singlesLeft = prioritised.filter((u) => u.ids.length === 1).length;
    let couplesLeft = prioritised.length - singlesLeft;
    for (const u of prioritised) {
      if (u.ids.length === 1) singlesLeft--;
      else couplesLeft--;
      const rem = slotsNeeded - slots - u.ids.length;
      let fillable = rem >= 0 && rem <= 2 * couplesLeft + singlesLeft;
      if (fillable && rem > 0) {
        fillable = false;
        for (let c = 0; c <= couplesLeft && 2 * c <= rem; c++) {
          if (rem - 2 * c <= singlesLeft) fillable = true;
        }
      }
      if (fillable) {
        chosen.push(u);
        slots += u.ids.length;
      } else {
        rest.push(u);
      }
    }

    // 2. order chosen units by rank with noise (more noise as iterations go on)
    const scale = 1.5 + (i / ITERATIONS) * active.length;
    const ordered = chosen
      .map((u) => ({
        u,
        key: u.ids.reduce((s, id) => s + rankOf(id), 0) / u.ids.length + (Math.random() - 0.5) * scale,
      }))
      .sort((a, b) => a.key - b.key)
      .map((x) => x.u);

    // 3. fill courts greedily
    const groups: string[][] = [];
    const pool = [...ordered];
    for (let c = 0; c < courtCount; c++) {
      const group: string[] = [];
      for (let k = 0; k < pool.length; ) {
        if (group.length + pool[k].ids.length <= 4) {
          group.push(...pool[k].ids);
          pool.splice(k, 1);
        } else k++;
        if (group.length === 4) break;
      }
      groups.push(group);
    }

    let total = 0;
    const built: Court[] = [];
    const leftover = [...rest.flatMap((u) => u.ids), ...pool.flatMap((u) => u.ids)];
    for (const g of groups) {
      if (g.length < 4) {
        total += 1000;
        leftover.push(...g);
        continue;
      }
      const court = bestSplit(g, partnered, opposed, coupleOf, rankOf);
      total += court.cost;
      built.push(court);
    }

    if (!best || total < best.cost) best = { courts: built, leftover, cost: total };
    if (total === 0) break;
  }

  if (!best) throw new Error("Could not generate round");

  const sorted = [...best.courts].sort(
    (a, b) => avgRank(a.players, rankOf) - avgRank(b.players, rankOf),
  );
  const result: NewMatch[] = sorted.map((c, idx) => ({
    round,
    court: idx + 1,
    a1: c.teams[0],
    a2: c.teams[1],
    b1: c.teams[2],
    b2: c.teams[3],
    is_fun: false,
  }));

  // fun court: couples go first so each couple lands on the same team
  const funUnits = new Map<string, string[]>();
  for (const id of shuffle(best.leftover)) {
    const partner = coupleOf.get(id);
    const key = partner && best.leftover.includes(partner) && coupleOf.get(partner) === id ? pairKey(id, partner) : id;
    funUnits.set(key, [...(funUnits.get(key) ?? []), id]);
  }
  const fun = [...funUnits.values()].sort((a, b) => b.length - a.length).flat();
  if (result.length < courts && fun.length >= 2) {
    result.push({
      round,
      court: result.length + 1,
      a1: fun[0] ?? null,
      a2: fun[1] ?? null,
      b1: fun[2] ?? null,
      b2: fun[3] ?? null,
      is_fun: true,
    });
  }
  return result;
}

const avgRank = (ids: string[], rankOf: (id: string) => number): number =>
  ids.reduce((s, id) => s + rankOf(id), 0) / ids.length;

function bestSplit(
  g: string[],
  partnered: Map<string, number>,
  opposed: Map<string, number>,
  coupleOf: Map<string, string>,
  rankOf: (id: string) => number,
): Court {
  const [p0, p1, p2, p3] = g;
  const options: Array<[string, string, string, string]> = [
    [p0, p1, p2, p3],
    [p0, p2, p1, p3],
    [p0, p3, p1, p2],
  ];
  let best: Court | null = null;
  for (const t of options) {
    const teamA = [t[0], t[1]];
    const teamB = [t[2], t[3]];
    let cost = 0;
    for (const id of g) {
      const partner = coupleOf.get(id);
      if (!partner) continue;
      const sameTeam =
        (teamA.includes(id) && teamA.includes(partner)) ||
        (teamB.includes(id) && teamB.includes(partner));
      if (!sameTeam && g.includes(partner)) cost += 500;
    }
    for (const team of [teamA, teamB]) {
      if (coupleOf.get(team[0]) === team[1]) continue; // couples are meant to repeat
      cost += 100 * (partnered.get(pairKey(team[0], team[1])) ?? 0);
    }
    for (const a of teamA) for (const b of teamB) cost += 40 * (opposed.get(pairKey(a, b)) ?? 0);
    const ranks = g.map(rankOf);
    cost += 2 * (Math.max(...ranks) - Math.min(...ranks)) * 0.1;
    const strengthA = teamA.reduce((s, id) => s + rankOf(id), 0);
    const strengthB = teamB.reduce((s, id) => s + rankOf(id), 0);
    cost += Math.abs(strengthA - strengthB) * 0.2;
    if (!best || cost < best.cost) best = { players: g, teams: t, cost };
  }
  if (!best) throw new Error("No split found");
  return best;
}
