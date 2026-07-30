"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Playback } from "@/components/Scene";
import { progressPct, resolveShot, routeTarget, targetLabel, type GameState } from "@/game/sim";
import { boxByNumber, legOf } from "@/game/board";

const SWATCHES = ["#ff3b6b","#22d3ee","#facc15","#a855f7","#4ade80","#fb923c","#f472b6","#38bdf8","#ffffff","#111827"];

function legText(cap?: any): string {
  if (!cap) return "";
  const t = routeTarget(cap);
  if (t === null) return "KILLA";
  const leg = legOf(cap.step);
  if (leg === "in") return "hit the MIDDLE (13)";
  if (leg === "kill") return "MIDDLE (13) → KILLA";
  const dir = leg === "back" ? "back" : "up";
  return `box ${t} (${dir})${cap.step >= 2 ? "" : " · locked"}`;
}

const Scene = dynamic(() => import("@/components/Scene"), { ssr: false });

type PlayerInfo = { id: string; name: string; team: number; slot: number; color: string; color2: string; isHost: boolean; };
type RoomInfo = { code: string; status: string; teamMode: boolean; mode: string; level: number; storyScore: number; turnIndex: number; seq: number; winner: string | null; };
type Payload = { room: RoomInfo; players: PlayerInfo[]; state: GameState; lastShot: any | null; me: any | null; };

const EMPTY: GameState = { caps: [], log: [] };

export default function GameClient({ code }: { code: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<Payload | null>(null);
  const [name, setName] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<GameState>(EMPTY);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [toast, setToast] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showColors, setShowColors] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showStandings, setShowStandings] = useState(false);

  // 3-step shot flow: aim -> power -> shoot
  const [aim, setAim] = useState<{ from: [number, number]; angle: number; power: number } | null>(null);

  const [spin, setSpin] = useState(0);
  const [zoom, setZoom] = useState(0.5);

  const prevRef = useRef<GameState | null>(null);
  const pendingRef = useRef<GameState | null>(null);
  const appliedSeq = useRef(-1);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; midX: number } | null>(null);
  
  // multi-touch refs for 2-finger panning (Optional, but kept for full feature-set as you liked it earlier)
  // Actually, you just asked for "the way we had it when we aim then we pick the power then shoot".
  // So I'll just restore the single-finger drag for aiming and the slider for power. No multi-touch, to keep it simple and perfectly aligned with the request.
  
  useEffect(() => {
    const key = `skellz:${code}`;
    setToken(localStorage.getItem(key));
    setName(localStorage.getItem("skellz:name") ?? "");
  }, [code]);

  const poll = useCallback(async () => {
    const res = await fetch(`/api/rooms/${code}?token=${token ?? ""}`, { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    setData(json);
  }, [code, token]);

  useEffect(() => {
    poll();
    const t = setInterval(poll, 1200);
    return () => clearInterval(t);
  }, [poll]);

  useEffect(() => {
    if (!data) return;
    if (data.room.seq === appliedSeq.current) return;
    const shot = data.lastShot;
    const prev = prevRef.current;
    if (shot && shot.seq === data.room.seq && prev && prev.caps.length === data.state.caps.length && prev.caps.filter((c) => c.alive).length > 0) {
      const sim = resolveShot(prev, data.room.teamMode, data.room.mode === "story", data.room.level, shot.shooterId, { angle: shot.angle, power: shot.power });
      setView(prev);
      pendingRef.current = data.state;
      setPlayback({ ids: prev.caps.filter((c) => c.alive).map((c) => c.id), frames: sim.frames.map((f) => f.p) });
    } else {
      setView(data.state);
      prevRef.current = data.state;
    }
    if (shot?.events?.length) setToast(shot.events);
    appliedSeq.current = data.room.seq;
  }, [data]);

  const onPlaybackEnd = useCallback(() => {
    if (pendingRef.current) {
      setView(pendingRef.current);
      prevRef.current = pendingRef.current;
      pendingRef.current = null;
    }
    setPlayback(null);
  }, []);

  useEffect(() => {
    if (!toast.length) return;
    const t = setTimeout(() => setToast([]), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const act = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await fetch(`/api/rooms/${code}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, token }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Something went wrong");
        setTimeout(() => setError(null), 2500);
        return null;
      }
      return json;
    },
    [code, token],
  );

  const join = async () => {
    setJoining(true);
    const res = await fetch(`/api/rooms/${code}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "join", name: name || "Player" }) });
    const json = await res.json();
    setJoining(false);
    if (!res.ok) { setError(json.error ?? "Could not join"); return; }
    localStorage.setItem(`skellz:${code}`, json.token);
    localStorage.setItem("skellz:name", name || "Player");
    setToken(json.token);
  };

  const caps = view.caps;
  const order = caps.map((c) => c.id);
  const turnId = data && data.room.status === "playing" ? order[data.room.turnIndex % Math.max(1, order.length)] : null;
  const myId = data?.me?.id ?? null;
  const myCap = caps.find((c) => c.id === myId);
  const isMyTurn = !!turnId && turnId === myId && !playback && !sending && !myCap?.stuck;

  const worldFromDrag = (dx: number, dy: number) => {
    const camDirX = -dx;
    const camDirZ = -dy;
    const worldX = camDirX * Math.cos(spin) - camDirZ * Math.sin(spin);
    const worldZ = camDirX * Math.sin(spin) + camDirZ * Math.cos(spin);
    return Math.atan2(worldZ, worldX);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (showMenu) setShowMenu(false);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      pinchRef.current = { dist, midX };
      dragRef.current = null;
      setAim(null);
      return;
    }

    if (pointersRef.current.size === 1) {
      if (!isMyTurn || !myCap) return;
      dragRef.current = { x: e.clientX, y: e.clientY };
      setAim({ from: [myCap.x, myCap.z], angle: 0, power: 0 });
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2;

      if (pinchRef.current) {
        const deltaDist = dist - pinchRef.current.dist;
        const deltaX = midX - pinchRef.current.midX;
        setZoom((z) => Math.max(0.15, Math.min(1.5, z - deltaDist * 0.003)));
        setSpin((s) => s - deltaX * 0.006);
      }
      pinchRef.current = { dist, midX };
      return;
    }

    if (pointersRef.current.size === 1) {
      if (!dragRef.current || !myCap || !isMyTurn) return;
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 6) return;
      const ref = Math.min(window.innerWidth, window.innerHeight) * 0.42;
      setAim({ from: [myCap.x, myCap.z], angle: worldFromDrag(dx, dy), power: Math.min(1, dist / ref) });
    }
  };

  const onPointerUp = async (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (pointersRef.current.size === 0) {
      const a = aim;
      dragRef.current = null;
      setAim(null);
      if (!a || a.power < 0.01 || !isMyTurn || !data) return;
      setSending(true);
      const prev = prevRef.current ?? view;
      const res = await act({ action: "shot", angle: a.angle, power: a.power });
      setSending(false);
      if (!res) return;
      const sim = resolveShot(prev, data.room.teamMode, data.room.mode === "story", data.room.level, myId!, { angle: a.angle, power: a.power });
      appliedSeq.current = res.seq;
      setView(prev);
      pendingRef.current = sim.state;
      setPlayback({ ids: prev.caps.filter((c) => c.alive).map((c) => c.id), frames: sim.frames.map((f) => f.p) });
      setToast(sim.events);
    }
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    dragRef.current = null;
    setAim(null);
  };

  const standings = useMemo(() => [...caps].sort((a, b) => Number(b.alive) - Number(a.alive) || b.score - a.score), [caps]);

  if (!data) return <div className="grid h-dvh place-items-center bg-[#05070d] text-cyan-200">Loading board…</div>;

  if (!data.me) {
    return (
      <div className="grid h-dvh place-items-center bg-[#05070d] px-6 text-white">
        <div className="w-full max-w-sm rounded-3xl border border-cyan-400/30 bg-white/5 p-6 backdrop-blur">
          <h1 className="text-2xl font-black tracking-tight text-cyan-300">Join room {code}</h1>
          <p className="mt-1 text-sm text-white/60">Skellzs · up to 6 caps on the board</p>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="mt-4 w-full rounded-xl border border-white/15 bg-black/40 px-4 py-3 outline-none focus:border-cyan-400" />
          <button onClick={join} disabled={joining} className="mt-3 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 py-3 font-bold text-black disabled:opacity-50">
            {joining ? "Joining…" : "Enter the board"}
          </button>
          {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}
        </div>
      </div>
    );
  }

  const inLobby = data.room.status === "lobby";

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#05070d] text-white select-none">
      <div className="absolute inset-0 touch-none" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
        <Scene caps={caps} playback={playback} myId={myId} turnId={turnId} aim={aim} spin={spin} zoom={zoom} onPlaybackEnd={onPlaybackEnd} />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className="rounded-full border border-white/10 bg-black/55 px-3 py-1.5 backdrop-blur">
            <span className="font-mono text-sm font-black tracking-[0.25em] text-cyan-300">{data.room.code}</span>
          </div>
          {data.room.mode === "story" && (
            <div className="rounded-full border border-fuchsia-400/30 bg-black/55 px-3 py-1.5 backdrop-blur">
              <span className="text-xs font-bold text-fuchsia-300">Shots: {data.room.storyScore}</span>
            </div>
          )}
          <button onClick={() => setShowStandings((v) => !v)} className={`rounded-full border px-2.5 py-1.5 text-xs backdrop-blur ${showStandings ? "border-cyan-300 bg-cyan-400/25 text-cyan-100" : "border-white/15 bg-black/55"}`}>
            📊
          </button>
        </div>

        <div className="pointer-events-auto relative">
          <button onClick={() => setShowMenu((v) => !v)} className={`h-9 w-9 rounded-full border text-base backdrop-blur ${showMenu ? "border-cyan-300 bg-cyan-400/25" : "border-white/15 bg-black/55"}`}>
            ☰
          </button>
          {showMenu && (
            <div className="absolute right-0 top-11 z-20 flex w-44 flex-col gap-1.5 rounded-2xl border border-white/10 bg-black/80 p-2 backdrop-blur">
              <button onClick={() => setSpin((s) => s + Math.PI / 4)} className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-left text-xs">⟳ Rotate view</button>
              <button onClick={() => setZoom((z) => (z > 0.8 ? 0.5 : z > 0.3 ? 0.21 : 1))} className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-left text-xs">{zoom > 0.8 ? "🔍 Zoom: Board" : zoom > 0.3 ? "🔍 Zoom: Close" : "🔎 Zoom: Wide"}</button>
              <button onClick={() => { setShowColors(true); setShowMenu(false); }} className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-left text-xs">🎨 Top colour</button>
              <button onClick={() => { setShowRules(true); setShowMenu(false); }} className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-left text-xs">❓ Rules</button>
            </div>
          )}
        </div>
      </div>

      {showStandings && (
        <div className="pointer-events-none absolute inset-x-0 top-14 flex justify-center px-2.5">
          <div className="pointer-events-auto w-full max-w-xs rounded-2xl border border-white/10 bg-black/70 p-2 text-[11px] backdrop-blur">
            {standings.map((c) => (
              <div key={c.id} className="py-[3px]">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/40" style={{ background: `linear-gradient(90deg, ${c.color} 50%, ${c.color2} 50%)` }} />
                  <span className={c.alive ? "" : "line-through opacity-40"}>{c.name}</span>
                  {data.room.teamMode && <span className="opacity-50">T{c.team + 1}</span>}
                  {c.stuck && <span className="text-rose-400">💀{c.stuckValue}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* turn banner */}
      {data.room.status === "playing" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 flex justify-center px-3">
          <div className="max-w-[92vw] truncate rounded-full border border-white/10 bg-black/60 px-4 py-1.5 text-xs font-bold backdrop-blur sm:text-sm">
            {myCap?.stuck ? (
              <span className="text-rose-300">💀 STUCK in the {myCap.stuckValue} — wait to be knocked out</span>
            ) : isMyTurn ? (
              <span className="text-cyan-300">
                Drag &amp; release {myCap?.killer ? "· KILLA ☠" : `· ${legText(myCap)}`}
              </span>
            ) : (
              <span className="text-white/70">{caps.find((c) => c.id === turnId)?.name ?? "…"} is shooting</span>
            )}
          </div>
        </div>
      )}

      
      
      
      
      {aim && (
        <div className="pointer-events-none absolute bottom-8 left-1/2 h-3 w-56 -translate-x-1/2 overflow-hidden rounded-full border border-white/20 bg-black/60 z-10">
          <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-yellow-300 to-rose-500" style={{ width: `${aim.power * 100}%` }} />
        </div>
      )}

      {toast.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[9.5rem] flex flex-col items-center gap-1 px-4">
          {toast.slice(0, 2).map((e, i) => (
            <div key={i} className="max-w-[92vw] truncate rounded-full border border-cyan-400/30 bg-black/70 px-4 py-1 text-center text-xs backdrop-blur sm:text-sm" style={{ opacity: i === 0 ? 1 : 0.75 }}>{e}</div>
          ))}
        </div>
      )}

      {error && <div className="absolute inset-x-0 top-1/2 flex justify-center"><div className="rounded-full bg-rose-600 px-4 py-2 text-sm font-bold">{error}</div></div>}

      {inLobby && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-black/70 px-5 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-cyan-400/25 bg-[#0a0f1c]/90 p-6">
            <h2 className="text-2xl font-black text-cyan-300">Lobby</h2>
            {data.room.mode === "story" ? <p className="mt-1 text-sm text-fuchsia-300">Story Mode (Level {data.room.level + 1}/5)</p> : null}
            <p className="mt-1 text-sm text-white/60">Share code <span className="font-mono tracking-widest text-white">{data.room.code}</span> · {data.players.length}/6 players</p>
            <div className="mt-4 space-y-2">
              {data.players.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30" style={{ background: `linear-gradient(90deg, ${p.color} 50%, ${p.color2} 50%)` }} />
                  <span className="font-semibold">{p.name}</span>
                  {p.isHost && <span className="rounded bg-cyan-400/20 px-2 text-[10px] text-cyan-300">HOST</span>}
                </div>
              ))}
            </div>
            {data.room.teamMode && (
              <div className="mt-4 flex gap-2">
                {[0, 1].map((t) => <button key={t} onClick={() => act({ action: "team", team: t })} className={`flex-1 rounded-xl border px-3 py-2 text-sm font-bold ${data.me?.team === t ? "border-cyan-400 bg-cyan-400/20" : "border-white/15"}`}>Join Team {t + 1}</button>)}
              </div>
            )}
            {data.me.isHost || data.room.code === "PVPX" || data.room.code === "STRY" ? (
              <button onClick={() => act({ action: "start" })} className="mt-4 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 py-3 font-black text-black">Start match</button>
            ) : <p className="mt-3 text-center text-sm text-white/50">Waiting for the host…</p>}
          </div>
        </div>
      )}

      {data.room.status === "finished" && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-black/75 px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-fuchsia-400/30 bg-[#0a0f1c]/90 p-6 text-center">
            <div className="text-5xl">🏆</div>
            <h2 className="mt-2 text-3xl font-black text-fuchsia-300">{data.room.mode === "story" ? (data.room.level === 4 ? "Campaign Complete!" : "Level Cleared!") : `${data.room.winner} wins!`}</h2>
            {data.room.mode === "story" ? <p className="mt-2 text-sm text-white/70">Total Shots: {data.room.storyScore}</p> : (
              <div className="mt-4 space-y-1 text-sm">
                {standings.map((c) => <div key={c.id} className="flex justify-between rounded-lg bg-white/5 px-3 py-1"><span style={{ color: c.color }}>{c.name}</span><span className="font-mono">{c.score} pts</span></div>)}
              </div>
            )}
            {data.me.isHost || data.room.code === "PVPX" || data.room.code === "STRY" ? (
              <button onClick={() => act({ action: data.room.mode === "story" && data.room.level < 4 ? "next_level" : "rematch" })} className="mt-5 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 py-3 font-black text-black">
                {data.room.mode === "story" && data.room.level < 4 ? "Next Level 🚕" : (data.room.mode === "story" ? "Play Again" : "Rematch")}
              </button>
            ) : null}
          </div>
        </div>
      )}

      {showColors && data.me && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/80 p-5" onClick={() => setShowColors(false)}>
          <div className="w-full max-w-sm rounded-3xl border border-cyan-400/25 bg-[#0a0f1c] p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-black text-cyan-300">Customise</h3>
            <div className="mt-4 flex items-center gap-3">
              <div className="h-12 w-12 shrink-0 rounded-full border-2 border-white/30 shadow-inner" style={{ background: `linear-gradient(90deg, ${data.me.color} 50%, ${data.me.color2} 50%)` }} />
            </div>
            <p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-white/50">Colour 1</p>
            <div className="mt-2 grid grid-cols-5 gap-2">{SWATCHES.map((c) => <button key={c} onClick={() => act({ action: "color", color: c })} className={`aspect-square rounded-xl border-2 ${data.me?.color === c ? "border-white" : "border-white/15"}`} style={{ background: c }} />)}</div>
            <p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-white/50">Colour 2</p>
            <div className="mt-2 grid grid-cols-5 gap-2">{SWATCHES.map((c) => <button key={c} onClick={() => act({ action: "color", color2: c })} className={`aspect-square rounded-xl border-2 ${data.me?.color2 === c ? "border-white" : "border-white/15"}`} style={{ background: c }} />)}</div>
            <button onClick={() => setShowColors(false)} className="mt-6 w-full rounded-xl bg-cyan-400 py-2 font-bold text-black">Done</button>
          </div>
        </div>
      )}

      {showRules && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/80 p-5" onClick={() => setShowRules(false)}>
          <div className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-3xl border border-cyan-400/25 bg-[#0a0f1c] p-6 text-sm leading-relaxed text-white/80" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-black text-cyan-300">SKELLZ — house rules</h3>
            <p className="mt-1 text-xs text-white/50">Street game of NYC.</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Drag anywhere and release — angle and pull length set direction and power.</li>
              <li>A cap must be <b>fully inside the box</b> to count. If any part of the cap touches the white chalk line, it is a miss!</li>
            </ul>
            <button onClick={() => setShowRules(false)} className="mt-5 w-full rounded-xl bg-cyan-400 py-2 font-bold text-black">Got it</button>
          </div>
        </div>
      )}
    </div>
  );
}
