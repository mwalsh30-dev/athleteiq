import { supabaseAdmin } from "./supabaseAdmin";

export interface AthleteProfileSync {
  userId: string;
  fullName: string | null;
  school: string | null;
  position: string | null;
  gradClass: string | null;
  state: string | null;
  avatarUrl: string | null;
  verificationStatus: string;
  athleteIqScore?: number | null;
}

/**
 * Upsert an athlete's profile row into Supabase's `athlete_profiles` table.
 * Fires-and-returns — never throws; all errors are logged so callers are
 * never blocked by a Supabase sync failure.
 *
 * Required Supabase table schema (run in Supabase SQL editor if not present):
 *
 *   create table if not exists public.athlete_profiles (
 *     user_id              text primary key,
 *     full_name            text,
 *     school               text,
 *     position             text,
 *     grad_class           text,
 *     state                text,
 *     avatar_url           text,
 *     verification_status  text not null default 'self_reported',
 *     athleteiq_score      numeric,
 *     updated_at           timestamptz not null default now()
 *   );
 *   alter table public.athlete_profiles enable row level security;
 *   create policy "service role full access" on public.athlete_profiles
 *     using (true) with check (true);
 */
export async function syncAthleteProfileToSupabase(
  profile: AthleteProfileSync,
): Promise<void> {
  const payload = {
    user_id: profile.userId,
    full_name: profile.fullName,
    school: profile.school,
    position: profile.position,
    grad_class: profile.gradClass,
    state: profile.state,
    avatar_url: profile.avatarUrl,
    verification_status: profile.verificationStatus,
    ...(profile.athleteIqScore !== undefined && {
      athleteiq_score: profile.athleteIqScore,
    }),
    updated_at: new Date().toISOString(),
  };

  console.log("[syncAthleteProfile] Upserting to Supabase athlete_profiles:", {
    user_id: payload.user_id,
    full_name: payload.full_name,
    position: payload.position,
    verification_status: payload.verification_status,
    athleteiq_score: payload.athleteiq_score ?? "(unchanged)",
  });

  const { data, error } = await supabaseAdmin
    .from("athlete_profiles")
    .upsert(payload, { onConflict: "user_id" })
    .select();

  if (error) {
    console.error("[syncAthleteProfile] Supabase upsert ERROR:", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
  } else {
    console.log("[syncAthleteProfile] Supabase upsert SUCCESS:", {
      rows: data?.length ?? 0,
      user_id: payload.user_id,
    });
  }
}
