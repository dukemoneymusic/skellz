import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { leaderboards } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const scores = await db
    .select()
    .from(leaderboards)
    .orderBy(asc(leaderboards.score))
    .limit(10);
  return NextResponse.json(scores);
}
