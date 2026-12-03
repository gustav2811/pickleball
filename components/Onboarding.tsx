"use client";

import Link from "next/link";
import { ReactNode, useState } from "react";
import { api } from "@/lib/client";
import { FormatConfig } from "@/lib/format";
import { AVATARS, Player } from "@/lib/types";
import { Btn, ErrorBar } from "./ui";

export type Step = "code" | "who" | "new";

export function Onboarding({
  players,
  format,
  onDone,
  onBadgeTap,
  initialStep = "code",
}: {
  players: Player[];
  format: FormatConfig;
  onDone: (playerId: string) => void;
  onBadgeTap: () => void;
  initialStep?: Step;
}): ReactNode {
  const [step, setStep] = useState<Step>(initialStep);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [partnerId, setPartnerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submitCode = async (value: string): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth", { code: value });
      setStep("who");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const join = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ player: Player }>("/api/join", {
        code,
        name,
        avatar,
        partnerId: format.fixedSchedule || partnerId === "" ? null : partnerId,
      });
      onDone(res.player.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const badge = (
    <button onClick={onBadgeTap} className="badge active:scale-90">
      {format.brand.badge}
    </button>
  );

  if (step === "code") {
    return (
      <div className="flex h-full flex-col justify-between">
        <header className="flex flex-col gap-4 pt-2">
          <div className="flex items-center gap-3">
            {badge}
            <span className="text-xl">{format.brand.edition}</span>
          </div>
          <h1 className="disp text-[84px]">
            {format.brand.heading[0]}
            <br />
            {format.brand.heading[1]}
          </h1>
          <div className="rule-soft" />
          <p className="text-lg">{format.brand.blurb}</p>
        </header>
        <div className="flex flex-col gap-3 pb-2">
          <div className="label">Enter the 4-digit code</div>
          <input
            value={code}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={4}
            autoFocus
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, 4);
              setCode(v);
              if (v.length === 4) void submitCode(v);
            }}
            className="field numeral text-center !text-6xl tracking-[0.3em]"
            placeholder="0000"
          />
          <ErrorBar message={error} />
          {busy && <p className="text-center text-lg">Checking…</p>}
          <div className="flex justify-between pt-1 text-base underline">
            <Link href="/rules">How to play</Link>
            <Link href="/admin">Admin</Link>
          </div>
        </div>
      </div>
    );
  }

  const header = (
    <div className="rule flex items-center gap-3 pb-3">
      {badge}
      <span className="disp text-3xl">{format.brand.heading.join(" ")}</span>
    </div>
  );

  if (step === "who") {
    const cols = players.length > 16 ? "grid-cols-5" : "grid-cols-4";
    return (
      <div className="flex h-full min-h-0 flex-col gap-3">
        {header}
        <div className="label">Already joined? Tap your name</div>
        {players.length === 0 ? (
          <p className="flex-1 text-lg">Nobody yet. Be the first!</p>
        ) : (
          <div className={`grid min-h-0 flex-1 content-start gap-x-1 gap-y-2 ${cols}`}>
            {players.map((p) => (
              <button
                key={p.id}
                onClick={() => onDone(p.id)}
                className="flex min-w-0 flex-col items-center gap-0.5 py-1 active:bg-ink active:text-paper"
              >
                <span className="text-3xl leading-none">{p.avatar}</span>
                <span className="disp w-full truncate text-center text-[11px]">{p.name}</span>
              </button>
            ))}
          </div>
        )}
        <Btn onClick={() => setStep("new")}>I&apos;m new here</Btn>
      </div>
    );
  }

  const available = players.filter((p) => !p.partner_id);
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {header}
      <div className="flex flex-col gap-1">
        <div className="label">Your name</div>
        <input
          value={name}
          maxLength={24}
          autoFocus
          onChange={(e) => setName(e.target.value)}
          className="field disp !py-2 !text-3xl"
          placeholder="Name"
        />
      </div>
      <div className="flex flex-col gap-1">
        <div className="label">Pick your avatar</div>
        <div className="grid grid-cols-8 gap-1">
          {AVATARS.map((a) => (
            <button
              key={a}
              onClick={() => setAvatar(a)}
              className={`aspect-square border-[1.5px] border-ink text-2xl leading-none ${avatar === a ? "bg-ink" : ""}`}
            >
              {a}
            </button>
          ))}
        </div>
      </div>
      {!format.fixedSchedule && (
        <div className="flex flex-col gap-1">
          <div className="label">Partner (optional)</div>
          <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)} className="field !text-xl">
            <option value="">🎲 Surprise me</option>
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.avatar} {p.name}
              </option>
            ))}
          </select>
          <p className="text-sm opacity-80">A partner stays with you all rounds. Otherwise we shuffle.</p>
        </div>
      )}
      <div className="mt-auto flex flex-col gap-2">
        <ErrorBar message={error} />
        <Btn disabled={busy || name.trim() === ""} onClick={() => void join()}>
          {busy ? "Joining…" : "Let's play"}
        </Btn>
      </div>
    </div>
  );
}
