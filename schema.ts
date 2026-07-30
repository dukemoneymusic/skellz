import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { players, rooms } from "@/db/schema";
import { COLORS, COLORS2 } from "@/game/colors";

export const dynamic = "force-dynamic";

function makeCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 4; i++) out += letters[Math.floor(Math.random() * letters.length)];
  return out;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { name?: string; teamMode?: boolean; mode?: string };
  const name = (body.name || "Player").slice(0, 14);
  const teamMode = Boolean(body.teamMode);
  const mode = body.mode === "story" ? "story" : "pvp";
  const token = nanoid(16);
  const code = makeCode();

  const [room] = await db
    .insert(rooms)
    .values({
      code,
      hostToken: token,
      teamMode,
      mode,
      level: 0,
      storyScore: 0,
      state: { caps: [], log: [] },
    })
    .returning();

  await db.insert(players).values({
    roomId: room.id,
    token,
    name,
    slot: 0,
    team: 0,
    color: COLORS[0],
    color2: COLORS2[0],
    isHost: true,
  });

  return NextResponse.json({ code: room.code, token });
}
