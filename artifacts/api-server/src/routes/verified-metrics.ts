import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, athletesTable, verifiedMetricsTable } from "@workspace/db";

const router = Router();

const VALID_SOURCES = ["freelap", "laser", "camp", "combine", "video", "other"] as const;
type Source = typeof VALID_SOURCES[number];

export interface CreateVerifiedMetricInput {
  athleteId: number;
  metricKey: string;
  value: number;
  source: Source;
  verifiedAt: string;
  notes?: string | null;
}

function parseCreateInput(body: unknown): { data: CreateVerifiedMetricInput } | { error: string } {
  if (!body || typeof body !== "object") return { error: "Invalid body" };
  const b = body as Record<string, unknown>;

  const athleteId = Number(b["athleteId"]);
  if (!Number.isInteger(athleteId) || athleteId <= 0) return { error: "athleteId must be a positive integer" };

  const metricKey = b["metricKey"];
  if (typeof metricKey !== "string" || metricKey.trim().length === 0) return { error: "metricKey is required" };

  const value = Number(b["value"]);
  if (!isFinite(value)) return { error: "value must be a number" };

  const source = b["source"];
  if (typeof source !== "string" || !(VALID_SOURCES as readonly string[]).includes(source)) {
    return { error: `source must be one of: ${VALID_SOURCES.join(", ")}` };
  }

  const verifiedAt = b["verifiedAt"];
  if (typeof verifiedAt !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(verifiedAt)) {
    return { error: "verifiedAt must be a date in YYYY-MM-DD format" };
  }

  const notes = b["notes"] != null ? String(b["notes"]) : null;

  return {
    data: { athleteId, metricKey: metricKey.trim(), value, source: source as Source, verifiedAt, notes },
  };
}

export { parseCreateInput };

// GET /verified-metrics — returns the current athlete's verified metrics
router.get("/verified-metrics", async (req, res) => {
  const athleteRows = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, req.userId))
    .limit(1);

  if (athleteRows.length === 0) {
    return res.json([]);
  }

  const rows = await db
    .select()
    .from(verifiedMetricsTable)
    .where(eq(verifiedMetricsTable.athleteId, athleteRows[0].id))
    .orderBy(verifiedMetricsTable.verifiedAt);

  return res.json(
    rows.map((r) => ({
      id: r.id,
      metricKey: r.metricKey,
      value: r.value,
      source: r.source,
      verifiedAt: r.verifiedAt,
      notes: r.notes ?? null,
    })),
  );
});

export default router;
