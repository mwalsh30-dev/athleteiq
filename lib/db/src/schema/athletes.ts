import { pgTable, serial, text, integer, boolean, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";
import { z } from "zod/v4";

export const athletesTable = pgTable(
  "athletes",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id"),
    name: text("name").notNull(),
    school: text("school"),
    position: text("position"),
    secondaryPosition: text("secondary_position"),
    gradClass: text("grad_class"),
    state: text("state"),
    age: integer("age"),
    verified: boolean("verified").notNull().default(false),
    profilePhotoUrl: text("profile_photo_url"),
    username: text("username").unique(),
    profileVisibility: text("profile_visibility").notNull().default("public"),
    instagramUrl: text("instagram_url"),
    twitterUrl: text("twitter_url"),
    hudlUrl: text("hudl_url"),
    youtubeUrl: text("youtube_url"),
    highlightUrl: text("highlight_url"),
    bio: text("bio"),
  },
  (table) => [
    // One row per real Supabase user. Empty strings and NULLs (unclaimed
    // placeholder rows) are excluded so unclaimed legacy rows can coexist
    // without violating the constraint.
    uniqueIndex("athletes_user_id_nonempty_unique")
      .on(table.userId)
      .where(sql`user_id IS NOT NULL AND user_id <> ''`),
  ],
);

export const insertAthleteSchema = createInsertSchema(athletesTable).omit({ id: true });
export type InsertAthlete = z.infer<typeof insertAthleteSchema>;
export type Athlete = typeof athletesTable.$inferSelect;
