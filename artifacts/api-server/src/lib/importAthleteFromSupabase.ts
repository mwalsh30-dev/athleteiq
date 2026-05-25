import { eq, or, isNull } from "drizzle-orm";
import { db, athletesTable } from "@workspace/db";
import type { Athlete } from "@workspace/db";

export interface SupabaseProfileStub {
  user_id: string;
  name: string | null;
  school: string | null;
  position: string | null;
  grad_class: string | null;
  state: string | null;
  username: string | null;
  avatar_url?: string | null;
}

/**
 * Returns the local athlete row for a Supabase user, creating or adopting one
 * if it doesn't exist yet.  This bridges Supabase auth UUIDs ↔ local integer
 * IDs so the follow system (which uses integer athleteId) works for any user
 * discovered via Supabase search or rankings.
 *
 * Priority order to avoid creating orphan / duplicate rows:
 *  1. Existing row already linked to this user_id → return it
 *  2. Unclaimed placeholder row (user_id = '' or NULL) → adopt it
 *  3. Nothing available → insert a new row
 */
export async function getOrImportAthleteFromSupabase(
  profile: SupabaseProfileStub,
): Promise<Athlete> {
  // ── 1. Already linked ──────────────────────────────────────────────────
  const existing = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, profile.user_id))
    .limit(1);

  if (existing.length > 0) return existing[0];

  const profileFields = {
    userId: profile.user_id,
    name: profile.name ?? "Athlete",
    school: profile.school ?? null,
    position: profile.position ?? null,
    gradClass: profile.grad_class ?? null,
    state: profile.state ?? null,
    age: null as number | null,
    verified: false,
    username: profile.username ?? null,
    profilePhotoUrl: profile.avatar_url ?? null,
  };

  // ── 2. Adopt unclaimed placeholder row ────────────────────────────────
  // Prefer adopting an existing unclaimed row (user_id = '' or NULL) rather
  // than inserting a new row.  This prevents the duplicate-identity scenario
  // where the local placeholder and the Supabase-sourced row both surface in
  // search with the same display name.
  const unclaimed = await db
    .select()
    .from(athletesTable)
    .where(or(eq(athletesTable.userId, ""), isNull(athletesTable.userId)))
    .limit(1);

  if (unclaimed.length > 0) {
    const adopted = await db
      .update(athletesTable)
      .set(profileFields)
      .where(eq(athletesTable.id, unclaimed[0].id))
      .returning();
    return adopted[0];
  }

  // ── 3. Create a new stub row ───────────────────────────────────────────
  try {
    const created = await db
      .insert(athletesTable)
      .values(profileFields)
      .returning();
    return created[0];
  } catch {
    // Username collision — insert without username so the import still succeeds
    const created = await db
      .insert(athletesTable)
      .values({ ...profileFields, username: null })
      .returning();
    return created[0];
  }
}
