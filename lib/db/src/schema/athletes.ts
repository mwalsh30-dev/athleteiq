import { pgTable, serial, text, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const athletesTable = pgTable("athletes", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  name: text("name").notNull(),
  school: text("school"),
  position: text("position"),
  gradClass: text("grad_class"),
  state: text("state"),
  age: integer("age"),
  verified: boolean("verified").notNull().default(false),
  profilePhotoUrl: text("profile_photo_url"),
  username: text("username").unique(),
  profileVisibility: text("profile_visibility").notNull().default("public"),
});

export const insertAthleteSchema = createInsertSchema(athletesTable).omit({ id: true });
export type InsertAthlete = z.infer<typeof insertAthleteSchema>;
export type Athlete = typeof athletesTable.$inferSelect;
