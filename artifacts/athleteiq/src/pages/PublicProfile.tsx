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
import { METRICS, formatValue, formatHeight } from "@/lib/metrics";
import {
  UserCircle,
  ChevronLeft,
  ChevronRight,
  Share2,
  TrendingUp,
  Users,
  UserPlus,
  UserCheck,
  GitCompare,
  X,
  CheckCircle2,
  Film,
  ArrowRight,
  BadgeCheck,
  ExternalLink,
  Copy,
  GraduationCap,
  MapPin,
  Ruler,
  Zap,
  Timer,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

// ── X logo SVG ─────────────────────────────────────────────────────────────────
function XIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.747l7.73-8.835L1.254 2.25H8.08l4.259 5.63L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z" />
    </svg>
  );
}

function InstagramIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

// ── Platform detection ────────────────────────────────────────────────────────
function detectPlatform(url: string): { name: string } {
  const lower = url.toLowerCase();
  if (lower.includes("hudl.com")) return { name: "Hudl" };
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) return { name: "YouTube" };
  if (lower.includes("vimeo.com")) return { name: "Vimeo" };
  if (lower.includes("sportsrecruits.com")) return { name: "SportsRecruits" };
  if (lower.includes("ncsa")) return { name: "NCSA" };
  return { name: "Highlight Film" };
}

function extractHandle(url: string): string | null {
  try {
    const path = new URL(url).pathname.replace(/\/$/, "");
    const parts = path.split("/").filter(Boolean);
    const handle = parts[parts.length - 1];
    return handle ? `@${handle}` : null;
  } catch { return null; }
}

// ── Tier config ───────────────────────────────────────────────────────────────
const TIER_CONFIG: Record<string, { color: string; bg: string; border: string; desc: string }> = {
  Elite:         { color: "text-yellow-400",       bg: "bg-yellow-500/10",  border: "border-yellow-500/25",  desc: "Top 5% nationally. Multiple D1 offers expected."                      },
  "D1 Prospect": { color: "text-primary",          bg: "bg-primary/10",     border: "border-primary/25",     desc: "Division I prospect. Strong all-around combine profile."              },
  Varsity:       { color: "text-sky-400",          bg: "bg-sky-500/10",     border: "border-sky-500/25",     desc: "Quality varsity performer. Recruitable at D2/D3 level."               },
  Developmental: { color: "text-amber-400",        bg: "bg-amber-500/10",   border: "border-amber-500/25",   desc: "Solid foundation with room to grow."                                  },
  Beginner:      { color: "text-violet-400",       bg: "bg-violet-500/10",  border: "border-violet-500/25",  desc: "Building the athletic foundation. Early training drives rapid gains." },
  Developing:    { color: "text-muted-foreground", bg: "bg-muted/20",       border: "border-border",         desc: "Early in development. Log sessions to unlock your score."             },
};

// ── Performance categories ─────────────────────────────────────────────────────
const PERF_CATEGORIES = [
  { key: "Speed",     dot: "bg-primary",    text: "text-primary",    metricCategory: "Speed"     },
  { key: "Explosion", dot: "bg-violet-500", text: "text-violet-400", metricCategory: "Explosion" },
  { key: "Agility",   dot: "bg-sky-500",    text: "text-sky-400",    metricCategory: "Agility"   },
  { key: "Strength",  dot: "bg-orange-500", text: "text-orange-400", metricCategory: "Strength"  },
] as const;

const LOWER_IS_BETTER = new Set(["forty", "tenYdSplit", "fly10", "fly20", "shuttle", "lDrill"]);
const DISPLAY_METRICS = METRICS.filter((m) => m.weight > 0);

// ── Compare section ───────────────────────────────────────────────────────────
function CompareSection({ athleteId, myName, theirName }: { athleteId: number; myName: string; theirName: string }) {
  const { data, isLoading } = useGetFollowCompare(athleteId);

  if (isLoading) {
    return (
      <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="px-5 py-4 border-b border-border"><Skeleton className="h-5 w-32" /></div>
        <div className="p-4 space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      </div>
    );
  }
  if (!data) return null;

  const sharedMetrics = DISPLAY_METRICS.filter((m) => data.myBests[m.key] != null || data.theirBests[m.key] != null);
  const myIQ = data.myAthleteIQ;
  const theirIQ = data.theirAthleteIQ;

  return (
    <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
      <div className="px-5 py-4 border-b border-border flex items-center gap-3">
        <GitCompare size={16} className="text-primary flex-shrink-0" />
        <div>
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Head to Head</p>
          <h3 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight">You vs {theirName.split(" ")[0]}</h3>
        </div>
      </div>
      <div className="p-4 space-y-3">
        {(myIQ != null || theirIQ != null) && (
          <div className="flex gap-3">
            <div className={cn("flex-1 text-center py-3 rounded-xl border", myIQ != null && theirIQ != null && myIQ >= theirIQ ? "bg-primary/10 border-primary/30" : "bg-surface border-border")}>
              <p className="text-[8px] font-mono text-muted-foreground mb-0.5">You</p>
              <p className={cn("font-display font-bold text-2xl leading-none", myIQ != null && theirIQ != null && myIQ >= theirIQ ? "text-primary" : "text-foreground")}>{myIQ ?? "—"}</p>
              <p className="text-[8px] font-mono text-muted-foreground mt-0.5">AthleteIQ</p>
            </div>
            <div className="flex items-center text-[10px] font-mono font-bold text-muted-foreground">VS</div>
            <div className={cn("flex-1 text-center py-3 rounded-xl border", myIQ != null && theirIQ != null && theirIQ > myIQ ? "bg-sky-500/10 border-sky-500/30" : "bg-surface border-border")}>
              <p className="text-[8px] font-mono text-muted-foreground mb-0.5 truncate px-1">{theirName.split(" ")[0]}</p>
              <p className={cn("font-display font-bold text-2xl leading-none", myIQ != null && theirIQ != null && theirIQ > myIQ ? "text-sky-400" : "text-foreground")}>{theirIQ ?? "—"}</p>
              <p className="text-[8px] font-mono text-muted-foreground mt-0.5">AthleteIQ</p>
            </div>
          </div>
        )}
        {sharedMetrics.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No shared metrics to compare yet.</p>
        ) : (
          sharedMetrics.map((metric) => {
            const myVal = data.myBests[metric.key];
            const theirVal = data.theirBests[metric.key];
            const lowerBetter = LOWER_IS_BETTER.has(metric.key);
            let myWins: boolean | null = null;
            if (myVal != null && theirVal != null) myWins = lowerBetter ? myVal < theirVal : myVal > theirVal;
            return (
              <div key={metric.key} className="rounded-xl border border-border/60 overflow-hidden">
                <div className="px-3 py-1.5 bg-surface/40 border-b border-border/40">
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">{metric.label}</p>
                </div>
                <div className="flex">
                  <div className={cn("flex-1 text-center py-2.5", myWins === true ? "bg-primary/10" : "")}>
                    <p className="text-[8px] font-mono text-muted-foreground">You</p>
                    <p className={cn("font-display font-bold text-lg leading-none mt-0.5", myWins === true ? "text-primary" : "text-foreground")}>{myVal != null ? formatValue(metric.key, myVal) : "—"}</p>
                    {myWins === true && <p className="text-[8px] font-mono text-primary mt-0.5">↑ better</p>}
                  </div>
                  <div className="w-px bg-border/40" />
                  <div className={cn("flex-1 text-center py-2.5", myWins === false ? "bg-sky-500/10" : "")}>
                    <p className="text-[8px] font-mono text-muted-foreground truncate px-1">{theirName.split(" ")[0]}</p>
                    <p className={cn("font-display font-bold text-lg leading-none mt-0.5", myWins === false ? "text-sky-400" : "text-foreground")}>{theirVal != null ? formatValue(metric.key, theirVal) : "—"}</p>
                    {myWins === false && <p className="text-[8px] font-mono text-sky-400 mt-0.5">↑ better</p>}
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

// ── Mini athlete row ──────────────────────────────────────────────────────────
function MiniAthleteRow({ entry, onNavigate }: { entry: AthleteMiniCard; onNavigate: (username: string) => void }) {
  const [imgErr, setImgErr] = useState(false);
  const tier = entry.verificationTier as VerificationTier;
  const showBadge = tier && tier !== "self_reported" && tier !== "photo_verified";
  return (
    <button onClick={() => entry.username && onNavigate(entry.username)} className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-surface/60 active:bg-surface transition-colors text-left">
      <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border">
        {entry.profilePhotoUrl && !imgErr ? (
          <img src={entry.profilePhotoUrl} alt={entry.name} className="w-full h-full object-cover" onError={() => setImgErr(true)} />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-surface font-display font-bold text-base text-foreground">{entry.name.charAt(0).toUpperCase()}</div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="font-semibold text-sm text-foreground truncate">{entry.name}</p>
          {showBadge && <VerifiedBadge tier={tier} size="sm" showLabel={false} />}
        </div>
        {entry.username && <p className="text-[10px] font-mono text-muted-foreground truncate">@{entry.username}</p>}
        {entry.school && <p className="text-[10px] text-muted-foreground/70 truncate">{entry.school}</p>}
      </div>
      {entry.username && <ArrowRight size={13} className="text-muted-foreground/40 flex-shrink-0" />}
    </button>
  );
}

// ── Follow drawer ─────────────────────────────────────────────────────────────
type DrawerType = "followers" | "following" | null;

function FollowDrawer({ open, type, username, onClose }: { open: boolean; type: DrawerType; username: string; onClose: () => void }) {
  const { data: followers = [], isLoading: loadingFollowers } = useGetAthleteFollowers(username, { query: { queryKey: getGetAthleteFollowersQueryKey(username), enabled: open && type === "followers" } });
  const { data: following = [], isLoading: loadingFollowing } = useGetAthleteFollowing(username, { query: { queryKey: getGetAthleteFollowingQueryKey(username), enabled: open && type === "following" } });
  const [, navigate] = useLocation();
  const list = type === "followers" ? followers : following;
  const isLoading = type === "followers" ? loadingFollowers : loadingFollowing;
  const title = type === "followers" ? "Followers" : "Following";
  const emptyMsg = type === "followers" ? "No followers yet." : "Not following anyone yet.";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-card border border-border rounded-2xl p-0 max-w-sm w-full max-h-[80vh] flex flex-col">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border/50 flex-shrink-0">
          <DialogTitle className="font-display font-bold text-lg text-foreground">{title}</DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-surface animate-pulse flex-shrink-0" />
                  <div className="flex-1 space-y-1.5"><div className="h-3 bg-surface rounded animate-pulse w-2/3" /><div className="h-2.5 bg-surface rounded animate-pulse w-1/2" /></div>
                </div>
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="p-8 text-center"><Users size={28} className="text-muted-foreground/40 mx-auto mb-2" /><p className="text-sm text-muted-foreground">{emptyMsg}</p></div>
          ) : (
            <div className="divide-y divide-border/40">
              {list.map((entry) => <MiniAthleteRow key={entry.athleteId} entry={entry} onNavigate={(u) => { onClose(); navigate(`/athlete/${u}`); }} />)}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Expandable perf category ──────────────────────────────────────────────────
function PerfCategory({
  cat,
  bests,
  isVerified,
  onMetricClick,
}: {
  cat: (typeof PERF_CATEGORIES)[number];
  bests: Record<string, number>;
  isVerified: boolean;
  onMetricClick: (key: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const metrics = METRICS.filter((m) => m.category === cat.metricCategory && bests[m.key] != null);
  if (metrics.length === 0) return null;

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-5 py-3 hover:bg-surface/20 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className={cn("w-2 h-2 rounded-full flex-shrink-0", cat.dot)} />
          <span className={cn("text-[11px] font-mono font-bold uppercase tracking-widest", cat.text)}>{cat.key}</span>
          <span className="text-[9px] font-mono text-muted-foreground/40">{metrics.length}</span>
        </div>
        <ChevronRight size={14} className={cn("text-muted-foreground/30 transition-transform duration-200", expanded && "rotate-90")} />
      </button>

      {expanded && (
        <div className="divide-y divide-border/40">
          {metrics.map((metric) => (
            <button
              key={metric.key}
              type="button"
              onClick={() => onMetricClick(metric.key)}
              className="w-full text-left px-5 py-3.5 pl-10 hover:bg-surface/30 active:bg-surface/50 transition-colors group"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-foreground leading-tight truncate flex-1">{metric.label}</p>
                <div className="flex-shrink-0 text-right space-y-0.5">
                  <p className="font-display font-bold text-xl text-foreground tabular-nums leading-none">{formatValue(metric.key, bests[metric.key]!)}</p>
                  {isVerified ? (
                    <span className="inline-flex items-center gap-0.5 text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-primary/12 text-primary border border-primary/25 whitespace-nowrap">
                      <BadgeCheck size={7} /> Verified
                    </span>
                  ) : (
                    <span className="text-[8px] font-mono text-muted-foreground/40 whitespace-nowrap">Self Reported</span>
                  )}
                </div>
                <ChevronRight size={12} className="text-muted-foreground/20 flex-shrink-0 group-hover:text-muted-foreground/40 transition-colors" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Metric detail modal ───────────────────────────────────────────────────────
function MetricDetailModal({
  metricKey,
  bests,
  isVerified,
  onClose,
}: {
  metricKey: string | null;
  bests: Record<string, number>;
  isVerified: boolean;
  onClose: () => void;
}) {
  const metric = metricKey ? METRICS.find((m) => m.key === metricKey) : null;
  const value = metricKey ? bests[metricKey] : undefined;
  const open = !!metric && value != null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-card border border-border rounded-2xl p-0 max-w-sm w-full">
        {metric && value != null && (
          <>
            <DialogHeader className="px-5 pt-5 pb-3 border-b border-border/50">
              <div className="flex items-center gap-2 mb-1">
                <span className={cn("w-2 h-2 rounded-full flex-shrink-0", (({
                  Speed: "bg-primary", Explosion: "bg-violet-500", Agility: "bg-sky-500", Strength: "bg-orange-500",
                } as Record<string, string>)[metric.category]) ?? "bg-muted")} />
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">{metric.category}</p>
              </div>
              <DialogTitle className="font-display font-bold text-xl text-foreground">{metric.label}</DialogTitle>
            </DialogHeader>
            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-surface/60 border border-border/60 p-4 text-center">
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-1">All-Time Best</p>
                <p className="font-display font-bold text-5xl text-primary tabular-nums leading-none">{formatValue(metric.key, value)}</p>
                {metric.unit && <p className="text-xs font-mono text-muted-foreground/60 mt-1">{metric.unit}</p>}
              </div>

              <div className={cn(
                "rounded-xl p-3 flex items-center gap-3 border",
                isVerified ? "bg-primary/8 border-primary/25" : "bg-surface border-border/50",
              )}>
                {isVerified ? (
                  <BadgeCheck size={18} className="text-primary flex-shrink-0" />
                ) : (
                  <div className="w-4.5 h-4.5 rounded-full border-2 border-muted-foreground/30 flex-shrink-0" />
                )}
                <div className="min-w-0">
                  <p className={cn("text-sm font-semibold", isVerified ? "text-primary" : "text-muted-foreground")}>
                    {isVerified ? "Verified Performance" : "Self Reported"}
                  </p>
                  <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                    {isVerified ? "This metric has been verified by AthleteIQ reviewers." : "Performance logged by the athlete."}
                  </p>
                </div>
              </div>

              {metric.lowerIsBetter != null && (
                <p className="text-[10px] font-mono text-muted-foreground/60 text-center">
                  {metric.lowerIsBetter ? "Lower is better for this metric" : "Higher is better for this metric"}
                </p>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Hero metric tile ──────────────────────────────────────────────────────────
function HeroMetricTile({ label, value, isVerified, onClick }: { label: string; value: string | null; isVerified: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!value}
      className="flex flex-col items-center gap-0.5 py-3 px-1 rounded-xl bg-surface/60 border border-border/60 hover:border-primary/35 active:scale-[0.96] transition-all duration-150 min-w-0 disabled:cursor-default"
    >
      <p className={cn("font-display font-bold text-xl leading-none tabular-nums", value ? "text-foreground" : "text-muted-foreground/25")}>
        {value ?? "—"}
      </p>
      <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground/50 text-center leading-tight mt-1 px-1">{label}</p>
      {value && isVerified && (
        <span className="flex items-center gap-0.5 text-[7px] font-mono text-primary font-bold mt-0.5">
          <BadgeCheck size={7} /> Verified
        </span>
      )}
    </button>
  );
}

// ── Recruiting Snapshot card ──────────────────────────────────────────────────
function RecruitingSnapshot({
  profile,
  bests,
}: {
  profile: {
    name: string;
    position?: string | null;
    gradClass?: string | null;
    state?: string | null;
    age?: number | null;
    sessionCount?: number;
    verificationTier?: string | null;
  };
  bests: Record<string, number>;
}) {
  const fortyBest = bests["forty"] != null ? formatValue("forty", bests["forty"]!) : null;
  const vertBest = bests["vertical"] != null ? formatValue("vertical", bests["vertical"]!) : null;
  const heightVal = bests["height"];
  const weightVal = bests["weight"];
  const sizeStr = [
    heightVal ? formatHeight(heightVal) : null,
    weightVal ? `${Math.round(weightVal)} lb` : null,
  ].filter(Boolean).join(" / ");

  const broadJumpBest = bests["broadJump"] != null ? formatValue("broadJump", bests["broadJump"]!) : null;

  const snapshotItems = [
    sizeStr          ? { icon: Ruler,         label: "Size",       value: sizeStr }                            : null,
    fortyBest        ? { icon: Timer,         label: "40 Yard",    value: fortyBest }                          : null,
    vertBest         ? { icon: Zap,           label: "Vertical",   value: vertBest }                           : null,
    broadJumpBest    ? { icon: TrendingUp,    label: "Broad Jump", value: broadJumpBest }                      : null,
    profile.state    ? { icon: MapPin,        label: "State",      value: profile.state }                      : null,
    profile.gradClass ? { icon: GraduationCap, label: "Class",    value: `'${profile.gradClass.slice(-2)}` }  : null,
  ].filter(Boolean) as { icon: React.ComponentType<{ size?: number; className?: string }>; label: string; value: string }[];

  if (snapshotItems.length === 0) return null;

  return (
    <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
      <div className="px-5 py-4 border-b border-border/60">
        <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">At a Glance</p>
        <h2 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight mt-0.5">Recruiting Snapshot</h2>
      </div>
      <div className="p-4 grid grid-cols-3 gap-2">
        {snapshotItems.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex flex-col items-center gap-1.5 py-3 rounded-xl bg-surface/60 border border-border/50">
            <Icon size={13} className="text-primary flex-shrink-0" />
            <p className="font-display font-bold text-base text-foreground leading-none tabular-nums">{value}</p>
            <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground/50">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function PublicProfile() {
  const { username } = useParams<{ username: string }>();
  const { data: profile, isLoading, error } = useGetPublicProfile(username ?? "");
  const { data: myAthlete } = useGetAthlete();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [drawerType, setDrawerType] = useState<DrawerType>(null);
  const [selectedMetricKey, setSelectedMetricKey] = useState<string | null>(null);

  const athleteId = profile?.athleteId ?? 0;
  const isMyProfile = !!myAthlete?.id && myAthlete.id === athleteId;

  const { data: followStatus, refetch: refetchStatus } = useGetFollowStatus(athleteId, {
    query: { queryKey: getGetFollowStatusQueryKey(athleteId), enabled: !!athleteId && !isMyProfile },
  });

  const invalidateStatus = () => {
    queryClient.invalidateQueries({ queryKey: getGetFollowStatusQueryKey(athleteId) });
    void refetchStatus();
  };

  const { mutate: sendRequest, isPending: sending } = useSendFollowRequest({ mutation: { onSuccess: invalidateStatus } });
  const { mutate: removeFollow, isPending: removing } = useRemoveFollow({ mutation: { onSuccess: () => { invalidateStatus(); setShowCompare(false); } } });
  const { mutate: acceptRequest, isPending: accepting } = useAcceptFollowRequest({ mutation: { onSuccess: invalidateStatus } });

  function handleShare() {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: `${profile?.name ?? "Athlete"} — AthleteIQ`, url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
    }
  }

  // ── Error states ─────────────────────────────────────────────────────────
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
            {is403 ? "This athlete has set their profile to private." : is404 ? `No athlete found with the username @${username}.` : "Unable to load this profile right now."}
          </p>
        </div>
        <Link href="/rankings" className="text-sm font-semibold text-primary hover:underline">← Back to Rankings</Link>
      </div>
    );
  }

  // ── Derived data ─────────────────────────────────────────────────────────
  const bests = profile?.personalBests ?? {};
  const tier = profile?.tier ?? null;
  const tierCfg = tier ? (TIER_CONFIG[tier] ?? TIER_CONFIG.Developing) : null;
  const status = followStatus?.status;
  const isVerified = profile?.verificationTier != null &&
    profile.verificationTier !== "self_reported" &&
    profile.verificationTier !== "photo_verified";

  // Size display
  const heightVal = bests["height"];
  const weightVal = bests["weight"];
  const sizeStr = [
    heightVal ? formatHeight(heightVal) : null,
    weightVal ? `${Math.round(weightVal)} lb` : null,
  ].filter(Boolean).join(" · ");

  // Primary film link (prefer hudlUrl, fallback to youtubeUrl, highlightUrl for legacy data)
  const filmUrl = profile?.hudlUrl ?? profile?.youtubeUrl ?? profile?.highlightUrl ?? null;
  const filmPlatform = filmUrl ? detectPlatform(filmUrl) : null;

  // Hero metrics
  const HERO_KEYS = ["forty", "tenYdSplit", "vertical", "broadJump"] as const;
  const heroMetrics = HERO_KEYS.map((key) => ({
    key,
    label: key === "forty" ? "40 Yard" : key === "tenYdSplit" ? "10 Yd Split" : key === "vertical" ? "Vertical" : "Broad Jump",
    value: bests[key] != null ? formatValue(key, bests[key]!) : null,
  }));
  const hasHeroMetrics = heroMetrics.some((h) => h.value != null);

  // Has any performance data
  const hasPerfData = PERF_CATEGORIES.some((cat) =>
    METRICS.some((m) => m.category === cat.metricCategory && bests[m.key] != null)
  );

  return (
    <div className="px-4 py-5 space-y-4 animate-fade-up">

      {/* ── Navigation bar ────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <Link href="/rankings" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors font-mono font-semibold">
          <ChevronLeft size={16} /> Rankings
        </Link>
        {!isLoading && profile && (
          <button
            onClick={handleShare}
            className="flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider px-3 py-1.5 rounded-lg bg-surface border border-border text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
          >
            {copied ? <Copy size={13} /> : <Share2 size={13} />}
            {copied ? "Copied!" : "Share"}
          </button>
        )}
      </div>

      {/* ── 1. HERO CARD ────────────────────────────────────────────────── */}
      <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="h-0.5 w-full bg-gradient-to-r from-primary/30 via-primary to-primary/30" />
        <div className="p-5 space-y-4">

          {/* Identity row */}
          <div className="flex items-start gap-4">
            {/* Avatar */}
            <div className="w-20 h-20 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-primary/30 bg-surface">
              {isLoading ? (
                <Skeleton className="w-full h-full rounded-full" />
              ) : profile?.profilePhotoUrl && !imgError ? (
                <img src={profile.profilePhotoUrl} alt={profile.name} loading="lazy" decoding="async" className="w-full h-full object-cover" onError={() => setImgError(true)} />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <UserCircle size={34} className="text-muted-foreground" />
                </div>
              )}
            </div>

            {/* Name + identity */}
            <div className="flex-1 min-w-0 pt-1">
              {isLoading ? (
                <div className="space-y-2"><Skeleton className="h-3 w-16" /><Skeleton className="h-6 w-40" /><Skeleton className="h-3 w-36" /></div>
              ) : profile ? (
                <>
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground leading-none mb-1">@{profile.username}</p>
                  <h1 className="font-display font-bold text-2xl text-foreground leading-tight tracking-wide">{profile.name}</h1>
                  {profile.school && <p className="text-sm text-muted-foreground/80 mt-0.5 truncate">{profile.school}</p>}

                  {/* Recruiting tags — position, class, state as badges */}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {profile.position && (
                      <span className="text-[11px] font-mono font-bold text-foreground px-2 py-0.5 bg-surface border border-border rounded-md">{profile.position}</span>
                    )}
                    {profile.gradClass && (
                      <span className="text-[11px] font-mono text-muted-foreground px-2 py-0.5 rounded-md border border-border/50">Class of {profile.gradClass}</span>
                    )}
                    {profile.state && (
                      <span className="flex items-center gap-1 text-[11px] font-mono text-muted-foreground/70 px-2 py-0.5 rounded-md border border-border/40 bg-surface/40">
                        <MapPin size={9} className="flex-shrink-0" />{profile.state}
                      </span>
                    )}
                  </div>

                  {/* Size */}
                  {sizeStr && (
                    <p className="text-[11px] font-mono text-muted-foreground/60 mt-1.5">{sizeStr}</p>
                  )}

                  {/* Verification badge */}
                  <div className="mt-2">
                    <VerifiedBadge tier={profile.verificationTier as VerificationTier} size="sm" />
                  </div>
                </>
              ) : null}
            </div>
          </div>

          {/* Bio */}
          {!isLoading && profile?.bio && (
            <p className="text-sm text-muted-foreground/80 leading-relaxed border-t border-border/30 pt-3">{profile.bio}</p>
          )}

          {/* Hero metric tiles — 4-col */}
          {isLoading ? (
            <div className="grid grid-cols-4 gap-1.5">
              {[1,2,3,4].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
            </div>
          ) : hasHeroMetrics ? (
            <div className="grid grid-cols-4 gap-1.5">
              {heroMetrics.map((hm) => (
                <HeroMetricTile
                  key={hm.key}
                  label={hm.label}
                  value={hm.value}
                  isVerified={isVerified}
                  onClick={() => hm.value && setSelectedMetricKey(hm.key)}
                />
              ))}
            </div>
          ) : null}

          {/* Social + Watch Film buttons */}
          {!isLoading && profile && (profile.instagramUrl || profile.twitterUrl || filmUrl) && (
            <div className="space-y-2">
              {/* Watch Film — full width primary CTA */}
              {filmUrl && (
                <a
                  href={filmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between w-full px-4 py-3.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/95 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Film size={16} className="flex-shrink-0" />
                    <div>
                      <p className="text-sm font-bold leading-tight">Watch Film</p>
                      <p className="text-[10px] font-mono opacity-70 leading-none mt-0.5">Primary Highlight Reel</p>
                    </div>
                  </div>
                  <span className="flex items-center gap-1.5 text-[10px] font-mono font-semibold opacity-80 flex-shrink-0">
                    {filmPlatform?.name} <ExternalLink size={11} />
                  </span>
                </a>
              )}

              {/* Social links — pill buttons */}
              {(profile.instagramUrl || profile.twitterUrl) && (
                <div className="flex gap-2">
                  {profile.instagramUrl && (
                    <a
                      href={profile.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-xl bg-surface border border-border text-foreground hover:border-primary/35 hover:bg-primary/5 transition-all"
                    >
                      <div className="flex items-center gap-1.5">
                        <InstagramIcon size={13} className="text-muted-foreground" />
                        <span className="text-sm font-semibold">Instagram</span>
                      </div>
                      {extractHandle(profile.instagramUrl) && (
                        <p className="text-[9px] font-mono text-muted-foreground/55">{extractHandle(profile.instagramUrl)}</p>
                      )}
                    </a>
                  )}
                  {profile.twitterUrl && (
                    <a
                      href={profile.twitterUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-xl bg-surface border border-border text-foreground hover:border-primary/35 hover:bg-primary/5 transition-all"
                    >
                      <div className="flex items-center gap-1.5">
                        <XIcon size={13} className="text-muted-foreground" />
                        <span className="text-sm font-semibold">X</span>
                      </div>
                      {extractHandle(profile.twitterUrl) && (
                        <p className="text-[9px] font-mono text-muted-foreground/55">{extractHandle(profile.twitterUrl)}</p>
                      )}
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Follow action */}
          {!isLoading && profile && !isMyProfile && followStatus && (
            <div className="pt-1 border-t border-border/30">
              {status === "none" && (
                <button onClick={() => sendRequest({ athleteId })} disabled={sending} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-surface border border-border text-sm font-semibold text-foreground hover:border-primary/35 hover:bg-primary/5 transition-all disabled:opacity-60">
                  <UserPlus size={15} />{sending ? "Following…" : "Follow"}
                </button>
              )}
              {status === "pending_sent" && (
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-surface border border-border text-sm font-semibold text-muted-foreground"><UserCheck size={15} />Request Sent</div>
                  <button onClick={() => removeFollow({ athleteId })} disabled={removing} className="p-2.5 rounded-xl bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors disabled:opacity-60"><X size={15} /></button>
                </div>
              )}
              {status === "pending_received" && (
                <div className="flex items-center gap-2">
                  <button onClick={() => acceptRequest({ athleteId })} disabled={accepting} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60">
                    <CheckCircle2 size={15} />{accepting ? "Accepting…" : "Accept Request"}
                  </button>
                  <button onClick={() => removeFollow({ athleteId })} disabled={removing} className="p-2.5 rounded-xl bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 transition-colors disabled:opacity-60"><X size={15} /></button>
                </div>
              )}
              {status === "friends" && (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-primary flex-shrink-0"><UserCheck size={14} className="text-primary" />Following</div>
                  <button
                    onClick={() => setShowCompare((v) => !v)}
                    className={cn("flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-semibold transition-colors", showCompare ? "bg-primary/10 border border-primary/30 text-primary" : "bg-surface border border-border text-muted-foreground hover:text-foreground hover:border-primary/30")}
                  >
                    <GitCompare size={13} />{showCompare ? "Hide Compare" : "Compare Stats"}
                  </button>
                  <button onClick={() => removeFollow({ athleteId })} disabled={removing} className="p-2 rounded-xl bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors disabled:opacity-60"><X size={13} /></button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── 2. CONNECTIONS — above AthleteIQ ────────────────────────────── */}
      {!isLoading && profile && (
        <div className="flex gap-2">
          <button
            onClick={() => setDrawerType("followers")}
            className="flex-1 flex flex-col items-center py-3 rounded-xl bg-surface border border-border hover:border-primary/25 transition-all"
          >
            <span className="font-display font-bold text-xl text-foreground leading-none">{profile.followerCount ?? 0}</span>
            <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mt-0.5 flex items-center gap-1"><Users size={9} /> Followers</span>
          </button>
          <button
            onClick={() => setDrawerType("following")}
            className="flex-1 flex flex-col items-center py-3 rounded-xl bg-surface border border-border hover:border-primary/25 transition-all"
          >
            <span className="font-display font-bold text-xl text-foreground leading-none">{profile.followingCount ?? 0}</span>
            <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mt-0.5 flex items-center gap-1"><UserCheck size={9} /> Following</span>
          </button>
          {isMyProfile && (
            <button
              onClick={() => navigate("/profile")}
              className="flex-1 flex flex-col items-center justify-center py-3 rounded-xl bg-primary/8 border border-primary/20 hover:border-primary/40 transition-all"
            >
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-primary">Edit Profile</span>
            </button>
          )}
        </div>
      )}
      {isLoading && <Skeleton className="h-14 rounded-xl" />}

      {/* ── 3. ATHLETEIQ SCORE ──────────────────────────────────────────── */}
      {!isLoading && profile?.athleteIQ != null && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">AthleteIQ Score</p>
                <div className="flex items-end gap-2 mt-0.5">
                  <span className="font-display font-bold text-5xl text-primary leading-none tabular-nums">{profile.athleteIQ}</span>
                  <span className="text-sm font-mono text-muted-foreground/40 mb-1.5">/ 100</span>
                </div>
                {tierCfg && (
                  <p className="text-xs text-muted-foreground/60 mt-1.5 leading-relaxed max-w-[220px]">{tierCfg.desc}</p>
                )}
              </div>
              {tier && tierCfg && (
                <span className={cn("flex-shrink-0 text-[10px] font-mono font-bold px-3 py-1.5 rounded-full border uppercase tracking-wider mt-1", tierCfg.bg, tierCfg.border, tierCfg.color)}>
                  {tier}
                </span>
              )}
            </div>

            {(profile.sessionCount ?? 0) > 0 && (
              <div className="mt-4 pt-3 border-t border-border/40 flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <TrendingUp size={11} className="text-primary" />
                  <span className="font-display font-bold text-lg text-foreground leading-none">{profile.sessionCount}</span>
                  <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Sessions logged</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {isLoading && <Skeleton className="h-28 rounded-2xl" />}

      {/* ── 4. RECRUITING SNAPSHOT ──────────────────────────────────────── */}
      {!isLoading && profile && (
        <RecruitingSnapshot profile={profile} bests={bests} />
      )}

      {/* ── 5. PERFORMANCE METRICS ──────────────────────────────────────── */}
      {isLoading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : hasPerfData ? (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">All-Time Bests</p>
            <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Performance Metrics</h2>
          </div>
          <div className="divide-y divide-border/50">
            {PERF_CATEGORIES.map((cat) => (
              <PerfCategory
                key={cat.key}
                cat={cat}
                bests={bests}
                isVerified={isVerified}
                onMetricClick={setSelectedMetricKey}
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* ── 6. COMPARE ──────────────────────────────────────────────────── */}
      {status === "friends" && showCompare && profile && (
        <CompareSection athleteId={athleteId} myName={myAthlete?.name ?? "You"} theirName={profile.name} />
      )}

      {/* ── 7. SHARE STRIP ──────────────────────────────────────────────── */}
      {!isLoading && profile && (
        <button
          onClick={handleShare}
          className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-surface border border-border hover:border-primary/30 hover:bg-primary/5 transition-all"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground"><Share2 size={14} className="text-muted-foreground" /> Share this Profile</span>
          <ArrowRight size={14} className="text-muted-foreground/40" />
        </button>
      )}

      {/* ── Drawers & Modals ─────────────────────────────────────────────── */}
      {profile && (
        <FollowDrawer
          open={drawerType !== null}
          type={drawerType}
          username={profile.username ?? username ?? ""}
          onClose={() => setDrawerType(null)}
        />
      )}

      <MetricDetailModal
        metricKey={selectedMetricKey}
        bests={bests}
        isVerified={isVerified}
        onClose={() => setSelectedMetricKey(null)}
      />
    </div>
  );
}
