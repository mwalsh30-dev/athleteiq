import { useParams, Link, useLocation } from "wouter";
import {
  useGetPublicProfile,
  useGetFollowStatus,
  useGetFollowCompare,
  useSendFollowRequest,
  useRemoveFollow,
  useAcceptFollowRequest,
  useGetAthlete,
  useGetAthleteFollowers,
  useGetAthleteFollowing,
  getGetAthleteFollowersQueryKey,
  getGetAthleteFollowingQueryKey,
  getGetFollowStatusQueryKey,
  type AthleteMiniCard,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import { METRICS, formatValue } from "@/lib/metrics";
import {
  UserCircle,
  ChevronLeft,
  Share2,
  Calendar,
  TrendingUp,
  Users,
  UserPlus,
  UserCheck,
  GitCompare,
  X,
  CheckCircle2,
  Instagram,
  Twitter,
  Film,
  ArrowRight,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

// ── IQ ring ──────────────────────────────────────────────────────────────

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
        <span className="font-display font-bold text-2xl text-primary leading-none">{score ?? "—"}</span>
        <span className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mt-0.5">AthleteIQ</span>
        {tier && tierColor && (
          <span className={cn("text-[7px] font-mono font-bold uppercase tracking-wider mt-0.5", tierColor)}>
            {tier === "D1 Prospect" ? "D1 Pros." : tier}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Personal bests grid ──────────────────────────────────────────────────

const DISPLAY_METRICS = METRICS.filter((m) => m.weight > 0);

function PersonalBests({ bests }: { bests: Record<string, number> }) {
  const entries = DISPLAY_METRICS
    .map((m) => ({ metric: m, value: bests[m.key] }))
    .filter((e) => e.value != null);

  if (entries.length === 0) return null;

  const CATEGORY_STYLE: Record<string, { dot: string; label: string }> = {
    Speed:     { dot: "bg-primary",    label: "text-primary/80" },
    Explosion: { dot: "bg-sky-400",    label: "text-sky-400/80" },
    Agility:   { dot: "bg-amber-400",  label: "text-amber-400/80" },
    Strength:  { dot: "bg-purple-400", label: "text-purple-400/80" },
  };

  return (
    <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
      <div className="px-5 py-4 border-b border-border flex items-center gap-3">
        <span className="text-primary flex-shrink-0">🎯</span>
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
                  <p className={cn("text-[9px] font-mono uppercase tracking-widest", cat.label)}>{metric.category}</p>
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

// ── Compare section ──────────────────────────────────────────────────────

const LOWER_IS_BETTER = new Set(["forty", "tenYdSplit", "fly10", "fly20", "shuttle", "lDrill"]);

function CompareSection({
  athleteId,
  myName,
  theirName,
}: {
  athleteId: number;
  myName: string;
  theirName: string;
}) {
  const { data, isLoading } = useGetFollowCompare(athleteId);

  if (isLoading) {
    return (
      <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="px-5 py-4 border-b border-border">
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="p-4 space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const sharedMetrics = DISPLAY_METRICS.filter(
    (m) => data.myBests[m.key] != null || data.theirBests[m.key] != null,
  );

  const myIQ = data.myAthleteIQ;
  const theirIQ = data.theirAthleteIQ;

  return (
    <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
      <div className="px-5 py-4 border-b border-border flex items-center gap-3">
        <GitCompare size={16} className="text-primary flex-shrink-0" />
        <div>
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Head to Head</p>
          <h3 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight">
            You vs {theirName.split(" ")[0]}
          </h3>
        </div>
      </div>

      <div className="p-4 space-y-3">
        {/* AthleteIQ row */}
        {(myIQ != null || theirIQ != null) && (
          <div className="flex gap-3">
            <div className={cn(
              "flex-1 text-center py-3 rounded-xl border",
              myIQ != null && theirIQ != null
                ? myIQ >= theirIQ
                  ? "bg-primary/10 border-primary/30"
                  : "bg-surface border-border"
                : "bg-surface border-border",
            )}>
              <p className="text-[8px] font-mono text-muted-foreground mb-0.5">You</p>
              <p className={cn(
                "font-display font-bold text-2xl leading-none",
                myIQ != null && theirIQ != null && myIQ >= theirIQ ? "text-primary" : "text-foreground",
              )}>
                {myIQ ?? "—"}
              </p>
              <p className="text-[8px] font-mono text-muted-foreground mt-0.5">AthleteIQ</p>
            </div>
            <div className="flex items-center text-[10px] font-mono font-bold text-muted-foreground">VS</div>
            <div className={cn(
              "flex-1 text-center py-3 rounded-xl border",
              myIQ != null && theirIQ != null
                ? theirIQ > myIQ
                  ? "bg-sky-500/10 border-sky-500/30"
                  : "bg-surface border-border"
                : "bg-surface border-border",
            )}>
              <p className="text-[8px] font-mono text-muted-foreground mb-0.5 truncate px-1">
                {theirName.split(" ")[0]}
              </p>
              <p className={cn(
                "font-display font-bold text-2xl leading-none",
                myIQ != null && theirIQ != null && theirIQ > myIQ ? "text-sky-400" : "text-foreground",
              )}>
                {theirIQ ?? "—"}
              </p>
              <p className="text-[8px] font-mono text-muted-foreground mt-0.5">AthleteIQ</p>
            </div>
          </div>
        )}

        {/* Per-metric rows */}
        {sharedMetrics.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No shared metrics to compare yet.</p>
        ) : (
          sharedMetrics.map((metric) => {
            const myVal = data.myBests[metric.key];
            const theirVal = data.theirBests[metric.key];
            const lowerBetter = LOWER_IS_BETTER.has(metric.key);

            let myWins: boolean | null = null;
            if (myVal != null && theirVal != null) {
              myWins = lowerBetter ? myVal < theirVal : myVal > theirVal;
            }

            return (
              <div key={metric.key} className="rounded-xl border border-border/60 overflow-hidden">
                <div className="px-3 py-1.5 bg-surface/40 border-b border-border/40">
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                    {metric.label}
                  </p>
                </div>
                <div className="flex">
                  <div className={cn(
                    "flex-1 text-center py-2.5",
                    myWins === true ? "bg-primary/10" : myWins === false ? "" : "",
                  )}>
                    <p className="text-[8px] font-mono text-muted-foreground">You</p>
                    <p className={cn(
                      "font-display font-bold text-lg leading-none mt-0.5",
                      myWins === true ? "text-primary" : "text-foreground",
                    )}>
                      {myVal != null ? formatValue(metric.key, myVal) : "—"}
                    </p>
                    {myWins === true && (
                      <p className="text-[8px] font-mono text-primary mt-0.5">↑ better</p>
                    )}
                  </div>
                  <div className="w-px bg-border/40" />
                  <div className={cn(
                    "flex-1 text-center py-2.5",
                    myWins === false ? "bg-sky-500/10" : "",
                  )}>
                    <p className="text-[8px] font-mono text-muted-foreground truncate px-1">
                      {theirName.split(" ")[0]}
                    </p>
                    <p className={cn(
                      "font-display font-bold text-lg leading-none mt-0.5",
                      myWins === false ? "text-sky-400" : "text-foreground",
                    )}>
                      {theirVal != null ? formatValue(metric.key, theirVal) : "—"}
                    </p>
                    {myWins === false && (
                      <p className="text-[8px] font-mono text-sky-400 mt-0.5">↑ better</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ── Handle extractor (Instagram / X URLs → @handle) ──────────────────────

function extractHandle(url: string): string {
  try {
    const { pathname } = new URL(url);
    const seg = pathname.replace(/^\//, "").split("/")[0];
    return seg ? `@${seg}` : url;
  } catch {
    return url;
  }
}

// ── Mini athlete row (used in the followers/following drawer) ─────────────

function MiniAthleteRow({
  entry,
  onNavigate,
}: {
  entry: AthleteMiniCard;
  onNavigate: (username: string) => void;
}) {
  const [imgErr, setImgErr] = useState(false);
  const tier = entry.verificationTier as VerificationTier;
  const showBadge = tier && tier !== "self_reported" && tier !== "photo_verified";

  return (
    <button
      onClick={() => entry.username && onNavigate(entry.username)}
      className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-surface/60 active:bg-surface transition-colors text-left"
    >
      <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border">
        {entry.profilePhotoUrl && !imgErr ? (
          <img
            src={entry.profilePhotoUrl}
            alt={entry.name}
            className="w-full h-full object-cover"
            onError={() => setImgErr(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-surface font-display font-bold text-base text-foreground">
            {entry.name.charAt(0).toUpperCase()}
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="font-semibold text-sm text-foreground truncate">{entry.name}</p>
          {showBadge && <VerifiedBadge tier={tier} size="sm" showLabel={false} />}
        </div>
        {entry.username && (
          <p className="text-[10px] font-mono text-muted-foreground truncate">
            @{entry.username}
          </p>
        )}
        {entry.school && (
          <p className="text-[10px] text-muted-foreground/70 truncate">{entry.school}</p>
        )}
      </div>

      {entry.username && (
        <ArrowRight size={13} className="text-muted-foreground/40 flex-shrink-0" />
      )}
    </button>
  );
}

// ── Mini follower/following drawer ────────────────────────────────────────

type DrawerType = "followers" | "following" | null;

function FollowDrawer({
  open,
  type,
  username,
  onClose,
}: {
  open: boolean;
  type: DrawerType;
  username: string;
  onClose: () => void;
}) {
  const { data: followers = [], isLoading: loadingFollowers } = useGetAthleteFollowers(username, {
    query: { queryKey: getGetAthleteFollowersQueryKey(username), enabled: open && type === "followers" },
  });
  const { data: following = [], isLoading: loadingFollowing } = useGetAthleteFollowing(username, {
    query: { queryKey: getGetAthleteFollowingQueryKey(username), enabled: open && type === "following" },
  });
  const [, navigate] = useLocation();

  const list = type === "followers" ? followers : following;
  const isLoading = type === "followers" ? loadingFollowers : loadingFollowing;
  const title = type === "followers" ? "Followers" : "Following";
  const emptyMsg =
    type === "followers" ? "No followers yet." : "Not following anyone yet.";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-card border border-border rounded-2xl p-0 max-w-sm w-full max-h-[80vh] flex flex-col">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border/50 flex-shrink-0">
          <DialogTitle className="font-display font-bold text-lg text-foreground">
            {title}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-surface animate-pulse flex-shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 bg-surface rounded animate-pulse w-2/3" />
                    <div className="h-2.5 bg-surface rounded animate-pulse w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="p-8 text-center">
              <Users size={28} className="text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">{emptyMsg}</p>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {list.map((entry) => (
                <MiniAthleteRow
                  key={entry.athleteId}
                  entry={entry}
                  onNavigate={(u) => { onClose(); navigate(`/athlete/${u}`); }}
                />
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Main page ────────────────────────────────────────────────────────────

export default function PublicProfile() {
  const { username } = useParams<{ username: string }>();
  const { data: profile, isLoading, error } = useGetPublicProfile(username ?? "");
  const { data: myAthlete } = useGetAthlete();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [drawerType, setDrawerType] = useState<DrawerType>(null);

  const athleteId = profile?.athleteId ?? 0;
  const isMyProfile = !!myAthlete?.id && myAthlete.id === athleteId;

  const { data: followStatus, refetch: refetchStatus } = useGetFollowStatus(athleteId, {
    query: {
      queryKey: getGetFollowStatusQueryKey(athleteId),
      enabled: !!athleteId && !isMyProfile,
    },
  });

  const invalidateStatus = () => {
    queryClient.invalidateQueries({ queryKey: getGetFollowStatusQueryKey(athleteId) });
    void refetchStatus();
  };

  const { mutate: sendRequest, isPending: sending } = useSendFollowRequest({
    mutation: { onSuccess: invalidateStatus },
  });
  const { mutate: removeFollow, isPending: removing } = useRemoveFollow({
    mutation: { onSuccess: () => { invalidateStatus(); setShowCompare(false); } },
  });
  const { mutate: acceptRequest, isPending: accepting } = useAcceptFollowRequest({
    mutation: { onSuccess: invalidateStatus },
  });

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

  const status = followStatus?.status;

  return (
    <div className="px-4 py-5 space-y-4 animate-fade-up">
      {/* Back + Share */}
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
                    <VerifiedBadge tier={profile.verificationTier as VerificationTier} size="sm" />
                  </div>

                  {/* Social & media links — clean recruiting layout */}
                  {(profile.hudlUrl || profile.youtubeUrl || profile.highlightUrl || profile.instagramUrl || profile.twitterUrl) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2.5">
                      {/* Film — Hudl takes priority, then YouTube, then generic highlight */}
                      {(profile.hudlUrl || profile.youtubeUrl || profile.highlightUrl) && (
                        <a
                          href={profile.hudlUrl ?? profile.youtubeUrl ?? profile.highlightUrl ?? "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/30 text-primary hover:bg-primary/20 active:scale-95 transition-all"
                        >
                          <Film size={10} />
                          Film
                        </a>
                      )}
                      {/* Instagram — show @handle */}
                      {profile.instagramUrl && (
                        <a
                          href={profile.instagramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground hover:text-foreground active:scale-95 transition-all truncate max-w-[110px]"
                        >
                          <Instagram size={10} className="flex-shrink-0" />
                          <span className="truncate">{extractHandle(profile.instagramUrl)}</span>
                        </a>
                      )}
                      {/* X / Twitter — show @handle */}
                      {profile.twitterUrl && (
                        <a
                          href={profile.twitterUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground hover:text-foreground active:scale-95 transition-all truncate max-w-[110px]"
                        >
                          <Twitter size={10} className="flex-shrink-0" />
                          <span className="truncate">{extractHandle(profile.twitterUrl)}</span>
                        </a>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>

            <div className="flex-shrink-0">
              {isLoading ? (
                <Skeleton className="w-[100px] h-[100px] rounded-full" />
              ) : (
                <IQRing score={profile?.athleteIQ} tier={profile?.tier} />
              )}
            </div>
          </div>

          {/* Stats row: Sessions | Followers | Following */}
          {!isLoading && profile && (
            <div className="mt-4 pt-4 border-t border-border/30 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-surface/60 border border-border/50 p-3">
                <div className="flex items-center gap-1.5 mb-1">
                  <TrendingUp size={11} className="text-primary" />
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Sessions</p>
                </div>
                <p className="font-display font-bold text-xl text-foreground leading-none">{profile.sessionCount}</p>
                <p className="text-[9px] text-muted-foreground mt-0.5">Logged</p>
              </div>

              <button
                onClick={() => setDrawerType("followers")}
                className="rounded-xl bg-surface/60 border border-border/50 p-3 text-left hover:border-primary/30 hover:bg-surface/80 active:scale-[0.97] transition-all"
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <Users size={11} className="text-muted-foreground" />
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Followers</p>
                </div>
                <p className="font-display font-bold text-xl text-foreground leading-none">
                  {profile.followerCount ?? 0}
                </p>
                <p className="text-[9px] text-muted-foreground mt-0.5">Tap to view</p>
              </button>

              <button
                onClick={() => setDrawerType("following")}
                className="rounded-xl bg-surface/60 border border-border/50 p-3 text-left hover:border-primary/30 hover:bg-surface/80 active:scale-[0.97] transition-all"
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <UserCheck size={11} className="text-muted-foreground" />
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Following</p>
                </div>
                <p className="font-display font-bold text-xl text-foreground leading-none">
                  {profile.followingCount ?? 0}
                </p>
                <p className="text-[9px] text-muted-foreground mt-0.5">Tap to view</p>
              </button>
            </div>
          )}

          {/* Follow action — not shown on own profile */}
          {!isLoading && profile && !isMyProfile && followStatus && (
            <div className="mt-3 pt-3 border-t border-border/30">
              {status === "none" && (
                <button
                  onClick={() => sendRequest({ athleteId })}
                  disabled={sending}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60"
                >
                  <UserPlus size={15} />
                  {sending ? "Following…" : "Follow"}
                </button>
              )}
              {status === "pending_sent" && (
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-surface border border-border text-sm font-semibold text-muted-foreground">
                    <UserCheck size={15} />
                    Request Sent
                  </div>
                  <button
                    onClick={() => removeFollow({ athleteId })}
                    disabled={removing}
                    className="p-2.5 rounded-xl bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors disabled:opacity-60"
                  >
                    <X size={15} />
                  </button>
                </div>
              )}
              {status === "pending_received" && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => acceptRequest({ athleteId })}
                    disabled={accepting}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60"
                  >
                    <CheckCircle2 size={15} />
                    {accepting ? "Accepting…" : "Accept Request"}
                  </button>
                  <button
                    onClick={() => removeFollow({ athleteId })}
                    disabled={removing}
                    className="p-2.5 rounded-xl bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 transition-colors disabled:opacity-60"
                  >
                    <X size={15} />
                  </button>
                </div>
              )}
              {status === "friends" && (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-primary flex-shrink-0">
                    <UserCheck size={14} className="text-primary" />
                    Following
                  </div>
                  <button
                    onClick={() => setShowCompare((v) => !v)}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-semibold transition-colors",
                      showCompare
                        ? "bg-primary/10 border border-primary/30 text-primary"
                        : "bg-surface border border-border text-muted-foreground hover:text-foreground hover:border-primary/30",
                    )}
                  >
                    <GitCompare size={13} />
                    {showCompare ? "Hide Compare" : "Compare Stats"}
                  </button>
                  <button
                    onClick={() => removeFollow({ athleteId })}
                    disabled={removing}
                    className="p-2 rounded-xl bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors disabled:opacity-60"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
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

      {/* Compare section — only when friends and toggled on */}
      {status === "friends" && showCompare && profile && (
        <CompareSection
          athleteId={athleteId}
          myName={myAthlete?.name ?? "You"}
          theirName={profile.name}
        />
      )}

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

      {/* Followers / Following drawer */}
      {profile && (
        <FollowDrawer
          open={drawerType !== null}
          type={drawerType}
          username={profile.username ?? username ?? ""}
          onClose={() => setDrawerType(null)}
        />
      )}
    </div>
  );
}
