"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [teamMode, setTeamMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(localStorage.getItem("skellz:name") ?? "");
  }, []);

  const create = async (mode: "pvp" | "story" = "pvp") => {
    setBusy(true);
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name || "Host", teamMode, mode }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Failed");
    localStorage.setItem(`skellz:${json.code}`, json.token);
    localStorage.setItem("skellz:name", name || "Host");
    router.push(`/play/${json.code}`);
  };

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#05070d] text-white">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-cyan-500/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-fuchsia-600/25 blur-3xl" />
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-12">
        <div>
          <p className="text-xs uppercase tracking-[0.4em] text-cyan-300/80">Street game · reborn</p>
          <h1 className="mt-2 bg-gradient-to-r from-cyan-300 via-white to-fuchsia-400 bg-clip-text text-7xl font-black leading-none text-transparent">
            SKELLZ
          </h1>
          <p className="mt-3 text-sm text-white/60">
            The NYC milk-top street classic — 3D, on your phone, up to 6 players online.
          </p>
          <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-3 text-[12px] leading-relaxed text-white/70">
            <b className="text-cyan-300">The route:</b> break from START → hit the MIDDLE → run 1 to 13 → run it
            backwards 13 to 1 → back to the MIDDLE and you&apos;re a <b className="text-fuchsia-300">KILLA ☠</b>.
            Land on a middle number (2·4·6·8) on your first break and you start your run from there; miss and next
            time any middle number just moves you forward to box 1. Land dead-center on 13 and you skip straight to
            the backward pass.
            <br />
            <b className="text-cyan-300">Clean landings blaze forward 3:</b> hit your own target box on your{" "}
            <b>first try</b> and you jump 3 boxes ahead automatically — but miss it once and a later hit only moves
            you the normal 1 box.
            <br />
            <b className="text-cyan-300">Tops are locked:</b> everybody has to make box 1 before they can hit another
            top — hit one early and you start all over.
            <br />
            <b className="text-rose-300">The middle bites:</b> land in the 2 · 4 · 6 · 8 panels instead of 13 and
            you&apos;re stuck — whoever knocks you out advances that many boxes.
            <br />
            <b className="text-fuchsia-300">Killas:</b> hitting a killa (while you aren&apos;t one) pushes you 1 box
            — it doesn&apos;t make you a killa. A killa needs 3 hits to take down a regular top.
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="w-full rounded-xl border border-white/15 bg-black/40 px-4 py-3 outline-none focus:border-cyan-400"
          />
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => setTeamMode(false)}
              className={`flex-1 rounded-xl border py-2 text-sm font-bold ${!teamMode ? "border-cyan-400 bg-cyan-400/20" : "border-white/15"}`}
            >
              Free for all
            </button>
            <button
              onClick={() => setTeamMode(true)}
              className={`flex-1 rounded-xl border py-2 text-sm font-bold ${teamMode ? "border-fuchsia-400 bg-fuchsia-400/20" : "border-white/15"}`}
            >
              Co-op teams
            </button>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => { setTeamMode(false); create("pvp"); }}
              disabled={busy}
              className="flex-1 rounded-xl bg-cyan-400 py-3 font-black text-black disabled:opacity-50"
            >
              Play PvP
            </button>
            <button
              onClick={() => { setTeamMode(false); create("story"); }}
              disabled={busy}
              className="flex-1 rounded-xl bg-fuchsia-500 py-3 font-black text-black disabled:opacity-50"
            >
              Story Mode
            </button>
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur">
          <label className="text-xs uppercase tracking-widest text-white/50">Join with code</label>
          <div className="mt-2 flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 4))}
              placeholder="ABCD"
              className="w-full rounded-xl border border-white/15 bg-black/40 px-4 py-3 text-center font-mono text-xl tracking-[0.4em] outline-none focus:border-fuchsia-400"
            />
            <button
              onClick={() => {
                if (code.length === 4) router.push(`/play/${code}`);
              }}
              disabled={!code || code.length !== 4}
              className="rounded-xl bg-gradient-to-r from-fuchsia-500 to-cyan-400 px-5 font-black text-black"
            >
              Play / Share
            </button>
          </div>
        </div>

        {/* Global persistent links */}
        <div className="rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur">
          <label className="text-xs uppercase tracking-widest text-white/50">Global Matchmaking</label>
          <p className="mt-1 mb-3 text-xs text-white/60">
            Share these permanent links to drop straight into the same lobby anytime.
          </p>
          <div className="space-y-2">
            <button
              onClick={() => router.push(`/play/PVPX`)}
              className="w-full rounded-xl border border-cyan-400/30 bg-cyan-400/10 py-3 text-sm font-bold text-cyan-300"
            >
              Public PvP Room
            </button>
            <button
              onClick={() => router.push(`/play/STRY`)}
              className="w-full rounded-xl border border-fuchsia-400/30 bg-fuchsia-400/10 py-3 text-sm font-bold text-fuchsia-300"
            >
              Public Story Room
            </button>
          </div>
        </div>

        {/* Mobile PWA Installation Guide & Quick Scan */}
        <div className="rounded-3xl border border-cyan-400/20 bg-cyan-400/5 p-5 text-center backdrop-blur">
          <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">Play on Mobile right now</span>
          <p className="mt-1 text-xs text-white/70">
            For the best touch controls, open this page on your phone, tap your browser menu, and select <b>&ldquo;Add to Home Screen&rdquo;</b>.
          </p>
          <div className="mt-3 flex justify-center rounded-2xl bg-white p-3 inline-block mx-auto">
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=130x150&color=05070d&data=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "https://skelzie.com")}`}
              alt="Scan to open on phone"
              className="h-28 w-28 object-contain"
            />
          </div>
          <span className="mt-2 block text-[10px] font-mono text-cyan-300/60">SCAN WITH YOUR PHONE CAMERA</span>
        </div>

        {error && <p className="text-center text-sm text-rose-400">{error}</p>}
        <p className="text-center text-[11px] text-white/35">
          Based on Skellz (skelly / scully / caps) — played on NYC streets since the 1950s.
        </p>
        <p className="text-center text-[11px] font-bold tracking-widest text-white/25">
          A game made by <span className="text-cyan-300/60">DUKE$</span>
        </p>
      </div>
    </main>
  );
}
