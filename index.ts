import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { players, rooms } from "@/db/schema";
import type { GameState } from "@/game/sim";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const token = new URL(req.url).searchParams.get("token") ?? "";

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

  const roster = await db.select().from(players).where(eq(players.roomId, room.id));
  roster.sort((a, b) => a.slot - b.slot);

  if (token) {
    await db
      .update(players)
      .set({ lastSeen: new Date() })
      .where(and(eq(players.roomId, room.id), eq(players.token, token)));
  }

  const me = roster.find((p) => p.token === token) ?? null;
  const state = room.state as GameState;

  return NextResponse.json({
    room: {
      code: room.code,
      status: room.status,
      teamMode: room.teamMode,
      mode: room.mode,
      level: room.level,
      storyScore: room.storyScore,
      turnIndex: room.turnIndex,
      seq: room.seq,
      winner: room.winner,
    },
    players: roster.map((p) => ({
      id: String(p.id),
      name: p.name,
      team: p.team,
      slot: p.slot,
      color: p.color,
      color2: p.color2,
      isHost: p.isHost,
    })),
    state,
    lastShot: room.lastShot,
    me: me
      ? { id: String(me.id), name: me.name, team: me.team, isHost: me.isHost, color: me.color, color2: me.color2 }
      : null,
  });
}
