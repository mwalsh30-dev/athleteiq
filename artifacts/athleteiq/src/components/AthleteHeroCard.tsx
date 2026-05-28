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
 *   [thin lime accent line]
 *   [Photo 68px] │ [Name / School / Pills+Verification / H·W] │ [Score □]
 *
 * Verification tier is rendered as a colored pill at the end of the
 * position/class/state row — not as a separate badge below.
 */

import { useState, useEffect } from "react";
import { UserCircle, Camera } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatHeight } from "@/lib/metrics";

// ── Verification pill config ─────────────────────────────────────────────

type VerifTier =
  | "self_reported"
  | "photo_verified"
  | "performance_pending"
  | "verified_athlete"
  | "elite_verified";

const VERIF_PILL: Record<VerifTier, { label: string; cls: string }> = {
  self_reported:       { label: "Self Reported",  cls: "bg-zinc-800/60 border-zinc-700/50 text-zinc-500" },
  photo_verified:      { label: "Photo Verified", cls: "bg-sky-500/10 border-sky-500/30 text-sky-400" },
  performance_pending: { label: "Pending",        cls: "bg-amber-500/10 border-amber-500/30 text-amber-400" },
  verified_athlete:    { label: "Verified",       cls: "bg-primary/15 border-primary/35 text-primary" },
  elite_verified:      { label: "Elite Verified", cls: "bg-purple-500/10 border-purple-400/35 text-purple-400" },
};

// ── Score square ─────────────────────────────────────────────────────────
// Fixed 58×66 px — identical dimensions on every screen.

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
    return <Skeleton className="w-[58px] h-[66px] rounded-xl flex-shrink-0" />;
  }

  const baseCls =
    "flex flex-col items-center justify-center w-[58px] min-h-[66px] rounded-xl bg-primary/10 border border-primary/25 flex-shrink-0";

  const inner = (
    <>
      <span className="font-display font-bold text-[30px] text-primary leading-none">
        {score}
      </span>
      <span className="text-[7px] font-mono uppercase tracking-widest text-primary/55 mt-0.5 px-1 text-center">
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
        className={cn(baseCls, "hover:bg-primary/15 active:scale-95 transition-all duration-150")}
      >
        {inner}
      </button>
    );
  }

  return <div className={baseCls}>{inner}</div>;
}

// ── Avatar photo ─────────────────────────────────────────────────────────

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
        "relative w-[68px] h-[68px] rounded-full overflow-hidden ring-2 ring-primary/30 bg-surface flex-shrink-0",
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
          <UserCircle size={30} className="text-muted-foreground" />
        </div>
      )}

      {onTap && !uploading && (
        <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity flex items-center justify-center">
          <Camera size={16} className="text-white" />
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

// ── Pill ─────────────────────────────────────────────────────────────────

function Pill({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 bg-surface border border-border rounded-md text-muted-foreground leading-none whitespace-nowrap",
        className,
      )}
    >
      {children}
    </span>
  );
}

// ── Props ─────────────────────────────────────────────────────────────────

export interface AthleteHeroCardProps {
  athlete?: {
    name?: string | null;
    school?: string | null;
    position?: string | null;
    secondaryPosition?: string | null;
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

// ── Main component ─────────────────────────────────────────────────────────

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
  const tier = (athlete?.verificationTier ?? null) as VerifTier | null;
  const tierCfg = tier && VERIF_PILL[tier] ? VERIF_PILL[tier] : null;

  const heightVal = athlete?.height ?? null;
  const weightVal = athlete?.weight ?? null;

  // ── Row 1: positions + physical stats ──────────────────────────────
  const posStr = athlete?.position
    ? athlete.secondaryPosition
      ? `${athlete.position} | ${athlete.secondaryPosition}`
      : athlete.position
    : null;
  const row1Parts = [
    posStr,
    heightVal ? formatHeight(heightVal) : null,
    weightVal ? `${Math.round(weightVal)} lb` : null,
  ].filter(Boolean) as string[];

  // ── Row 2: class + state ────────────────────────────────────────────
  const row2Parts = [
    athlete?.gradClass ? `Class of ${athlete.gradClass}` : null,
    athlete?.state ?? null,
  ].filter(Boolean) as string[];

  const hasMeta = row1Parts.length > 0 || row2Parts.length > 0 || !!tierCfg;

  const showTapHint =
    !!onPhotoTap && !athlete?.profilePhotoUrl && !photoUploading && !isLoading;

  return (
    <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
      {/* Decorative gradients */}
      <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
      <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

      {/* Accent line */}
      <div className="relative h-0.5 bg-gradient-to-r from-primary/20 via-primary/60 to-primary/20" />

      <div className="relative p-4">
        {isLoading ? (
          /* ── Loading skeleton ── */
          <div className="flex items-center gap-3">
            <Skeleton className="w-[68px] h-[68px] rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-1.5 py-0.5">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-3.5 w-44" />
              <div className="flex gap-1 mt-1.5">
                <Skeleton className="h-[18px] w-8" />
                <Skeleton className="h-[18px] w-16" />
                <Skeleton className="h-[18px] w-6" />
              </div>
              <Skeleton className="h-3 w-20" />
            </div>
            {iqScore != null && <ScoreSquare score={0} loading />}
          </div>
        ) : (
          /* ── Loaded ── */
          <div className="flex items-center gap-3">
            {/* Photo */}
            <AvatarPhoto
              url={athlete?.profilePhotoUrl}
              name={athlete?.name}
              onTap={onPhotoTap}
              uploading={photoUploading}
            />

            {/* Identity block */}
            <div className="flex-1 min-w-0">
              {/* Name — always on one line */}
              <h2
                className="font-display font-bold text-[19px] text-foreground leading-tight tracking-wide truncate"
                data-testid="athlete-name"
              >
                {athlete?.name ?? "—"}
              </h2>

              {/* School */}
              <p className="text-[13px] text-muted-foreground/80 mt-0.5 leading-snug">
                {athlete?.school || "No school set"}
              </p>

              {/* Pills: row1 = positions + physical · row2 = class + state · verification */}
              {hasMeta && (
                <div className="flex flex-col gap-1 mt-1.5">
                  {row1Parts.length > 0 && (
                    <div className="flex">
                      <Pill>{row1Parts.join(" • ")}</Pill>
                    </div>
                  )}
                  {row2Parts.length > 0 && (
                    <div className="flex">
                      <Pill>{row2Parts.join(" • ")}</Pill>
                    </div>
                  )}
                  {tierCfg && (
                    <div className="flex">
                      <Pill className={tierCfg.cls}>{tierCfg.label}</Pill>
                    </div>
                  )}
                </div>
              )}

              {/* Photo upload hint — Profile page only */}
              {showTapHint && (
                <p className="text-[10px] text-muted-foreground/40 mt-1 font-mono">
                  Tap photo to upload
                </p>
              )}
            </div>

            {/* AthleteIQ score square — right side, top-anchored */}
            {iqScore != null && (
              <div className="flex flex-col items-center gap-1 flex-shrink-0 self-start pt-0.5">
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
          <div className="mt-3 pt-3 border-t border-border/40">
            {cardFooter}
          </div>
        )}
      </div>
    </div>
  );
}
