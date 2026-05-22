export type VerificationTier =
  | "self_reported"
  | "photo_verified"
  | "performance_pending"
  | "verified_athlete"
  | "elite_verified";

export function computeVerificationTier(
  uploads: Array<{ type: string; status: string }>,
): VerificationTier {
  const hasVerified = (type: string) =>
    uploads.some((u) => u.type === type && u.status === "verified");
  const hasPending = (type: string) =>
    uploads.some((u) => u.type === type && u.status === "pending");

  const hasVerifiedSpeed = hasVerified("speed_screenshot");
  const hasVerifiedCamp = hasVerified("camp_result");
  const hasVerifiedPhoto = hasVerified("profile_photo");
  const hasPendingPerformance =
    hasPending("speed_screenshot") || hasPending("camp_result");

  if (hasVerifiedSpeed && hasVerifiedCamp) return "elite_verified";
  if (hasVerifiedSpeed || hasVerifiedCamp) return "verified_athlete";
  if (hasPendingPerformance) return "performance_pending";
  if (hasVerifiedPhoto) return "photo_verified";
  return "self_reported";
}
