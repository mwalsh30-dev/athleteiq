-- ============================================================
-- AthleteIQ — Row Level Security Policies
-- ============================================================
-- These policies apply when using Supabase's built-in PostgreSQL
-- as the database (replacing Replit's PostgreSQL).
--
-- If you are using Replit's PostgreSQL, security is enforced at
-- the API-server layer: every request requires a valid Supabase
-- JWT, and all queries are scoped to req.userId.  The policies
-- below are the complementary database-level enforcement layer.
--
-- To apply:
--   1. Run your Drizzle migrations against your Supabase database.
--   2. Paste this file into the Supabase SQL Editor and run it.
-- ============================================================

-- ── athletes ────────────────────────────────────────────────

ALTER TABLE athletes ENABLE ROW LEVEL SECURITY;

-- Users can only read their own athlete row
CREATE POLICY "athletes: select own"
  ON athletes
  FOR SELECT
  USING (user_id = auth.uid()::text);

-- Users can only insert a row for themselves
CREATE POLICY "athletes: insert own"
  ON athletes
  FOR INSERT
  WITH CHECK (user_id = auth.uid()::text);

-- Users can only update their own row
CREATE POLICY "athletes: update own"
  ON athletes
  FOR UPDATE
  USING (user_id = auth.uid()::text)
  WITH CHECK (user_id = auth.uid()::text);

-- Users can only delete their own row
CREATE POLICY "athletes: delete own"
  ON athletes
  FOR DELETE
  USING (user_id = auth.uid()::text);

-- ── sessions ────────────────────────────────────────────────

ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

-- Users can only read sessions belonging to their athlete
CREATE POLICY "sessions: select own"
  ON sessions
  FOR SELECT
  USING (
    athlete_id IN (
      SELECT id FROM athletes WHERE user_id = auth.uid()::text
    )
  );

-- Users can only insert sessions for their own athlete
CREATE POLICY "sessions: insert own"
  ON sessions
  FOR INSERT
  WITH CHECK (
    athlete_id IN (
      SELECT id FROM athletes WHERE user_id = auth.uid()::text
    )
  );

-- Users can only update their own sessions
CREATE POLICY "sessions: update own"
  ON sessions
  FOR UPDATE
  USING (
    athlete_id IN (
      SELECT id FROM athletes WHERE user_id = auth.uid()::text
    )
  );

-- Users can only delete their own sessions
CREATE POLICY "sessions: delete own"
  ON sessions
  FOR DELETE
  USING (
    athlete_id IN (
      SELECT id FROM athletes WHERE user_id = auth.uid()::text
    )
  );
