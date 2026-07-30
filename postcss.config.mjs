import { boolean, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const rooms = pgTable("rooms", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  status: text("status").notNull().default("lobby"), // lobby | playing | finished
  teamMode: boolean("team_mode").notNull().default(false),
  mode: text("mode").notNull().default("pvp"), // pvp | story
  level: integer("level").notNull().default(0),
  storyScore: integer("story_score").notNull().default(0),
  hostToken: text("host_token").notNull(),
  turnIndex: integer("turn_index").notNull().default(0),
  seq: integer("seq").notNull().default(0),
  // full game state (caps, targets, killers, log)
  state: jsonb("state").notNull().default({}),
  lastShot: jsonb("last_shot"),
  winner: text("winner"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const leaderboards = pgTable("leaderboards", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  players: integer("players").notNull(),
  score: integer("score").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const players = pgTable(
  "players",
  {
    id: serial("id").primaryKey(),
    roomId: integer("room_id").notNull(),
    token: text("token").notNull(),
    name: text("name").notNull(),
    team: integer("team").notNull().default(0),
    slot: integer("slot").notNull(),
    color: text("color").notNull(),
    color2: text("color2").notNull().default("#111827"),
    isHost: boolean("is_host").notNull().default(false),
    lastSeen: timestamp("last_seen").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    tokenIdx: uniqueIndex("players_token_idx").on(t.token),
  }),
);

export type Room = typeof rooms.$inferSelect;
export type Player = typeof players.$inferSelect;
