import {
  pgTable,
  serial,
  integer,
  text,
  date,
  doublePrecision,
  timestamp,
} from "drizzle-orm/pg-core";
import { athletesTable } from "./athletes";

export const VERIFIED_METRIC_SOURCES = [
  "freelap",
  "laser",
  "camp",
  "combine",
  "video",
  "other",
] as const;

export type VerifiedMetricSource = (typeof VERIFIED_METRIC_SOURCES)[number];

export const verifiedMetricsTable = pgTable("verified_metrics", {
  id: serial("id").primaryKey(),
  athleteId: integer("athlete_id")
    .notNull()
    .references(() => athletesTable.id, { onDelete: "cascade" }),
  metricKey: text("metric_key").notNull(),
  value: doublePrecision("value").notNull(),
  source: text("source").notNull().default("other"),
  verifiedAt: date("verified_at").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type VerifiedMetricRow = typeof verifiedMetricsTable.$inferSelect;
