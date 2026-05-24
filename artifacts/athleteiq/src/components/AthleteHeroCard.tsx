/**
 * AthleteHeroCard — single shared profile header component.
 *
 * Used by:
 *   - Dashboard  (withScoreRing, no photo upload)
 *   - Profile    (onPhotoTap + photoUploading, no score ring)
 *
 * Layout:
 *   Row 1  [Photo] [Info: label / Name / School / Pills]  [Badge?]
 *   Row 2  [         AthleteIQ ring centered          ]   (opt.)
 */

import { useState, useEffect } from "react";
import { UserCircle, Camera } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";

// ── Tier colors for the ring label ────────────────────────────────────

const RING_TIER_COLOR: Record<string, string> = {
  Elite: "text-yellow-400",
  "D1 Prospect": "text-primary",
  Varsity: "text-sky-400",
  Developmental: "text-amber-400",
  Beginner: "text-violet-400",
};

// Tiers that warrant a badge in the right column
const BADGE_TIERS = new Set<string>(["verified_athlete", "elite_verified"]);

// ── Score Ring ─────────────────────────────────────────────────────────

function ScoreRing({
  score,
  tier,
}: {
  score: number | null | undefined;
  tier?: string | null;
}) {
  const s = score ?? 0;
  const radius = 44;
  const stroke = 5;
  const circumference = 2 * Math.PI * radius;
  const progress = (s / 100) * circumference;
  const size = 110;
  const tierColor = tier ? (RING_TIER_COLOR[tier] ?? null) : null;

  return (
    <div
      className="relative flex items-center justify-center animate-scale-in"
      style={{ width: size, height: size }}
    >
      <div className="absolute inset-0 rounded-full bg-primary/5 blur-md" />
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="hsl(var(--border))"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${progress} ${circumference}`}
          className="transition-all duration-1000 ease-out"
          style={{ filter: "drop-shadow(0 0 6px hsl(75 100% 50% / 0.6))" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center gap-0">
        <span className="font-display font-bold text-3xl text-primary leading-none animate-count-up delay-300">
          {score ?? "—"}
        </span>
        <span className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
          AthleteIQ
        </span>
        {tier && tierColor && (
          <span
            className={cn(
              "text-[7px] font-mono font-bold uppercase tracking-wider mt-0.5",
              tierColor,
            )}
          >
            {tier === "D1 Prospect" ? "D1 Pros." : tier}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Avatar Photo ───────────────────────────────────────────────────────

function AvatarPhoto({
  url,
  name,
  onTap,
  uploading,
}: {
  url?: string | null;
  name?: string | null;
  onTap?: () => void;
  uploading?: boolean;
}) {
  const [imgError, setImgError] = useState(false);

  // Reset error state when the URL changes (new photo uploaded)
  useEffect(() => {
    setImgError(false);
  }, [url]);

  const showImg = !!url && !imgError && !uploading;

  const disk = (
    /*
     * The outer div carries `group` when tappable so the camera overlay
     * inside can use group-hover / group-active.
     */
    <div
      className={cn(
        "relative w-14 h-14 rounded-full overflow-hidden ring-2 ring-border bg-surface",
        onTap && "group",
      )}
    >
      {uploading ? (
        <div className="w-full h-full flex items-center justify-center">
          <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : showImg ? (
        <img
          src={url!}
          alt={name ?? "Athlete"}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <UserCircle size={26} className="text-muted-foreground" />
        </div>
      )}

      {/* Camera overlay — visible on hover / active, only when tappable */}
      {onTap && !uploading && (
        <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity flex items-center justify-center">
          <Camera size={16} className="text-white" />
        </div>
      )}
    </div>
  );

  if (onTap) {
    return (
      /*
       * Wrapping in <button onClick={onTap}> keeps the .click() call within
       * a synchronous user gesture — required for iOS Safari to open the
       * file picker when the caller passes `() => inputRef.current?.click()`.
       */
      <button
        type="button"
        onClick={onTap}
        className="flex-shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        aria-label="Change profile photo"
      >
        {disk}
      </button>
    );
  }

  return <div className="flex-shrink-0">{disk}</div>;
}

// ── Athlete Info ───────────────────────────────────────────────────────

function AthleteInfo({
  athlete,
  showTapHint,
}: {
  athlete: AthleteHeroCardProps["athlete"];
  showTapHint: boolean;
}) {
  const hasMeta = athlete?.position || athlete?.gradClass || athlete?.state;

  return (
    <>
      <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground leading-none mb-1">
        Athlete Profile
      </p>

      {/* Name */}
      <h2
        className="font-display font-bold text-xl text-foreground leading-tight tracking-wide"
        data-testid="athlete-name"
      >
        {athlete?.name ?? "—"}
      </h2>

      {/* School — wrap freely, never truncate */}
      <p className="text-sm text-muted-foreground/80 mt-1 leading-snug">
        {athlete?.school || "No school set"}
      </p>

      {/* Metadata pills */}
      {hasMeta && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {athlete?.position && (
            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground leading-none">
              {athlete.position}
            </span>
          )}
          {athlete?.gradClass && (
            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground leading-none">
              Class of {athlete.gradClass}
            </span>
          )}
          {athlete?.state && (
            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground leading-none">
              {athlete.state}
            </span>
          )}
        </div>
      )}

      {/* Tap hint — Profile page only, shown when no photo */}
      {showTapHint && (
        <p className="text-[10px] text-muted-foreground/40 mt-1.5 font-mono">
          Tap photo to upload
        </p>
      )}
    </>
  );
}

// ── Main Component ─────────────────────────────────────────────────────

export interface AthleteHeroCardProps {
  athlete?: {
    name?: string | null;
    school?: string | null;
    position?: string | null;
    gradClass?: string | null;
    state?: string | null;
    profilePhotoUrl?: string | null;
    verificationTier?: string | null;
  } | null;
  isLoading?: boolean;
  /**
   * Pass `withScoreRing` on the Dashboard to render the IQ ring row.
   * The row is hidden entirely (no skeleton) on pages that don't use it.
   */
  withScoreRing?: boolean;
  iqScore?: number | null;
  iqTier?: string | null;
  /** Profile page only — open the file picker when the avatar is tapped */
  onPhotoTap?: () => void;
  photoUploading?: boolean;
}

export default function AthleteHeroCard({
  athlete,
  isLoading = false,
  withScoreRing = false,
  iqScore,
  iqTier,
  onPhotoTap,
  photoUploading = false,
}: AthleteHeroCardProps) {
  const showBadge =
    !isLoading &&
    !!athlete?.verificationTier &&
    BADGE_TIERS.has(athlete.verificationTier);

  const showTapHint =
    !!onPhotoTap && !athlete?.profilePhotoUrl && !photoUploading && !isLoading;

  return (
    <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up">
      {/* Decorative background — pointer-events-none so they never eat taps */}
      <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
      <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

      <div className="relative p-5">
        {/* ── Row 1: Photo | Info | Badge ── */}
        <div className="flex items-start gap-3">
          {/* Photo */}
          {isLoading ? (
            <Skeleton className="w-14 h-14 rounded-full flex-shrink-0" />
          ) : (
            <AvatarPhoto
              url={athlete?.profilePhotoUrl}
              name={athlete?.name}
              onTap={onPhotoTap}
              uploading={photoUploading}
            />
          )}

          {/* Info */}
          <div className="flex-1 min-w-0">
            {isLoading ? (
              <div className="space-y-2 pt-1">
                <Skeleton className="h-2.5 w-20" />
                <Skeleton className="h-6 w-36" />
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-3 w-28" />
              </div>
            ) : (
              <AthleteInfo athlete={athlete} showTapHint={showTapHint} />
            )}
          </div>

          {/* Badge — right column, only for verified tiers */}
          {showBadge && (
            <div className="flex-shrink-0 mt-0.5">
              <VerifiedBadge
                tier={athlete!.verificationTier as VerificationTier}
                size="sm"
                showLabel={false}
              />
            </div>
          )}
        </div>

        {/* ── Row 2: AthleteIQ Ring (Dashboard only) ── */}
        {withScoreRing && (
          <div className="flex justify-center pt-4 mt-3 border-t border-border/30">
            {isLoading ? (
              <Skeleton className="w-[110px] h-[110px] rounded-full" />
            ) : (
              <ScoreRing score={iqScore} tier={iqTier} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
