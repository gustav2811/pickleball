"use client";

import { ButtonHTMLAttributes, ReactNode, useEffect, useState } from "react";
import { FormatId, Player, Standing } from "@/lib/types";

type Variant = "primary" | "dark" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "pill-fill",
  dark: "pill-fill",
  ghost: "",
  danger: "pill-fill !bg-ink-dp",
};

export function Btn({
  variant = "primary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }): ReactNode {
  return <button {...rest} className={`pill ${VARIANTS[variant]} ${className}`} />;
}

export function PlayerChip({ p, big = false }: { p: Player | undefined; big?: boolean }): ReactNode {
  if (!p) return <span className="opacity-40">—</span>;
  return (
    <span className="flex items-center gap-2">
      <span className={big ? "text-4xl" : "text-2xl"}>{p.avatar}</span>
      <span className={`disp ${big ? "text-2xl" : "text-lg"}`}>{p.name}</span>
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }): ReactNode {
  return <div className={`card ${className}`}>{children}</div>;
}

export function Topbar({ title, tag }: { title: string; tag?: string }): ReactNode {
  return (
    <div className="rule flex items-end justify-between gap-3 pb-3">
      <h1 className="disp text-4xl">{title}</h1>
      {tag && <span className="pb-1 text-right text-sm">{tag}</span>}
    </div>
  );
}

export function ErrorBar({ message }: { message: string | null }): ReactNode {
  if (!message) return null;
  return <div className="card bg-ink text-lg font-semibold text-paper">{message}</div>;
}

const RAIN = ["🏓", "🎂", "🥒", "🎉", "🦅", "🥳"];

/** Easter egg: emoji rain. Mount it, it removes itself after a few seconds. */
export function EmojiRain({ onDone, emojis = RAIN }: { onDone: () => void; emojis?: string[] }): ReactNode {
  const [drops] = useState(() =>
    Array.from({ length: 36 }, (_, i) => ({
      id: i,
      emoji: emojis[i % emojis.length],
      left: Math.random() * 100,
      delay: Math.random() * 1.5,
      duration: 2.5 + Math.random() * 2,
    })),
  );
  useEffect(() => {
    const t = setTimeout(onDone, 5500);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {drops.map((d) => (
        <span
          key={d.id}
          className="rain-drop absolute -top-12 text-4xl"
          style={{ left: `${d.left}%`, animationDelay: `${d.delay}s`, animationDuration: `${d.duration}s` }}
        >
          {d.emoji}
        </span>
      ))}
    </div>
  );
}

export function Leaderboard({
  standings,
  players,
  mode,
  highlightId,
  format = "pickleball",
}: {
  standings: Standing[];
  players: Player[];
  mode: "players" | "couples";
  highlightId?: string;
  format?: FormatId;
}): ReactNode {
  const byId = new Map(players.map((p) => [p.id, p]));
  // padel ranks on points scored, wins break ties; pickleball ranks on wins, then point difference
  const padel = format === "padel";
  const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));
  const big = (s: Standing): string => String(padel ? s.pf : s.wins);
  const small = (s: Standing): string => (padel ? `${s.wins}W` : `${signed(s.diff)} pts`);
  const bigHead = padel ? "Pts" : "Wins";
  const rows: Array<{ key: string; label: ReactNode; short: string; s: Standing; mine: boolean }> = [];
  const used = new Set<string>();
  for (const s of standings) {
    const p = byId.get(s.playerId);
    if (!p || (!p.active && s.played === 0)) continue;
    if (mode === "couples") {
      if (!p.partner_id || used.has(p.id)) continue;
      const partner = byId.get(p.partner_id);
      if (!partner) continue;
      used.add(p.id);
      used.add(partner.id);
      rows.push({
        key: p.id,
        label: (
          <span className="disp text-lg">
            {p.avatar}
            {partner.avatar} {p.name} &amp; {partner.name}
          </span>
        ),
        short: `${p.avatar}${partner.avatar} ${p.name}/${partner.name}`,
        s,
        mine: p.id === highlightId || partner.id === highlightId,
      });
    } else {
      rows.push({
        key: p.id,
        label: (
          <span className="disp text-xl">
            {p.avatar} {p.name}
          </span>
        ),
        short: `${p.avatar} ${p.name}`,
        s,
        mine: p.id === highlightId,
      });
    }
  }
  if (rows.length === 0) return <p className="py-6 text-center text-xl">Nothing here yet.</p>;

  // 8 padel players still fit one roomy column; beyond that (or 7 pickleball players) go two-up
  if (rows.length > (padel ? 8 : 7)) {
    const perCol = Math.ceil(rows.length / 2);
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="rule flex justify-between pb-1 text-xs uppercase tracking-[0.16em]">
          <span>No. / {mode === "couples" ? "Couple" : "Player"}</span>
          <span>{bigHead}</span>
        </div>
        <div
          className="grid min-h-0 flex-1 grid-flow-col gap-x-4"
          style={{ gridTemplateRows: `repeat(${perCol}, minmax(0, 1fr))` }}
        >
          {rows.map((r, i) => (
            <div
              key={r.key}
              className={`rule-soft flex min-h-0 items-center gap-2 overflow-hidden px-1 ${
                r.mine ? "bg-ink text-paper" : ""
              }`}
            >
              <span className="w-5 text-xs">{i === 0 ? "★" : String(i + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="disp block truncate text-sm">{r.short}</span>
                <span className="block text-[11px] leading-none opacity-80">{small(r.s)}</span>
              </span>
              <span className="disp text-xl">{big(r.s)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1">
      <div className="rule grid grid-cols-[2.2rem_1fr_3rem_3.6rem] pb-2 text-sm uppercase tracking-[0.16em]">
        <span>No.</span>
        <span>{mode === "couples" ? "Couple" : "Player"}</span>
        <span className="text-right">{padel ? "Pts" : "Win"}</span>
        <span className="text-right">{padel ? "Win" : "+/−"}</span>
      </div>
      {rows.map((r, i) => (
        <div
          key={r.key}
          className={`rule-soft grid grid-cols-[2.2rem_1fr_3rem_3.6rem] items-center py-2 ${
            r.mine ? "-mx-2 bg-ink px-2 text-paper" : ""
          }`}
        >
          <span className="text-lg">{i === 0 ? "★" : String(i + 1).padStart(2, "0")}</span>
          <span className="truncate">{r.label}</span>
          <span className="disp text-right text-3xl">{big(r.s)}</span>
          <span className="text-right text-lg">{padel ? r.s.wins : signed(r.s.diff)}</span>
        </div>
      ))}
    </div>
  );
}
