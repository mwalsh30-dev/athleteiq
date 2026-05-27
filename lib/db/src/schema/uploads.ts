import { pgTable, serial, integer, text, timestamp, doublePrecision } from "drizzle-orm/pg-core";
import { athletesTable } from "./athletes";

export const uploadsTable = pgTable("uploads", {
  id: serial("id").primaryKey(),
  athleteId: integer("athlete_id").notNull().references(() => athletesTable.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // "profile_photo" | "speed_screenshot" | "camp_result"
  storagePath: text("storage_path").notNull(),
  publicUrl: text("public_url").notNull(),
  status: text("status").notNull().default("pending"), // "pending" | "verified" | "rejected"
  // Claimed metric info (set by athlete at upload time)
  metricKey: text("metric_key"),
  metricValue: doublePrecision("metric_value"),
  // Review audit trail
  rejectionReason: text("rejection_reason"),
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Upload = typeof uploadsTable.$inferSelect;
