import { useParams, Link } from "wouter";
import { useGetPublicProfile } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import { METRICS, formatValue } from "@/lib/metrics";
import { UserCircle, ChevronLeft, Share2, Calendar, Target, TrendingUp } from "lucide-react";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";

// ── IQ ring for public profile ─────────────────────────────────────────

const TIER_COLORS: Record<string, string> = {
  Elite: "text-yellow-400",
  "D1 Prospect": "text-primary",
  Varsity: "text-sky-400",
  Developmental: "text-amber-400",
  Beginner: "text-violet-400",
};

function IQRing({ score, tier }: { score: number | null | undefined; tier?: string | null }) {
  const s = score ?? 0;
  const radius = 40;
  const stroke = 4.5;
  const circumference = 2 * Math.PI * radius;
  const progress = (s / 100) * circumference;
  const size = 100;
  const tierColor = tier ? (TIER_COLORS[tier] ?? null) : null;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <div className="absolute inset-0 rounded-full bg-primary/5 blur-md" />
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="hsl(var(--border))" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke="hsl(var(--primary))" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${progress} ${circumference}`}
          className="transition-all duration-1000 ease-out"
          style={{ filter: "drop-shadow(0 0 5px hsl(75 100% 50% / 0.6))" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="font-display font-bold text-2xl text-primary leading-none">
          {score ?? "—"}
        </span>
        <span className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
          AthleteIQ
        </span>
        {tier && tierColor && (
          <span className={cn("text-[7px] font-mono font-bold uppercase tracking-wider mt-0.5", tierColor)}>
            {tier === "D1 Prospect" ? "D1 Pros." : tier}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Personal bests grid ────────────────────────────────────────────────

const DISPLAY_METRICS = METRICS.filter((m) => m.weight > 0);

function PersonalBests({ bests }: { bests: Record<string, number> }) {
  const entries = DISPLAY_METRICS
    .map((m) => ({ metric: m, value: bests[m.key] }))
    .filter((e) => e.value != null);

  if (entries.length === 0) return null;

  const CATEGORY_STYLE: Record<string, { dot: string; label: string }> = {
    Speed:     { dot: "bg-primary",       label: "text-primary/80" },
    Explosion: { dot: "bg-sky-400",       label: "text-sky-400/80" },
    Agility:   { dot: "bg-amber-400",     label: "text-amber-400/80" },
    Strength:  { dot: "bg-purple-400",    label: "text-purple-400/80" },
  };

  return (
    <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
      <div className="px-5 py-4 border-b border-border flex items-center gap-3">
        <Target size={16} className="text-primary flex-shrink-0" />
        <div>
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">All-Time</p>
          <h3 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight">Personal Bests</h3>
        </div>
        <span className="ml-auto text-[10px] font-mono text-muted-foreground bg-surface px-2 py-1 rounded-md border border-border">
          {entries.length} metrics
        </span>
      </div>
      <div className="divide-y divide-border/60">
        {entries.map(({ metric, value }) => {
          const cat = CATEGORY_STYLE[metric.category] ?? { dot: "bg-muted", label: "text-muted-foreground" };
          return (
            <div key={metric.key} className="flex items-center justify-between px-5 py-3 hover:bg-surface/40 transition-colors">
              <div className="flex items-center gap-3 min-w-0">
                <div className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", cat.dot)} />
                <div className="min-w-0">
                  <p className={cn("text-[9px] font-mono uppercase tracking-widest", cat.label)}>
                    {metric.category}
                  </p>
                  <p className="text-sm font-semibold text-foreground truncate">{metric.label}</p>
                </div>
              </div>
              <p className="font-display font-bold text-lg text-foreground leading-none flex-shrink-0 ml-3">
                {formatValue(metric.key, value)}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────

export default function PublicProfile() {
  const { username } = useParams<{ username: string }>();
  const { data: profile, isLoading, error } = useGetPublicProfile(username ?? "");
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => { setImgError(false); }, [profile?.profilePhotoUrl]);

  function handleShare() {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: `${profile?.name ?? "Athlete"} — AthleteIQ`, url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(url).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  }

  // Derive the full public URL for the deep link
  const profileUrl = typeof window !== "undefined"
    ? `${window.location.origin}${import.meta.env.BASE_URL}athlete/${username}`
    : "";

  if (error) {
    const is404 = (error as { status?: number }).status === 404;
    const is403 = (error as { status?: number }).status === 403;
    return (
      <div className="px-4 py-10 flex flex-col items-center gap-4 text-center animate-fade-up">
        <div className="w-14 h-14 rounded-full bg-surface border border-border flex items-center justify-center">
          <UserCircle size={28} className="text-muted-foreground" />
        </div>
        <div>
          <h2 className="font-display font-bold text-xl text-foreground">
            {is403 ? "Private Profile" : is404 ? "Athlete Not Found" : "Something went wrong"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {is403
              ? "This athlete has set their profile to private."
              : is404
                ? `No athlete found with the username @${username}.`
                : "Unable to load this profile right now."}
          </p>
        </div>
        <Link href="/rankings" className="text-sm font-semibold text-primary hover:underline">
          ← Back to Rankings
        </Link>
      </div>
    );
  }

  return (
    <div className="px-4 py-5 space-y-4 animate-fade-up">
      {/* Back + Share header */}
      <div className="flex items-center justify-between">
        <Link
          href="/rankings"
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors font-mono font-semibold"
        >
          <ChevronLeft size={16} />
          Rankings
        </Link>
        {!isLoading && profile && (
          <button
            onClick={handleShare}
            className="flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider px-3 py-1.5 rounded-lg bg-surface border border-border text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
          >
            <Share2 size={13} />
            {copied ? "Copied!" : "Share"}
          </button>
        )}
      </div>

      {/* Hero card */}
      <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
        <div className="absolute top-0 right-0 w-40 h-40 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

        <div className="relative p-5">
          {/* Row 1: Photo | Info | Ring */}
          <div className="flex items-start gap-4">
            {/* Avatar */}
            <div className="w-16 h-16 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border bg-surface">
              {isLoading ? (
                <Skeleton className="w-full h-full rounded-full" />
              ) : profile?.profilePhotoUrl && !imgError ? (
                <img
                  src={profile.profilePhotoUrl}
                  alt={profile.name}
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
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              {isLoading ? (
                <div className="space-y-2 pt-1">
                  <Skeleton className="h-2.5 w-16" />
                  <Skeleton className="h-6 w-40" />
                  <Skeleton className="h-3 w-36" />
                  <Skeleton className="h-3 w-24" />
                </div>
              ) : profile ? (
                <>
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground leading-none mb-1">
                    @{profile.username}
                  </p>
                  <h1 className="font-display font-bold text-xl text-foreground leading-tight tracking-wide">
                    {profile.name}
                  </h1>
                  {profile.school && (
                    <p className="text-sm text-muted-foreground/80 mt-1 leading-snug">{profile.school}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {profile.position && (
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground">
                        {profile.position}
                      </span>
                    )}
                    {profile.gradClass && (
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground">
                        Class of {profile.gradClass}
                      </span>
                    )}
                    {profile.state && (
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground">
                        {profile.state}
                      </span>
                    )}
                  </div>
                  <div className="mt-2">
                    <VerifiedBadge
                      tier={(profile.verificationTier as VerificationTier)}
                      size="sm"
                    />
                  </div>
                </>
              ) : null}
            </div>

            {/* IQ Ring */}
            <div className="flex-shrink-0">
              {isLoading ? (
                <Skeleton className="w-[100px] h-[100px] rounded-full" />
              ) : (
                <IQRing score={profile?.athleteIQ} tier={profile?.tier} />
              )}
            </div>
          </div>

          {/* Divider + Stats */}
          {!isLoading && profile && (
            <div className="mt-4 pt-4 border-t border-border/30 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-surface/60 border border-border/50 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <TrendingUp size={12} className="text-primary" />
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Sessions</p>
                </div>
                <p className="font-display font-bold text-2xl text-foreground leading-none">
                  {profile.sessionCount}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Logged</p>
              </div>

              <div className="rounded-xl bg-surface/60 border border-border/50 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Calendar size={12} className="text-muted-foreground" />
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Latest</p>
                </div>
                <p className="font-display font-bold text-base text-foreground leading-none">
                  {profile.latestSessionDate
                    ? new Date(profile.latestSessionDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })
                    : "—"}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Session</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Personal Bests */}
      {isLoading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : profile && Object.keys(profile.personalBests ?? {}).length > 0 ? (
        <PersonalBests bests={profile.personalBests ?? {}} />
      ) : null}

      {/* Share card */}
      {!isLoading && profile && (
        <div className="rounded-2xl bg-surface border border-border/50 p-4 text-center">
          <p className="text-[10px] font-mono text-muted-foreground/60 break-all">{profileUrl}</p>
          <button
            onClick={handleShare}
            className="mt-3 w-full py-2.5 rounded-xl bg-primary/10 border border-primary/25 text-primary text-sm font-semibold hover:bg-primary/15 transition-colors flex items-center justify-center gap-2"
          >
            <Share2 size={14} />
            {copied ? "Link copied!" : "Share Profile"}
          </button>
        </div>
      )}
    </div>
  );
}
