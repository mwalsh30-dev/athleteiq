import { eq } from "drizzle-orm";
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
 * Returns the local athlete row for a Supabase user, creating a stub if one
 * doesn't exist yet. This bridges Supabase auth UUIDs ↔ local integer IDs
 * so the follow system (which uses integer athleteId) works for any user
 * discovered via Supabase search or rankings.
 */
export async function getOrImportAthleteFromSupabase(
  profile: SupabaseProfileStub,
): Promise<Athlete> {
  const existing = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, profile.user_id))
    .limit(1);

  if (existing.length > 0) return existing[0];

  const values = {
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

  try {
    const created = await db
      .insert(athletesTable)
      .values(values)
      .returning();
    return created[0];
  } catch {
    // Username collision — insert without username so the import still succeeds
    const created = await db
      .insert(athletesTable)
      .values({ ...values, username: null })
      .returning();
    return created[0];
  }
}
