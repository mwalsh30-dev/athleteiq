/**
 * AthleteHeroCard — universal athlete identity header.
 *
 * Used on every major athlete-facing screen:
 *   - Dashboard     (iqScore + onScoreTap → opens score modal)
 *   - Report        (iqScore, read-only square)
 *   - PublicProfile (iqScore, read-only square)
 *   - Profile       (onPhotoTap → opens file picker)
 *
 * Layout:
 *   [thin lime gradient accent line]
 *   [Photo 80px] │ [Name (hero) / School / Pills / Height·Weight / Badge] │ [Score □]
 */

import { useState, useEffect } from "react";
import { UserCircle, Camera } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import { formatHeight } from "@/lib/metrics";

// ── Score square ────────────────────────────────────────────────────────

function ScoreSquare({
  score,
  onTap,
  loading,
}: {
  score: number;
  onTap?: () => void;
  loading?: boolean;
}) {
  if (loading) {
    return <Skeleton className="w-[64px] h-[68px] rounded-xl flex-shrink-0" />;
  }

  const inner = (
    <>
      <span className="font-display font-bold text-4xl text-primary leading-none">
        {score}
      </span>
      <span className="text-[8px] font-mono uppercase tracking-widest text-primary/60 mt-1">
        AthleteIQ
      </span>
    </>
  );

  if (onTap) {
    return (
      <button
        type="button"
        onClick={onTap}
        aria-label="View AthleteIQ score breakdown"
        className="flex flex-col items-center px-3.5 py-2.5 rounded-xl bg-primary/10 border border-primary/25 text-center hover:bg-primary/15 active:scale-95 transition-all duration-150 flex-shrink-0"
      >
        {inner}
      </button>
    );
  }

  return (
    <div className="flex flex-col items-center px-3.5 py-2.5 rounded-xl bg-primary/10 border border-primary/25 text-center flex-shrink-0">
      {inner}
    </div>
  );
}

// ── Avatar photo ────────────────────────────────────────────────────────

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

  useEffect(() => {
    setImgError(false);
  }, [url]);

  const showImg = !!url && !imgError && !uploading;

  const disk = (
    <div
      className={cn(
        "relative w-20 h-20 rounded-full overflow-hidden ring-2 ring-primary/30 bg-surface flex-shrink-0",
        onTap && "group",
      )}
    >
      {uploading ? (
        <div className="w-full h-full flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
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
          <UserCircle size={34} className="text-muted-foreground" />
        </div>
      )}

      {onTap && !uploading && (
        <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity flex items-center justify-center">
          <Camera size={18} className="text-white" />
        </div>
      )}
    </div>
  );

  if (onTap) {
    return (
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

// ── Pill badge ──────────────────────────────────────────────────────────

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground leading-none whitespace-nowrap">
      {children}
    </span>
  );
}

// ── Props ───────────────────────────────────────────────────────────────

export interface AthleteHeroCardProps {
  athlete?: {
    name?: string | null;
    school?: string | null;
    position?: string | null;
    gradClass?: string | null;
    state?: string | null;
    /** Total inches — use formatHeight() to display */
    height?: number | null;
    /** Pounds */
    weight?: number | null;
    profilePhotoUrl?: string | null;
    verificationTier?: string | null;
  } | null;
  isLoading?: boolean;
  /** AthleteIQ composite score (0–100). Renders the score square when present. */
  iqScore?: number | null;
  /**
   * Dashboard only — makes the score square tappable to open the
   * score breakdown modal. Omit on Report / PublicProfile.
   */
  onScoreTap?: () => void;
  /** Profile page only — tap avatar to open the file picker. */
  onPhotoTap?: () => void;
  photoUploading?: boolean;
  /** Shown below the score square (Dashboard: "tap for details") */
  scoreHint?: string;
  /**
   * Report only — renders a thin divider + content row at the bottom of the card.
   * Use for the "AthleteIQ · Recruiting Report · date" footer line.
   */
  cardFooter?: React.ReactNode;
}

// ── Main component ──────────────────────────────────────────────────────

export default function AthleteHeroCard({
  athlete,
  isLoading = false,
  iqScore,
  onScoreTap,
  onPhotoTap,
  photoUploading = false,
  scoreHint,
  cardFooter,
}: AthleteHeroCardProps) {
  const hasMeta =
    athlete?.position || athlete?.gradClass || athlete?.state;

  const heightVal = athlete?.height ?? null;
  const weightVal = athlete?.weight ?? null;
  const sizeStr = [
    heightVal ? formatHeight(heightVal) : null,
    weightVal ? `${Math.round(weightVal)} lb` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const showTapHint =
    !!onPhotoTap && !athlete?.profilePhotoUrl && !photoUploading && !isLoading;

  return (
    <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
      {/* Decorative gradients */}
      <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
      <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

      {/* Accent line */}
      <div className="relative h-0.5 bg-gradient-to-r from-primary/20 via-primary/60 to-primary/20" />

      <div className="relative p-5">
        {isLoading ? (
          /* ── Loading skeleton ── */
          <div className="flex items-start gap-4">
            <Skeleton className="w-20 h-20 rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-2 pt-1">
              <Skeleton className="h-7 w-40" />
              <Skeleton className="h-4 w-48" />
              <div className="flex gap-1.5 mt-2">
                <Skeleton className="h-5 w-10" />
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-8" />
              </div>
              <Skeleton className="h-3.5 w-24 mt-1" />
            </div>
            {iqScore != null && (
              <ScoreSquare score={0} loading />
            )}
          </div>
        ) : (
          /* ── Loaded ── */
          <div className="flex items-start gap-4">
            {/* Photo */}
            <AvatarPhoto
              url={athlete?.profilePhotoUrl}
              name={athlete?.name}
              onTap={onPhotoTap}
              uploading={photoUploading}
            />

            {/* Identity */}
            <div className="flex-1 min-w-0">
              {/* Name — hero element */}
              <h2
                className="font-display font-bold text-2xl text-foreground leading-tight tracking-wide break-words"
                data-testid="athlete-name"
              >
                {athlete?.name ?? "—"}
              </h2>

              {/* School */}
              <p className="text-sm text-muted-foreground/80 mt-0.5 leading-snug">
                {athlete?.school || "No school set"}
              </p>

              {/* Recruiting pills */}
              {hasMeta && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {athlete?.position && <Pill>{athlete.position}</Pill>}
                  {athlete?.gradClass && (
                    <Pill>Class of {athlete.gradClass}</Pill>
                  )}
                  {athlete?.state && <Pill>{athlete.state}</Pill>}
                </div>
              )}

              {/* Physical measurements */}
              {sizeStr && (
                <p className="text-[11px] font-mono text-muted-foreground/60 mt-1.5">
                  {sizeStr}
                </p>
              )}

              {/* Verification */}
              {athlete?.verificationTier && (
                <div className="mt-2">
                  <VerifiedBadge
                    tier={athlete.verificationTier as VerificationTier}
                    size="sm"
                  />
                </div>
              )}

              {/* Photo upload hint — Profile page only */}
              {showTapHint && (
                <p className="text-[10px] text-muted-foreground/40 mt-1.5 font-mono">
                  Tap photo to upload
                </p>
              )}
            </div>

            {/* AthleteIQ score square */}
            {iqScore != null && (
              <div className="flex flex-col items-center gap-1">
                <ScoreSquare score={iqScore} onTap={onScoreTap} />
                {scoreHint && (
                  <span className="text-[8px] font-mono text-muted-foreground/30 whitespace-nowrap tracking-wide">
                    {scoreHint}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Card footer slot (Report: "AthleteIQ · Recruiting Report · date") */}
        {cardFooter && !isLoading && (
          <div className="mt-4 pt-3 border-t border-border/40">
            {cardFooter}
          </div>
        )}
      </div>
    </div>
  );
}
