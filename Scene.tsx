import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { players, rooms } from "@/db/schema";
import { COLORS, COLORS2 } from "@/game/colors";
import { makeCap, resolveShot, type Cap, type GameState } from "@/game/sim";

export const dynamic = "force-dynamic";

import { leaderboards } from "@/db/schema";

type Body = {
  action: "join" | "start" | "shot" | "team" | "rematch" | "color" | "next_level";
  name?: string;
  token?: string;
  team?: number;
  color?: string;
  color2?: string;
  angle?: number;
  power?: number;
};

const HEX = /^#[0-9a-fA-F]{6}$/;

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as Body;
  
  let [room] = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase()));
  
  // Auto-create persistent global rooms if they don't exist
  if (!room && (code.toUpperCase() === "PVPX" || code.toUpperCase() === "STRY")) {
    const isStory = code.toUpperCase() === "STRY";
    [room] = await db
      .insert(rooms)
      .values({
        code: code.toUpperCase(),
        hostToken: "global_room",
        teamMode: false,
        mode: isStory ? "story" : "pvp",
        level: 0,
        storyScore: 0,
        state: { caps: [], log: [] },
      })
      .returning();
  }

  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });

  const roster = (await db.select().from(players).where(eq(players.roomId, room.id))).sort(
    (a, b) => a.slot - b.slot,
  );

  if (body.action === "join") {
    const existing = roster.find((p) => p.token === body.token);
    if (existing) return NextResponse.json({ token: existing.token, code: room.code });
    if (room.status !== "lobby")
      return NextResponse.json({ error: "Game already started" }, { status: 400 });
    if (roster.length >= 6) return NextResponse.json({ error: "Room is full (6 max)" }, { status: 400 });
    const token = nanoid(16);
    const slot = roster.length;
    await db.insert(players).values({
      roomId: room.id,
      token,
      name: (body.name || `Player ${slot + 1}`).slice(0, 14),
      slot,
      team: room.teamMode ? slot % 2 : 0,
      color: COLORS[slot % COLORS.length],
      color2: COLORS2[slot % COLORS2.length],
    });
    return NextResponse.json({ token, code: room.code });
  }

  const me = roster.find((p) => p.token === body.token);
  if (!me) return NextResponse.json({ error: "Not in this room" }, { status: 403 });

  if (body.action === "color") {
    const updates: { color?: string; color2?: string } = {};
    if (body.color !== undefined) {
      if (!HEX.test(body.color)) return NextResponse.json({ error: "Bad colour" }, { status: 400 });
      updates.color = body.color;
    }
    if (body.color2 !== undefined) {
      if (!HEX.test(body.color2)) return NextResponse.json({ error: "Bad second colour" }, { status: 400 });
      updates.color2 = body.color2;
    }
    if (Object.keys(updates).length === 0)
      return NextResponse.json({ error: "No colour given" }, { status: 400 });
    await db.update(players).set(updates).where(eq(players.id, me.id));
    // live-update the wax colours of the cap already on the board
    const state = room.state as GameState;
    if (state?.caps?.length) {
      const caps = state.caps.map((c) => (c.id === String(me.id) ? { ...c, ...updates } : c));
      await db
        .update(rooms)
        .set({ state: { ...state, caps }, seq: room.seq + 1, updatedAt: new Date() })
        .where(eq(rooms.id, room.id));
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "team") {
    await db
      .update(players)
      .set({ team: body.team === 1 ? 1 : 0 })
      .where(eq(players.id, me.id));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "start" || body.action === "rematch") {
    const isGlobal = room.code === "PVPX" || room.code === "STRY";
    if (!me.isHost && !isGlobal) return NextResponse.json({ error: "Only the host can start" }, { status: 403 });
    if (roster.length < 1) return NextResponse.json({ error: "Need players" }, { status: 400 });
    const caps: Cap[] = roster.map((p, i) =>
      makeCap(String(p.id), p.name, p.color, room.teamMode ? p.team : i, i, p.color2),
    );
    const state: GameState = { caps, log: ["Game on! Flick from START for box 1."] };
    await db
      .update(rooms)
      .set({
        status: "playing",
        state,
        turnIndex: 0,
        seq: room.seq + 1,
        lastShot: null,
        winner: null,
        storyScore: 0,
        level: 0,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, room.id));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "next_level") {
    const isGlobal = room.code === "STRY";
    if (!me.isHost && !isGlobal) return NextResponse.json({ error: "Only the host can start" }, { status: 403 });
    if (room.status !== "finished" || room.mode !== "story")
      return NextResponse.json({ error: "Not ready for next level" }, { status: 400 });
    const caps: Cap[] = roster.map((p, i) =>
      makeCap(String(p.id), p.name, p.color, room.teamMode ? p.team : i, i, p.color2),
    );
    const state: GameState = { caps, log: ["Next borough! Flick from START."] };
    await db
      .update(rooms)
      .set({
        status: "playing",
        state,
        turnIndex: 0,
        seq: room.seq + 1,
        lastShot: null,
        winner: null,
        level: room.level + 1,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, room.id));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "shot") {
    if (room.status !== "playing")
      return NextResponse.json({ error: "Game is not running" }, { status: 400 });
    const state = room.state as GameState;
    const order = state.caps.map((c) => c.id);
    const currentId = order[room.turnIndex % order.length];
    if (currentId !== String(me.id))
      return NextResponse.json({ error: "Not your turn" }, { status: 400 });

    const myCap = state.caps.find((c) => c.id === String(me.id));
    if (myCap?.stuck)
      return NextResponse.json(
        { error: `Stuck in the ${myCap.stuckValue} — wait to be knocked out` },
        { status: 400 },
      );

    const angle = typeof body.angle === "number" ? body.angle : 0;
    const power = typeof body.power === "number" ? body.power : 0.5;
    const result = resolveShot(state, room.teamMode, room.mode === "story", room.level, String(me.id), { angle, power });

    // pass the turn, skipping anyone pinned in the middle
    let nextIndex = room.turnIndex;
    if (!result.extraTurn) {
      const pick = (allowStuck: boolean) => {
        for (let i = 1; i <= order.length; i++) {
          const idx = (room.turnIndex + i) % order.length;
          const cap = result.state.caps.find((c) => c.id === order[idx]);
          if (cap?.alive && (allowStuck || !cap.stuck)) return idx;
        }
        return null;
      };
      nextIndex = pick(false) ?? pick(true) ?? room.turnIndex;
    }

    const newScore = room.mode === "story" ? room.storyScore + 1 : room.storyScore;

    await db
      .update(rooms)
      .set({
        state: result.state,
        turnIndex: nextIndex,
        seq: room.seq + 1,
        status: result.finished ? "finished" : "playing",
        winner: result.winner,
        storyScore: newScore,
        lastShot: {
          seq: room.seq + 1,
          shooterId: String(me.id),
          angle,
          power,
          events: result.events,
          before: state.caps.filter((c) => c.alive).map((c) => ({ id: c.id, x: c.x, z: c.z })),
        },
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, room.id));

    if (result.finished && room.mode === "story" && room.level === 4) {
      await db.insert(leaderboards).values({
        name: roster.map((r) => r.name).join(", ").slice(0, 50),
        players: roster.length,
        score: newScore,
      });
    }

    return NextResponse.json({ ok: true, events: result.events, seq: room.seq + 1 });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
