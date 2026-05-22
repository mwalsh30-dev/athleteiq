import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";
import { athletesTable } from "./athletes";

export const uploadsTable = pgTable("uploads", {
  id: serial("id").primaryKey(),
  athleteId: integer("athlete_id").notNull().references(() => athletesTable.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // "profile_photo" | "speed_screenshot" | "camp_result"
  storagePath: text("storage_path").notNull(),
  publicUrl: text("public_url").notNull(),
  status: text("status").notNull().default("pending"), // "pending" | "verified" | "rejected"
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Upload = typeof uploadsTable.$inferSelect;
