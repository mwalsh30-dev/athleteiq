import { supabaseAdmin } from "./supabaseAdmin";

export interface AthleteProfileSync {
  userId: string;
  name: string | null;
  school: string | null;
  position: string | null;
  gradClass: string | null;
  state: string | null;
  avatarUrl: string | null;
  verificationStatus: string;
  athleteIqScore?: number | null;
  username?: string | null;
}

/**
 * Upsert an athlete's profile row into Supabase's `athlete_profiles` table.
 * Fires-and-returns — never throws; all errors are logged so callers are
 * never blocked by a Supabase sync failure.
 *
 * REQUIRED: Run this migration in the Supabase SQL editor before persistence
 * will work. The table currently has an FK constraint and is missing columns.
 *
 *   -- Step 1: drop FK constraint blocking inserts from service role
 *   ALTER TABLE public.athlete_profiles
 *     DROP CONSTRAINT IF EXISTS athlete_profiles_user_id_fkey;
 *
 *   -- Step 2: add unique constraint so ON CONFLICT upserts work
 *   ALTER TABLE public.athlete_profiles
 *     ADD CONSTRAINT athlete_profiles_user_id_key UNIQUE (user_id);
 *
 *   -- Step 3: add missing columns
 *   ALTER TABLE public.athlete_profiles
 *     ADD COLUMN IF NOT EXISTS state               text,
 *     ADD COLUMN IF NOT EXISTS avatar_url          text,
 *     ADD COLUMN IF NOT EXISTS username            text,
 *     ADD COLUMN IF NOT EXISTS verification_status text not null default 'self_reported',
 *     ADD COLUMN IF NOT EXISTS athleteiq_score     numeric,
 *     ADD COLUMN IF NOT EXISTS updated_at          timestamptz not null default now();
 */
export async function syncAthleteProfileToSupabase(
  profile: AthleteProfileSync,
): Promise<void> {
  const tag = "[syncAthleteProfile]";

  // ── 1. Probe whether extended columns exist ───────────────────────────────
  const { error: probeErr } = await supabaseAdmin
    .from("athlete_profiles")
    .select("state, avatar_url, username, verification_status, athleteiq_score, updated_at")
    .limit(0);
  const extendedAvailable = !probeErr;

  // ── 2. Build payload ──────────────────────────────────────────────────────
  const payload: Record<string, unknown> = {
    user_id: profile.userId,
    name: profile.name,
    school: profile.school,
    position: profile.position,
    grad_class: profile.gradClass,
  };

  if (extendedAvailable) {
    payload["state"] = profile.state;
    payload["avatar_url"] = profile.avatarUrl;
    payload["username"] = profile.username ?? null;
    payload["verification_status"] = profile.verificationStatus;
    if (profile.athleteIqScore !== undefined) {
      payload["athleteiq_score"] = profile.athleteIqScore;
    }
    payload["updated_at"] = new Date().toISOString();
  }

  console.log(`${tag} Syncing user_id=${profile.userId} name="${profile.name}" extended_columns=${extendedAvailable}`);

  // ── 3. Upsert (requires UNIQUE constraint on user_id from migration) ──────
  const { data, error } = await supabaseAdmin
    .from("athlete_profiles")
    .upsert(payload, { onConflict: "user_id" })
    .select();

  if (error) {
    // Surface actionable diagnostics for common failure modes
    if (error.code === "23503") {
      console.error(
        `${tag} BLOCKED by foreign key constraint on user_id.` +
          ` Run the migration in syncAthleteProfile.ts to drop athlete_profiles_user_id_fkey.`,
        { user_id: profile.userId, pg_detail: error.details },
      );
    } else if (error.code === "42P10") {
      console.error(
        `${tag} BLOCKED: no unique constraint on user_id.` +
          ` Run the migration in syncAthleteProfile.ts to add athlete_profiles_user_id_key.`,
      );
    } else if (error.code === "PGRST204") {
      console.error(
        `${tag} BLOCKED: column missing from athlete_profiles.` +
          ` Run the migration in syncAthleteProfile.ts to add extended columns.`,
        { pg_message: error.message },
      );
    } else {
      console.error(`${tag} Upsert ERROR:`, {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
        payload_keys: Object.keys(payload),
      });
    }
  } else {
    const rows = Array.isArray(data) ? data : [];
    console.log(`${tag} SUCCESS`, {
      rows_returned: rows.length,
      user_id: profile.userId,
      name: profile.name,
      extended_columns: extendedAvailable,
    });
  }
}
