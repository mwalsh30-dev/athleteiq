import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, athletesTable, sessionsTable, uploadsTable } from "@workspace/db";
import { GetAthleteResponse, UpdateAthleteBody, UpdateAthleteResponse } from "@workspace/api-zod";
import { computeVerificationTier } from "../lib/verification";

const router = Router();

async function getOrCreateAthlete(userId: string) {
  const existing = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, userId))
    .limit(1);
  if (existing.length > 0) return existing[0];

  // Claim any unclaimed athlete row (empty user_id) created before auth was set up
  const unclaimed = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, ""))
    .limit(1);
  if (unclaimed.length > 0) {
    const adopted = await db
      .update(athletesTable)
      .set({ userId })
      .where(eq(athletesTable.id, unclaimed[0].id))
      .returning();
    // Also adopt any sessions that were created without a user_id
    await db
      .update(sessionsTable)
      .set({ userId })
      .where(eq(sessionsTable.userId, ""));
    return adopted[0];
  }

  const created = await db
    .insert(athletesTable)
    .values({
      userId,
      name: "Athlete",
      school: null,
      position: null,
      gradClass: null,
      age: null,
      verified: false,
    })
    .returning();
  return created[0];
}

async function getAthleteUploads(athleteId: number) {
  return db
    .select({ type: uploadsTable.type, status: uploadsTable.status })
    .from(uploadsTable)
    .where(eq(uploadsTable.athleteId, athleteId));
}

router.get("/athlete", async (req, res) => {
  const athlete = await getOrCreateAthlete(req.userId);
  const uploads = await getAthleteUploads(athlete.id);
  const verificationTier = computeVerificationTier(uploads);

  const parsed = GetAthleteResponse.safeParse({
    id: athlete.id,
    name: athlete.name,
    school: athlete.school ?? null,
    position: athlete.position ?? null,
    gradClass: athlete.gradClass ?? null,
    state: athlete.state ?? null,
    age: athlete.age ?? null,
    verified: athlete.verified,
    profilePhotoUrl: athlete.profilePhotoUrl ?? null,
    verificationTier,
  });
  if (!parsed.success) {
    return res.status(500).json({ error: "Internal server error" });
  }
  return res.json(parsed.data);
});

router.put("/athlete", async (req, res) => {
  const bodyResult = UpdateAthleteBody.safeParse(req.body);
  if (!bodyResult.success) {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const athlete = await getOrCreateAthlete(req.userId);
  const updated = await db
    .update(athletesTable)
    .set({
      name: bodyResult.data.name,
      school: bodyResult.data.school ?? null,
      position: bodyResult.data.position ?? null,
      gradClass: bodyResult.data.gradClass ?? null,
      state: bodyResult.data.state ?? null,
      age: bodyResult.data.age ?? null,
    })
    .where(eq(athletesTable.id, athlete.id))
    .returning();

  const row = updated[0];
  const uploads = await getAthleteUploads(row.id);
  const verificationTier = computeVerificationTier(uploads);

  const parsed = UpdateAthleteResponse.safeParse({
    id: row.id,
    name: row.name,
    school: row.school ?? null,
    position: row.position ?? null,
    gradClass: row.gradClass ?? null,
    state: row.state ?? null,
    age: row.age ?? null,
    verified: row.verified,
    profilePhotoUrl: row.profilePhotoUrl ?? null,
    verificationTier,
  });
  if (!parsed.success) {
    return res.status(500).json({ error: "Internal server error" });
  }
  return res.json(parsed.data);
});

export default router;
