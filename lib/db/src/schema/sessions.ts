import { pgTable, serial, text, date, integer, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { athletesTable } from "./athletes";

export const sessionsTable = pgTable("sessions", {
  id: serial("id").primaryKey(),
  athleteId: integer("athlete_id").notNull().references(() => athletesTable.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  notes: text("notes"),
  forty: numeric("forty", { precision: 6, scale: 2 }),
  vertical: numeric("vertical", { precision: 6, scale: 1 }),
  shuttle: numeric("shuttle", { precision: 6, scale: 2 }),
  broadJump: numeric("broad_jump", { precision: 6, scale: 1 }),
  powerClean: numeric("power_clean", { precision: 6, scale: 0 }),
  squat: numeric("squat", { precision: 6, scale: 0 }),
  deadlift: numeric("deadlift", { precision: 6, scale: 0 }),
  weight: numeric("weight", { precision: 6, scale: 1 }),
  height: numeric("height", { precision: 6, scale: 1 }),
});

export const insertSessionSchema = createInsertSchema(sessionsTable).omit({ id: true });
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type Session = typeof sessionsTable.$inferSelect;
