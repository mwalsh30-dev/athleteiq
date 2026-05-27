import { pgTable, serial, text, date, jsonb, timestamp } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const metricsSchema = z.object({
  forty: z.number().nullable().optional(),
  tenYdSplit: z.number().nullable().optional(),
  fly10: z.number().nullable().optional(),
  fly20: z.number().nullable().optional(),
  vertical: z.number().nullable().optional(),
  broadJump: z.number().nullable().optional(),
  shuttle: z.number().nullable().optional(),
  lDrill: z.number().nullable().optional(),
  benchPress: z.number().nullable().optional(),
  powerClean: z.number().nullable().optional(),
  squat: z.number().nullable().optional(),
  deadlift: z.number().nullable().optional(),
  weight: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
});

export type Metrics = z.infer<typeof metricsSchema>;

export const sessionsTable = pgTable("sessions", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  sessionDate: date("session_date").notNull(),
  sessionType: text("session_type"),
  source: text("source"),
  surface: text("surface"),
  notes: text("notes"),
  metrics: jsonb("metrics").$type<Metrics>(),
  createdAt: timestamp("created_at").defaultNow(),
});

export type Session = typeof sessionsTable.$inferSelect;
export type InsertSession = typeof sessionsTable.$inferInsert;
