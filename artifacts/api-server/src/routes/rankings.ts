import { Router } from "express";
import { eq, desc, inArray, and } from "drizzle-orm";
import { db, athletesTable, sessionsTable, followsTable } from "@workspace/db";
import { GetRankingsResponse } from "@workspace/api-zod";
import { supabaseAdmin } from "../lib/supabaseAdmin";
import { computeAthleteIQ } from "../lib/scoring";
import { getOrImportAthleteFromSupabase } from "../lib/importAthleteFromSupabase";
import type { VerificationTier } from "../lib/verification";

const router = Router();

const VALID_TIERS = new Set<string>([
  "self_reported",
  "photo_verified",
  "performance_pending",
  "verified_athlete",
  "elite_verified",
]);

function toTier(raw: string | null | undefined): VerificationTier {
  return (raw && VALID_TIERS.has(raw) ? raw : "self_reported") as VerificationTier;
}

router.get("/rankings", async (req, res) => {
  try {
    // ── 1. Resolve current user's local athlete ID (for isMe flag) ────────
    const myRows = await db
      .select({ id: athletesTable.id })
      .from(athletesTable)
      .where(eq(athletesTable.userId, req.userId))
      .limit(1);
    const myAthleteId = myRows[0]?.id ?? null;

    // ── 2. Fetch all profiles from Supabase (primary discovery source) ─────
    const { data: sbProfiles, error: sbErr } = await supabaseAdmin
      .from("athlete_profiles")
      .select(
        "user_id, name, school, position, grad_class, state, username, verification_status, athleteiq_score, avatar_url",
      )
      .limit(200);

    if (sbErr) {
      req.log.error(
        { code: sbErr.code, msg: sbErr.message },
        "rankings: Supabase fetch failed",
      );
      return res.status(500).json({ error: "Failed to load rankings" });
    }

    if (!sbProfiles || sbProfiles.length === 0) {
      req.log.info("rankings: Supabase returned 0 profiles");
      return res.json([]);
    }

    req.log.info({ count: sbProfiles.length }, "rankings: fetched from Supabase");

    // ── 3. Bridge Supabase UUIDs → local integer athlete IDs ──────────────
    //       (required so the follow system can operate on integer IDs)
    const sbUserIds = sbProfiles
      .map((p) => p.user_id)
      .filter((id): id is string => !!id);

    const existingLocals = await db
      .select({
        id: athletesTable.id,
        userId: athletesTable.userId,
        username: athletesTable.username,
      })
      .from(athletesTable)
      .where(inArray(athletesTable.userId, sbUserIds));

    const localByUserId = new Map(
      existingLocals
        .filter((a): a is typeof a & { userId: string } => !!a.userId)
        .map((a) => [a.userId, a]),
    );

    // Import Supabase-only users (not yet in local DB) as minimal stubs
    for (const p of sbProfiles) {
      if (!p.user_id || localByUserId.has(p.user_id)) continue;
      try {
        const imported = await getOrImportAthleteFromSupabase({
          user_id: p.user_id,
          name: p.name,
          school: p.school,
          position: p.position,
          grad_class: p.grad_class,
          state: p.state,
          username: (p as Record<string, unknown>)["username"] as string | null ?? null,
          avatar_url: (p as Record<string, unknown>)["avatar_url"] as string | null ?? null,
        });
        localByUserId.set(p.user_id, {
          id: imported.id,
          userId: p.user_id,
          username: imported.username,
        });
        req.log.info(
          { userId: p.user_id, name: p.name },
          "rankings: imported Supabase user into local DB",
        );
      } catch (err) {
        req.log.warn(
          { userId: p.user_id, err },
          "rankings: import failed — entry will appear without follow capability",
        );
      }
    }

    // ── 4. Batch-fetch follow statuses for current user ────────────────────
    const allLocalIds = [...localByUserId.values()].map((a) => a.id);
    const myFollows =
      myAthleteId != null && allLocalIds.length > 0
        ? await db
            .select({ addresseeId: followsTable.addresseeId, status: followsTable.status })
            .from(followsTable)
            .where(
              and(
                eq(followsTable.requesterId, myAthleteId),
                inArray(followsTable.addresseeId, allLocalIds),
              ),
            )
        : [];
    const followStatusMap = new Map(myFollows.map((f) => [f.addresseeId, f.status]));

    // ── 5. Batch-fetch ALL sessions per athlete for best-metrics IQ computation ──
    //       Mirrors the dashboard route which aggregates bests across all sessions,
    //       not just the most recent one.
    const localUserIds = sbUserIds.filter((id) => localByUserId.has(id));

    const allSessions =
      localUserIds.length > 0
        ? await db
            .select()
            .from(sessionsTable)
            .where(inArray(sessionsTable.userId, localUserIds))
        : [];

    // Group sessions by userId
    const sessionsByUser: Record<string, (typeof allSessions)> = {};
    for (const s of allSessions) {
      if (!s.userId) continue;
      (sessionsByUser[s.userId] ??= []).push(s);
    }

    // Keys where a lower value is better (take min); everything else takes max
    const LOWER_IS_BETTER_KEYS = new Set([
      "forty", "tenYdSplit", "fly10", "fly20", "shuttle", "lDrill",
    ]);
    const IQ_METRIC_KEYS = [
      "forty", "tenYdSplit", "fly10", "fly20",
      "vertical", "broadJump",
      "powerClean", "squat", "deadlift",
      "shuttle", "lDrill",
    ];

    function bestAcrossSessions(
      sessions: typeof allSessions,
    ): Record<string, number | null> {
      const best: Record<string, number | null> = {};
      for (const key of IQ_METRIC_KEYS) {
        const vals = sessions
          .map((s) => ((s.metrics as Record<string, number | null>)?.[key] ?? null))
          .filter((v): v is number => v != null);
        if (vals.length === 0) { best[key] = null; continue; }
        best[key] = LOWER_IS_BETTER_KEYS.has(key)
          ? Math.min(...vals)
          : Math.max(...vals);
      }
      return best;
    }

    // ── 6. Build ranking entries ───────────────────────────────────────────
    const entries: object[] = [];

    for (const p of sbProfiles) {
      if (!p.user_id) continue;

      const local = localByUserId.get(p.user_id);
      const userSessions = sessionsByUser[p.user_id] ?? [];

      let athleteIQ: number | null = null;
      let forty: number | null = null;
      let vertical: number | null = null;
      let shuttle: number | null = null;
      let broadJump: number | null = null;

      if (userSessions.length > 0) {
        // Compute from best metrics across all sessions — same logic as /dashboard
        const best = bestAcrossSessions(userSessions);
        athleteIQ = computeAthleteIQ(best, p.position ?? null);
        forty     = best["forty"]     ?? null;
        vertical  = best["vertical"]  ?? null;
        shuttle   = best["shuttle"]   ?? null;
        broadJump = best["broadJump"] ?? null;
      } else if (p.athleteiq_score != null) {
        // Fall back to the score synced by /dashboard when no local sessions exist
        athleteIQ = Math.round(Number(p.athleteiq_score));
      }

      const verificationTier = toTier(p.verification_status);
      const verified =
        verificationTier === "verified_athlete" ||
        verificationTier === "elite_verified";

      const username =
        ((p as Record<string, unknown>)["username"] as string | null) ??
        local?.username ??
        null;

      const localId = local?.id ?? null;
      const followSt =
        localId != null && localId !== myAthleteId
          ? (followStatusMap.get(localId) ?? "none")
          : null;

      entries.push({
        name: p.name ?? "Athlete",
        school: p.school ?? null,
        position: p.position ?? "ATH",
        gradClass: p.grad_class ?? "2029",
        state: p.state ?? null,
        verified,
        verificationTier,
        isMe: local?.id === myAthleteId,
        username,
        athleteIQ,
        forty,
        vertical,
        shuttle,
        broadJump,
        profilePhotoUrl: (p.avatar_url as string | null) ?? null,
        athleteId: localId,
        followStatus: followSt,
      });
    }

    // Sort: scored entries by IQ desc, unscored entries at bottom
    entries.sort((a, b) => {
      const aQ = (a as { athleteIQ: number | null }).athleteIQ;
      const bQ = (b as { athleteIQ: number | null }).athleteIQ;
      if (aQ == null && bQ == null) return 0;
      if (aQ == null) return 1;
      if (bQ == null) return -1;
      return bQ - aQ;
    });

    req.log.info(
      {
        total: sbProfiles.length,
        withScore: entries.filter((e) => (e as { athleteIQ: number | null }).athleteIQ != null).length,
        myAthleteId,
      },
      "rankings: complete",
    );

    const parsed = GetRankingsResponse.safeParse(entries);
    if (!parsed.success) {
      req.log.error({ issues: parsed.error.issues }, "rankings: parse failed");
      return res.status(500).json({ error: "Internal server error" });
    }
    return res.json(parsed.data);
  } catch (err) {
    req.log.error({ err }, "GET /rankings failed");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
