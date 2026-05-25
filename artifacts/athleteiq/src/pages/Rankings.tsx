import { useState, useCallback } from "react";
import {
  useGetRankings,
  useSendFollowRequest,
  useRemoveFollow,
} from "@workspace/api-client-react";
import { METRICS, POSITIONS, GRAD_CLASSES, formatValue } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import { useLocation } from "wouter";
import { UserCircle, UserPlus, UserCheck, Clock, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const RANK_METRICS = [
  { key: "athleteIQ", label: "AthleteIQ" },
  ...METRICS.filter((m) => m.weight > 0).map((m) => ({ key: m.key, label: m.label })),
];

const RANK_STYLES = [
  { bg: "bg-yellow-500/8 border-yellow-500/20", num: "text-yellow-400", medal: "🥇" },
  { bg: "bg-slate-400/8 border-slate-400/20", num: "text-slate-300", medal: "🥈" },
  { bg: "bg-orange-500/8 border-orange-500/20", num: "text-orange-400", medal: "🥉" },
];

// ── Per-row follow button ──────────────────────────────────────────────────

type FollowState = "none" | "pending" | "accepted";

interface FollowButtonProps {
  athleteId: number;
  initialStatus: FollowState;
}

function FollowButton({ athleteId, initialStatus }: FollowButtonProps) {
  const [status, setStatus] = useState<FollowState>(initialStatus);
  const [tapped, setTapped] = useState(false);

  const sendFollow = useSendFollowRequest({
    mutation: {
      onSuccess: (data) => {
        const st = (data as { status?: string }).status;
        setStatus(st === "accepted" ? "accepted" : "pending");
      },
      onError: () => setStatus(initialStatus),
    },
  });

  const removeFollow = useRemoveFollow({
    mutation: {
      onSuccess: () => setStatus("none"),
      onError: () => setStatus(status),
    },
  });

  function handleTap(e: React.MouseEvent) {
    e.stopPropagation();
    setTapped(true);
    setTimeout(() => setTapped(false), 300);

    if (status === "none") {
      setStatus("pending");
      sendFollow.mutate({ athleteId });
    } else {
      setStatus("none");
      removeFollow.mutate({ athleteId });
    }
  }

  if (status === "accepted") {
    return (
      <button
        onClick={handleTap}
        className={cn(
          "flex items-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider",
          "px-2.5 py-1.5 rounded-lg border transition-all duration-150 flex-shrink-0",
          "bg-primary/10 border-primary/30 text-primary hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400",
          tapped && "scale-90",
        )}
        aria-label="Following — tap to unfollow"
      >
        <UserCheck size={10} />
        <span className="hidden xs:inline">Following</span>
      </button>
    );
  }

  if (status === "pending") {
    return (
      <button
        onClick={handleTap}
        className={cn(
          "flex items-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider",
          "px-2.5 py-1.5 rounded-lg border transition-all duration-150 flex-shrink-0",
          "bg-surface border-border text-muted-foreground hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400",
          tapped && "scale-90",
        )}
        aria-label="Requested — tap to cancel"
      >
        <Clock size={10} />
        <span className="hidden xs:inline">Pending</span>
      </button>
    );
  }

  return (
    <button
      onClick={handleTap}
      className={cn(
        "flex items-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider",
        "px-2.5 py-1.5 rounded-lg border transition-all duration-150 flex-shrink-0",
        "bg-surface border-border text-muted-foreground hover:bg-primary/10 hover:border-primary/30 hover:text-primary",
        tapped && "scale-90",
      )}
      aria-label="Follow this athlete"
    >
      <UserPlus size={10} />
      <span className="hidden xs:inline">Follow</span>
    </button>
  );
}

// ── Athlete avatar ─────────────────────────────────────────────────────────

function Avatar({
  name,
  photoUrl,
  isMe,
  size = "md",
}: {
  name: string;
  photoUrl?: string | null;
  isMe: boolean;
  size?: "sm" | "md";
}) {
  const [imgError, setImgError] = useState(false);
  const dim = size === "sm" ? "w-9 h-9" : "w-11 h-11";

  if (photoUrl && !imgError) {
    return (
      <div className={cn(dim, "rounded-full overflow-hidden flex-shrink-0 ring-2", isMe ? "ring-primary/60" : "ring-border")}>
        <img
          src={photoUrl}
          alt={name}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        dim,
        "rounded-full flex items-center justify-center font-display font-bold text-base flex-shrink-0 ring-2",
        isMe
          ? "bg-primary text-primary-foreground ring-primary/60"
          : "bg-surface text-foreground ring-border",
      )}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────

export default function Rankings() {
  const { data: rankings, isLoading } = useGetRankings();
  const [, navigate] = useLocation();

  const [metricKey, setMetricKey] = useState("athleteIQ");
  const [position, setPosition] = useState("ALL");
  const [gradClass, setGradClass] = useState("ALL");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const metric = METRICS.find((m) => m.key === metricKey);

  const availableStates = [
    ...new Set((rankings ?? []).map((r) => r.state).filter(Boolean)),
  ].sort() as string[];

  const filtered = (rankings ?? [])
    .filter((r) => position === "ALL" || r.position === position)
    .filter((r) => gradClass === "ALL" || r.gradClass === gradClass)
    .filter((r) => stateFilter === "ALL" || r.state === stateFilter)
    .filter((r) => !verifiedOnly || r.verified)
    .filter((r) => {
      if (metricKey === "athleteIQ") return r.athleteIQ != null;
      return (r as unknown as Record<string, unknown>)[metricKey] != null;
    })
    .sort((a, b) => {
      if (metricKey === "athleteIQ") return (b.athleteIQ ?? 0) - (a.athleteIQ ?? 0);
      const av = (a as unknown as Record<string, number | null>)[metricKey] ?? 0;
      const bv = (b as unknown as Record<string, number | null>)[metricKey] ?? 0;
      return metric?.lowerIsBetter ? av - bv : bv - av;
    });

  const myRank = filtered.findIndex((r) => r.isMe);

  const handleRowClick = useCallback(
    (username: string | undefined | null) => {
      if (username) navigate(`/athlete/${username}`);
    },
    [navigate],
  );

  return (
    <div className="px-4 py-5 space-y-4" data-testid="rankings-page">
      {/* Header */}
      <div className="animate-fade-up">
        <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
          Leaderboard
        </p>
        <h2 className="font-display font-bold text-3xl text-foreground tracking-wide mt-0.5">
          Discover Athletes
        </h2>
        {myRank >= 0 && (
          <p className="text-xs text-muted-foreground mt-1">
            You are ranked{" "}
            <span className="text-primary font-semibold">#{myRank + 1}</span> of{" "}
            {filtered.length} athletes
          </p>
        )}
      </div>

      {/* Filters */}
      <div className="space-y-2 animate-fade-up delay-50">
        <div className="grid grid-cols-2 gap-2">
          <Select value={metricKey} onValueChange={setMetricKey}>
            <SelectTrigger
              data-testid="select-metric"
              className="bg-card border-border text-xs h-9 rounded-xl"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANK_METRICS.map((m) => (
                <SelectItem key={m.key} value={m.key}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={position} onValueChange={setPosition}>
            <SelectTrigger
              data-testid="select-position"
              className="bg-card border-border text-xs h-9 rounded-xl"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Positions</SelectItem>
              {POSITIONS.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={gradClass} onValueChange={setGradClass}>
            <SelectTrigger
              data-testid="select-grad-class"
              className="bg-card border-border text-xs h-9 rounded-xl"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Classes</SelectItem>
              {GRAD_CLASSES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={stateFilter} onValueChange={setStateFilter}>
            <SelectTrigger
              data-testid="select-state"
              className="bg-card border-border text-xs h-9 rounded-xl"
            >
              <SelectValue placeholder="All States" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All States</SelectItem>
              {availableStates.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Verified-only chip */}
        <button
          onClick={() => setVerifiedOnly((v) => !v)}
          className={cn(
            "flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider",
            "px-3 py-1.5 rounded-full border transition-all duration-150",
            verifiedOnly
              ? "bg-primary/10 border-primary/40 text-primary"
              : "bg-surface border-border text-muted-foreground hover:border-primary/30 hover:text-foreground",
          )}
        >
          <ShieldCheck size={11} />
          Verified only
        </button>
      </div>

      {/* Rankings List */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-[76px] rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground">No athletes match these filters.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((row, idx) => {
            const isMe = row.isMe;
            const rank = idx + 1;
            const rankStyle = RANK_STYLES[idx] ?? null;
            const val =
              metricKey === "athleteIQ"
                ? row.athleteIQ != null
                  ? String(row.athleteIQ)
                  : "—"
                : formatValue(
                    metricKey,
                    (row as unknown as Record<string, number | null>)[metricKey],
                  );

            const username = (row as unknown as Record<string, unknown>).username as
              | string
              | undefined;
            const isClickable = !!username && !isMe;

            const profilePhotoUrl = (row as unknown as Record<string, unknown>)
              .profilePhotoUrl as string | null | undefined;
            const school = (row as unknown as Record<string, unknown>).school as
              | string
              | null
              | undefined;
            const athleteId = (row as unknown as Record<string, unknown>).athleteId as
              | number
              | null
              | undefined;
            const followStatus = (row as unknown as Record<string, unknown>).followStatus as
              | string
              | null
              | undefined;

            const verTier = row.verificationTier as VerificationTier;
            const showBadge =
              verTier &&
              verTier !== "self_reported" &&
              verTier !== "photo_verified";

            return (
              <div
                key={`${row.name}-${idx}`}
                data-testid={`rank-row-${idx}`}
                onClick={isClickable ? () => handleRowClick(username) : undefined}
                className={cn(
                  "rounded-xl border p-3.5 flex items-center gap-3 transition-all duration-200 animate-fade-up card-glow",
                  isMe
                    ? "bg-primary/8 border-primary/30 card-glow-primary"
                    : rankStyle
                      ? rankStyle.bg
                      : "bg-card border-border",
                  isClickable &&
                    "cursor-pointer hover:border-primary/40 hover:shadow-sm active:scale-[0.985]",
                )}
                style={{ animationDelay: `${idx * 30}ms` }}
              >
                {/* Rank number / medal */}
                <div className="w-7 flex-shrink-0 text-center">
                  {rank <= 3 ? (
                    <span className="text-lg leading-none">{RANK_STYLES[idx].medal}</span>
                  ) : (
                    <span
                      className={cn(
                        "font-display font-bold text-base",
                        isMe ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {rank}
                    </span>
                  )}
                </div>

                {/* Avatar */}
                <Avatar
                  name={row.name}
                  photoUrl={profilePhotoUrl}
                  isMe={isMe}
                />

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p
                      className={cn(
                        "font-semibold text-sm truncate leading-tight",
                        isMe ? "text-primary" : "text-foreground",
                      )}
                    >
                      {row.name}
                    </p>
                    {isMe && (
                      <span className="text-[8px] font-mono bg-primary/15 text-primary px-1.5 py-0.5 rounded-md flex-shrink-0">
                        YOU
                      </span>
                    )}
                    {showBadge && <VerifiedBadge tier={verTier} size="sm" showLabel={false} />}
                  </div>
                  {school && (
                    <p className="text-[10px] text-muted-foreground truncate leading-tight mt-0.5">
                      {school}
                    </p>
                  )}
                  <p className="text-[10px] text-muted-foreground/70 mt-0.5 font-mono">
                    <span className="font-semibold text-muted-foreground">{row.position}</span>
                    {row.gradClass && ` · '${String(row.gradClass).slice(-2)}`}
                    {row.state && ` · ${row.state}`}
                  </p>
                </div>

                {/* Score + follow */}
                <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                  <div className="text-right">
                    <p
                      className={cn(
                        "font-display font-bold text-xl tracking-wide leading-none",
                        isMe ? "text-primary" : "text-foreground",
                      )}
                    >
                      {val}
                    </p>
                    <p className="text-[8px] font-mono text-muted-foreground mt-0.5">
                      {RANK_METRICS.find((m) => m.key === metricKey)?.label ?? ""}
                    </p>
                  </div>

                  {/* Follow button — only for other athletes with a local ID */}
                  {!isMe && athleteId != null && followStatus != null && (
                    <FollowButton
                      athleteId={athleteId}
                      initialStatus={
                        followStatus === "accepted"
                          ? "accepted"
                          : followStatus === "pending"
                            ? "pending"
                            : "none"
                      }
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {myRank === -1 && !isLoading && (
        <div className="rounded-xl bg-surface border border-border p-4 text-center animate-fade-up">
          <p className="text-xs text-muted-foreground">
            Log a session to appear on the rankings board.
          </p>
        </div>
      )}

      <p className="text-[9px] font-mono text-muted-foreground/50 text-center pb-2">
        Tap any athlete to view their full profile · Verified results marked with shield
      </p>
    </div>
  );
}
