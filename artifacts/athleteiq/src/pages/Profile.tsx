import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLocation } from "wouter";
import {
  useGetAthlete,
  useUpdateAthlete,
  getGetAthleteQueryKey,
  customFetch,
  useGetFollowFollowing,
  useGetFollowFollowers,
  useGetFollowIncoming,
  useGetDashboard,
  useGetSessions,
  useGetVerifiedMetrics,
} from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { METRICS, POSITIONS, GRAD_CLASSES, US_STATES, formatValue, formatHeight, PERCENTILE_50 } from "@/lib/metrics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import UploadsSection from "@/components/UploadsSection";
import PhotoCropModal from "@/components/PhotoCropModal";
import MetricHistoryDrawer from "@/components/MetricHistoryDrawer";
import { cn } from "@/lib/utils";
import {
  UserCircle,
  Save,
  Camera,
  Share2,
  Globe,
  Lock,
  ExternalLink,
  Users,
  ChevronRight,
  Search,
  UserCheck,
  Instagram,
  Twitter,
  Youtube,
  Film,
  Video,
  ShieldCheck,
  ArrowRight,
  BadgeCheck,
  TrendingUp,
  Copy,
  Link2,
} from "lucide-react";

// ── Social link normalizers ────────────────────────────────────────────────────
function normalizeHandle(val: string | undefined, baseUrl: string): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  return `${baseUrl}/${trimmed.replace(/^@/, "")}`;
}

function normalizeUrl(val: string | undefined): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return `https://${trimmed}`;
  return trimmed;
}

// ── Tier config ────────────────────────────────────────────────────────────────
const TIER_CONFIG: Record<string, { color: string; bg: string; border: string; desc: string }> = {
  Elite:        { color: "text-yellow-400",      bg: "bg-yellow-500/10",  border: "border-yellow-500/25",  desc: "Top 5% nationally. Multiple D1 offers expected."                        },
  "D1 Prospect":{ color: "text-primary",         bg: "bg-primary/10",     border: "border-primary/25",     desc: "Division I prospect. Strong all-around combine profile."                },
  Varsity:      { color: "text-sky-400",          bg: "bg-sky-500/10",     border: "border-sky-500/25",     desc: "Quality varsity performer. Recruitable at D2/D3 level."                 },
  Developmental:{ color: "text-amber-400",        bg: "bg-amber-500/10",   border: "border-amber-500/25",   desc: "Solid foundation with room to grow."                                    },
  Beginner:     { color: "text-violet-400",       bg: "bg-violet-500/10",  border: "border-violet-500/25",  desc: "Building the athletic foundation. Early training drives rapid gains."    },
  Developing:   { color: "text-muted-foreground", bg: "bg-muted/20",       border: "border-border",         desc: "Early in development. Log sessions to unlock your score."               },
};

// ── Performance categories ─────────────────────────────────────────────────────
const PERF_CATEGORIES = [
  { key: "Speed",     dot: "bg-primary",    text: "text-primary",    metricCategory: "Speed"     },
  { key: "Explosion", dot: "bg-violet-500", text: "text-violet-400", metricCategory: "Explosion" },
  { key: "Agility",   dot: "bg-sky-500",    text: "text-sky-400",    metricCategory: "Agility"   },
  { key: "Strength",  dot: "bg-orange-500", text: "text-orange-400", metricCategory: "Strength"  },
] as const;

// ── Profile form schema ─────────────────────────────────────────────────────────
const profileSchema = z.object({
  name:         z.string().min(1, "Name is required"),
  school:       z.string().optional(),
  position:     z.string().optional(),
  gradClass:    z.string().optional(),
  state:        z.string().optional(),
  age:          z.string().optional(),
  instagramUrl: z.string().optional(),
  twitterUrl:   z.string().optional(),
  hudlUrl:      z.string().optional(),
  youtubeUrl:   z.string().optional(),
  highlightUrl: z.string().optional(),
});
type ProfileFormValues = z.infer<typeof profileSchema>;

// ── Hero metric tile ────────────────────────────────────────────────────────────
function HeroMetricTile({
  label, value, isVerified, onClick,
}: { label: string; value: string | null; isVerified: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-0.5 py-2.5 px-1 rounded-xl bg-surface/60 border border-border/60 hover:border-primary/35 active:scale-[0.96] transition-all duration-150 min-w-0"
    >
      <p className={cn(
        "font-display font-bold text-lg leading-none tabular-nums",
        value ? "text-foreground" : "text-muted-foreground/30",
      )}>
        {value ?? "—"}
      </p>
      {isVerified && (
        <BadgeCheck size={8} className="text-primary flex-shrink-0" />
      )}
      <p className="text-[7px] font-mono uppercase tracking-wider text-muted-foreground/50 text-center leading-tight mt-0.5 px-1">
        {label}
      </p>
    </button>
  );
}

// ── Expandable performance category ─────────────────────────────────────────────
function PerformanceCategorySection({
  cat, allTimeBests, firstValues, verifiedKeys, onMetricClick,
}: {
  cat: (typeof PERF_CATEGORIES)[number];
  allTimeBests: Record<string, { value: number; date: string }>;
  firstValues: Record<string, number>;
  verifiedKeys: Set<string>;
  onMetricClick: (key: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const metricsInCat = METRICS.filter((m) => m.category === cat.metricCategory);
  const withData = metricsInCat.filter((m) => allTimeBests[m.key] != null);
  if (withData.length === 0) return null;

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-5 py-3 hover:bg-surface/20 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className={cn("w-2 h-2 rounded-full flex-shrink-0", cat.dot)} />
          <span className={cn("text-[11px] font-mono font-bold uppercase tracking-widest", cat.text)}>
            {cat.key}
          </span>
          <span className="text-[9px] font-mono text-muted-foreground/40">
            {withData.length}
          </span>
        </div>
        <ChevronRight size={14} className={cn(
          "text-muted-foreground/30 transition-transform duration-200 flex-shrink-0",
          expanded && "rotate-90",
        )} />
      </button>

      {expanded && (
        <div className="divide-y divide-border/40">
          {withData.map((metric) => {
            const best = allTimeBests[metric.key]!;
            const isVerified = verifiedKeys.has(metric.key);
            const firstVal = firstValues[metric.key];
            const p50 = PERCENTILE_50[metric.key];

            // Compute improvement
            let improvementText: string | null = null;
            let isImproved = false;
            if (firstVal != null && firstVal !== best.value) {
              const delta = best.value - firstVal;
              const improved = metric.lowerIsBetter === true ? delta < 0 : metric.lowerIsBetter === false ? delta > 0 : false;
              if (improved) {
                isImproved = true;
                improvementText = `↑ ${Math.abs(delta).toFixed(metric.decimals)} ${metric.unit} improvement`;
              }
            }

            // Above/below average
            let avgLabel: string | null = null;
            if (p50 != null) {
              const above = metric.lowerIsBetter === true ? best.value < p50 : metric.lowerIsBetter === false ? best.value > p50 : null;
              if (above !== null) avgLabel = above ? "Above Avg" : "Below Avg";
            }

            return (
              <button
                key={metric.key}
                type="button"
                onClick={() => onMetricClick(metric.key)}
                className="w-full text-left px-5 py-3.5 pl-10 hover:bg-surface/30 active:bg-surface/50 transition-colors group"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground leading-tight truncate">{metric.label}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      {improvementText && (
                        <span className="text-[9px] font-mono text-primary/80">{improvementText}</span>
                      )}
                      {!improvementText && avgLabel && (
                        <span className={cn("text-[9px] font-mono", avgLabel === "Above Avg" ? "text-primary/70" : "text-muted-foreground/50")}>
                          {avgLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex-shrink-0 text-right space-y-1">
                    <p className="font-display font-bold text-xl text-foreground tabular-nums leading-none">
                      {formatValue(metric.key, best.value)}
                    </p>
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
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Share card (redesigned — no raw URL) ──────────────────────────────────────
function ShareCard({ athlete }: { athlete: { username?: string | null; profileVisibility?: string | null } | undefined }) {
  const [copied, setCopied] = useState(false);
  const [savingUsername, setSavingUsername] = useState(false);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const [usernameInput, setUsernameInput] = useState(athlete?.username ?? "");
  const [usernameError, setUsernameError] = useState("");
  const [editingUsername, setEditingUsername] = useState(!athlete?.username);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const username = athlete?.username;
  const isPublic = (athlete?.profileVisibility ?? "public") === "public";
  const profileUrl = username
    ? `${window.location.origin}${import.meta.env.BASE_URL}athlete/${username}`
    : null;

  useEffect(() => {
    setUsernameInput(athlete?.username ?? "");
    if (athlete?.username) setEditingUsername(false);
  }, [athlete?.username]);

  async function handleSaveUsername() {
    const raw = usernameInput.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (!raw || raw.length < 3) { setUsernameError("Username must be at least 3 characters (letters, numbers, _)"); return; }
    if (raw.length > 24) { setUsernameError("Username must be 24 characters or less"); return; }
    setUsernameError("");
    setSavingUsername(true);
    try {
      await customFetch("/api/athlete/username", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: raw }),
      });
      queryClient.setQueryData(getGetAthleteQueryKey(), (prev: Record<string, unknown> | undefined) => prev ? { ...prev, username: raw } : prev);
      void queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
      setEditingUsername(false);
      toast({ title: "Username saved", description: `Your profile is now at @${raw}` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "That username is already taken.";
      setUsernameError(msg.includes("taken") || msg.includes("409") ? "That username is already taken." : "Failed to save username.");
    } finally {
      setSavingUsername(false);
    }
  }

  async function handleToggleVisibility() {
    const next = isPublic ? "private" : "public";
    setSavingVisibility(true);
    try {
      await customFetch("/api/athlete/visibility", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileVisibility: next }),
      });
      queryClient.setQueryData(getGetAthleteQueryKey(), (prev: Record<string, unknown> | undefined) => prev ? { ...prev, profileVisibility: next } : prev);
      void queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
      toast({ title: next === "public" ? "Profile is now public" : "Profile set to private" });
    } finally {
      setSavingVisibility(false);
    }
  }

  function handleShare() {
    if (!profileUrl) return;
    if (navigator.share) {
      navigator.share({ title: "My AthleteIQ Profile", url: profileUrl }).catch(() => {});
    } else {
      navigator.clipboard.writeText(profileUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
    }
  }

  function handleCopy() {
    if (!profileUrl) return;
    navigator.clipboard.writeText(profileUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }

  return (
    <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up">
      <div className="px-5 py-4 border-b border-border flex items-center gap-3">
        <Globe size={15} className="text-primary flex-shrink-0" />
        <div className="flex-1">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Sharing</p>
          <h2 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight">Public Profile</h2>
        </div>
        <button
          onClick={handleToggleVisibility}
          disabled={savingVisibility}
          className={cn(
            "flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1.5 rounded-lg border transition-all",
            isPublic
              ? "bg-primary/10 border-primary/25 text-primary hover:bg-primary/15"
              : "bg-surface border-border text-muted-foreground hover:text-foreground",
          )}
        >
          {savingVisibility ? <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" /> : isPublic ? <Globe size={11} /> : <Lock size={11} />}
          {isPublic ? "Public" : "Private"}
        </button>
      </div>

      <div className="p-5 space-y-4">
        {/* Username */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Username</label>
            {!editingUsername && username && (
              <button onClick={() => setEditingUsername(true)} className="text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground hover:text-primary border border-border hover:border-primary/40 rounded-lg px-2 py-0.5 transition-all duration-200">
                Edit
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <div className={cn(
              "flex-1 flex items-center rounded-xl border overflow-hidden transition-all duration-200",
              editingUsername
                ? "border-primary/50 bg-background focus-within:ring-2 focus-within:ring-primary/30"
                : "border-border/50 bg-surface/60",
            )}>
              <span className={cn("pl-3 text-sm font-mono select-none transition-colors duration-200", editingUsername ? "text-primary/70" : "text-muted-foreground/40")}>@</span>
              <input
                type="text"
                value={usernameInput}
                disabled={!editingUsername}
                onChange={(e) => { setUsernameInput(e.target.value); setUsernameError(""); }}
                onKeyDown={(e) => e.key === "Enter" && handleSaveUsername()}
                placeholder="your_username"
                maxLength={24}
                className={cn(
                  "flex-1 px-2 py-2.5 text-sm bg-transparent outline-none font-mono transition-colors duration-200",
                  editingUsername ? "text-foreground placeholder:text-muted-foreground/40" : "text-foreground/60 cursor-default select-none",
                )}
              />
            </div>
            <div className={cn("transition-all duration-200 overflow-hidden flex-shrink-0", editingUsername ? "w-auto opacity-100" : "w-0 opacity-0 pointer-events-none")}>
              <button
                onClick={handleSaveUsername}
                disabled={savingUsername || !usernameInput.trim()}
                className="h-full px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                {savingUsername ? <div className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" /> : "Save"}
              </button>
            </div>
          </div>
          {usernameError && <p className="text-xs text-destructive mt-1.5">{usernameError}</p>}
          {editingUsername && <p className="text-[10px] text-muted-foreground/50 mt-1.5 font-mono">Letters, numbers, underscores only · 3–24 characters</p>}
        </div>

        {/* Share actions */}
        {username && isPublic ? (
          <div className="space-y-2">
            <button
              onClick={handleShare}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Share2 size={15} />
                Share Recruiting Profile
              </span>
              <ArrowRight size={15} />
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleCopy}
                className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-border bg-surface text-sm font-semibold text-foreground hover:border-primary/30 hover:bg-primary/5 transition-all"
              >
                <Copy size={13} className="text-muted-foreground" />
                {copied ? "Copied!" : "Copy Link"}
              </button>
              <a
                href={profileUrl ?? "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-border bg-surface text-sm font-semibold text-foreground hover:border-primary/30 hover:bg-primary/5 transition-all"
              >
                <ExternalLink size={13} className="text-muted-foreground" />
                Preview
              </a>
            </div>
          </div>
        ) : username && !isPublic ? (
          <div className="rounded-xl bg-surface border border-border/50 p-3 text-center">
            <Lock size={14} className="text-muted-foreground/50 mx-auto mb-1" />
            <p className="text-xs text-muted-foreground/60">Your profile is private. Toggle to Public to share it.</p>
          </div>
        ) : (
          <div className="rounded-xl bg-surface border border-border/50 p-3 text-center">
            <Link2 size={14} className="text-muted-foreground/50 mx-auto mb-1" />
            <p className="text-xs text-muted-foreground/60">Set a username above to get your shareable recruiting link.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Profile component ──────────────────────────────────────────────────────
export default function Profile() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const { session } = useAuth();
  const token = session?.access_token ?? "";

  // Data
  const { data: athlete, isLoading: athleteLoading } = useGetAthlete();
  const { data: dashData } = useGetDashboard();
  const { data: sessions } = useGetSessions();
  const { data: verifiedMetrics } = useGetVerifiedMetrics();
  const { data: following = [] } = useGetFollowFollowing();
  const { data: followers = [] } = useGetFollowFollowers();
  const { data: incoming = [] } = useGetFollowIncoming();

  const adminCheck = useQuery({
    queryKey: ["admin-check"],
    queryFn: async () => {
      const res = await fetch("/api/admin/check", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error("not admin");
      return res.json() as Promise<{ isAdmin: boolean }>;
    },
    enabled: !!token,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const adminStats = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const res = await fetch("/api/admin/stats", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error("failed");
      return res.json() as Promise<{ totalAthletes: number; verifiedAthletes: number; pendingUploads: number }>;
    },
    enabled: adminCheck.data?.isAdmin === true,
    staleTime: 60 * 1000,
  });

  // Avatar upload state
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarCropFile, setAvatarCropFile] = useState<File | null>(null);
  const [avatarImgError, setAvatarImgError] = useState(false);

  // Metric drawer state
  const [selectedMetricKey, setSelectedMetricKey] = useState<string | null>(null);

  // Profile form
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: "", school: "", position: "", gradClass: "", state: "", age: "" },
  });
  const { reset } = form;
  const updateAthlete = useUpdateAthlete();

  useEffect(() => { setAvatarImgError(false); }, [athlete?.profilePhotoUrl]);

  useEffect(() => {
    if (!athlete) return;
    reset({
      name:         athlete.name ?? "",
      school:       athlete.school ?? "",
      position:     athlete.position ?? "",
      gradClass:    athlete.gradClass ?? "",
      state:        athlete.state ?? "",
      age:          athlete.age != null ? String(athlete.age) : "",
      instagramUrl: athlete.instagramUrl ?? "",
      twitterUrl:   athlete.twitterUrl ?? "",
      hudlUrl:      athlete.hudlUrl ?? "",
      youtubeUrl:   athlete.youtubeUrl ?? "",
      highlightUrl: athlete.highlightUrl ?? "",
    });
  }, [athlete, reset]);

  // ── Derived metrics data ────────────────────────────────────────────────────
  const allTimeBests: Record<string, { value: number; date: string }> = {};
  const firstValues: Record<string, number> = {};

  const sortedSessions = [...(sessions ?? [])].sort((a, b) => a.date.localeCompare(b.date));

  for (const s of sortedSessions) {
    const m = s.metrics as Record<string, number | null | undefined>;
    for (const metric of METRICS) {
      const v = m[metric.key];
      if (v == null || isNaN(Number(v))) continue;
      const val = Number(v);
      // Track first value
      if (firstValues[metric.key] == null) firstValues[metric.key] = val;
      // Track all-time best
      const existing = allTimeBests[metric.key];
      if (!existing) {
        allTimeBests[metric.key] = { value: val, date: s.date };
      } else {
        const better = metric.lowerIsBetter === true ? val < existing.value
                     : metric.lowerIsBetter === false ? val > existing.value
                     : false;
        if (better) allTimeBests[metric.key] = { value: val, date: s.date };
      }
    }
  }

  const verifiedKeys = new Set((verifiedMetrics ?? []).map((v) => v.metricKey));

  // Hero metrics: 40-Yard, 10-Yd Split, Vertical, Broad Jump
  const HERO_KEYS = ["forty", "tenYdSplit", "vertical", "broadJump"] as const;
  const heroMetrics = HERO_KEYS.map((key) => {
    const meta = METRICS.find((m) => m.key === key)!;
    const best = allTimeBests[key];
    return {
      key,
      label: key === "forty" ? "40 Yard" : key === "tenYdSplit" ? "10 Yd Split" : key === "vertical" ? "Vertical" : "Broad Jump",
      value: best ? formatValue(key, best.value) : null,
      isVerified: verifiedKeys.has(key),
    };
  });

  // Body metrics for size display
  const heightBest = allTimeBests["height"];
  const weightBest = allTimeBests["weight"];
  const sizeStr = [
    heightBest ? formatHeight(heightBest.value) : null,
    weightBest ? `${Math.round(weightBest.value)} lb` : null,
  ].filter(Boolean).join(" · ");

  // Recruiting stats
  const sessionCount = (sessions ?? []).length;
  const verifiedMetricCount = verifiedKeys.size;
  const sessionDates = sortedSessions.map((s) => s.date);
  const daysTraining = sessionDates.length >= 2
    ? Math.round((new Date(sessionDates[sessionDates.length - 1]!).getTime() - new Date(sessionDates[0]!).getTime()) / (86400 * 1000))
    : null;

  // Progress summary — top 3 improvements
  type ProgressItem = { label: string; unit: string; delta: number; decimals: number };
  const progressItems: ProgressItem[] = [];
  for (const metric of METRICS) {
    if (metric.lowerIsBetter === null) continue;
    const first = firstValues[metric.key];
    const best = allTimeBests[metric.key]?.value;
    if (first == null || best == null || first === best) continue;
    const delta = best - first;
    const improved = metric.lowerIsBetter === true ? delta < 0 : delta > 0;
    if (!improved) continue;
    progressItems.push({ label: metric.label, unit: metric.unit, delta: Math.abs(delta), decimals: metric.decimals });
  }
  progressItems.sort((a, b) => (b.delta / (firstValues[b.label] ?? 1)) - (a.delta / (firstValues[a.label] ?? 1)));
  const topProgress = progressItems.slice(0, 3);

  // Film links
  const filmLinks = [
    { label: "Hudl",       url: athlete?.hudlUrl ?? null,      icon: Film },
    { label: "Highlight",  url: athlete?.highlightUrl ?? null, icon: Video },
    { label: "YouTube",    url: athlete?.youtubeUrl ?? null,   icon: Youtube },
  ].filter((f) => !!f.url);

  // Tier config
  const tier = dashData?.tier ?? null;
  const tierCfg = tier ? (TIER_CONFIG[tier] ?? TIER_CONFIG.Developing) : null;

  // Social links
  const socialLinks = [
    { label: "Instagram", url: athlete?.instagramUrl ?? null, icon: Instagram },
    { label: "Twitter",   url: athlete?.twitterUrl ?? null,   icon: Twitter  },
  ].filter((s) => !!s.url);

  // ── Avatar handlers ────────────────────────────────────────────────────────
  function handleAvatarFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarCropFile(file);
  }

  async function handleAvatarCropConfirm(blob: Blob) {
    setAvatarCropFile(null);
    setAvatarUploading(true);
    try {
      const croppedFile = new File([blob], "profile_photo.jpg", { type: "image/jpeg" });
      const { signedUrl, uploadId } = await customFetch<{ signedUrl: string; publicUrl: string; uploadId: number; storagePath: string }>("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "profile_photo", fileName: "profile_photo.jpg", contentType: "image/jpeg" }),
      });
      const uploadRes = await fetch(signedUrl, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: croppedFile });
      if (!uploadRes.ok) throw new Error(`Storage upload failed: HTTP ${uploadRes.status}`);
      const { profilePhotoUrl: newPhotoUrl } = await customFetch<{ success: boolean; profilePhotoUrl: string }>(`/api/uploads/${uploadId}/set-profile-photo`, { method: "POST" });
      await Promise.race([
        new Promise<void>((resolve) => { const img = new Image(); img.onload = img.onerror = () => resolve(); img.src = newPhotoUrl; }),
        new Promise<void>((resolve) => setTimeout(resolve, 3000)),
      ]);
      queryClient.setQueryData(getGetAthleteQueryKey(), (prev: Record<string, unknown> | undefined) => prev ? { ...prev, profilePhotoUrl: newPhotoUrl } : prev);
      void queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
      toast({ title: "Photo updated" });
    } catch {
      toast({ title: "Upload failed", description: "Please try again.", variant: "destructive" });
    } finally {
      setAvatarUploading(false);
    }
  }

  function onSubmit(values: ProfileFormValues) {
    updateAthlete.mutate(
      {
        data: {
          name:         values.name,
          school:       values.school || null,
          position:     values.position || null,
          gradClass:    values.gradClass || null,
          state:        values.state || null,
          age:          values.age ? parseInt(values.age, 10) : null,
          instagramUrl: normalizeHandle(values.instagramUrl, "https://instagram.com"),
          twitterUrl:   normalizeHandle(values.twitterUrl, "https://x.com"),
          hudlUrl:      normalizeUrl(values.hudlUrl),
          youtubeUrl:   normalizeUrl(values.youtubeUrl),
          highlightUrl: normalizeUrl(values.highlightUrl),
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
          toast({ title: "Profile saved" });
        },
        onError: () => toast({ title: "Error", description: "Failed to save profile.", variant: "destructive" }),
      },
    );
  }

  if (athleteLoading) {
    return (
      <div className="px-4 py-5 space-y-4">
        <Skeleton className="h-52 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
      </div>
    );
  }

  const hasPerformanceData = METRICS.some((m) => allTimeBests[m.key] != null);

  return (
    <>
      {avatarCropFile && (
        <PhotoCropModal
          file={avatarCropFile}
          onConfirm={handleAvatarCropConfirm}
          onCancel={() => setAvatarCropFile(null)}
        />
      )}

      <div className="px-4 py-5 space-y-4 animate-fade-up" data-testid="profile-page">

        {/* ── 1. HERO CARD ───────────────────────────────────────────────── */}
        <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="h-0.5 w-full bg-gradient-to-r from-primary/30 via-primary to-primary/30" />
          <div className="p-5 space-y-4">

            {/* Avatar + identity */}
            <div className="flex items-start gap-4">
              <div className="flex flex-col items-center gap-1 flex-shrink-0">
                <label
                  htmlFor="avatar-file-input"
                  className="relative w-20 h-20 rounded-full overflow-hidden ring-2 ring-primary/30 cursor-pointer group block active:scale-95 transition-transform duration-150"
                  aria-label="Change profile photo"
                >
                  {avatarUploading ? (
                    <div className="w-full h-full flex items-center justify-center bg-surface">
                      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : athlete?.profilePhotoUrl && !avatarImgError ? (
                    <img
                      src={athlete.profilePhotoUrl}
                      alt={athlete.name ?? ""}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover brightness-100 group-hover:brightness-110 transition-[filter] duration-150"
                      onError={() => setAvatarImgError(true)}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-surface group-hover:bg-surface/80 transition-colors">
                      <UserCircle size={36} className="text-muted-foreground" />
                    </div>
                  )}
                  {!avatarUploading && (
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity flex items-center justify-center">
                      <Camera size={18} className="text-white" />
                    </div>
                  )}
                </label>
                <p className="text-[9px] font-mono text-muted-foreground/50 tracking-wide select-none">Tap to edit</p>
              </div>

              <input
                id="avatar-file-input"
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                className="hidden"
                onChange={handleAvatarFileChange}
              />

              <div className="min-w-0 flex-1 pt-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-display font-bold text-2xl text-foreground tracking-wide truncate leading-tight">
                    {athlete?.name ?? "—"}
                  </p>
                  {athlete?.verificationTier &&
                    athlete.verificationTier !== "self_reported" &&
                    athlete.verificationTier !== "photo_verified" && (
                      <VerifiedBadge tier={athlete.verificationTier as VerificationTier} size="sm" />
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-0.5 truncate">{athlete?.school || "No school set"}</p>

                {/* Recruiting line */}
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  {athlete?.position && (
                    <span className="text-[11px] font-mono font-bold text-foreground px-2 py-0.5 bg-surface border border-border rounded-md">
                      {athlete.position}
                    </span>
                  )}
                  {athlete?.gradClass && (
                    <span className="text-[11px] font-mono text-muted-foreground">Class of {athlete.gradClass}</span>
                  )}
                  {athlete?.state && (
                    <span className="text-[11px] font-mono text-muted-foreground/60">{athlete.state}</span>
                  )}
                </div>
                {sizeStr && (
                  <p className="text-[11px] font-mono text-muted-foreground/60 mt-1">{sizeStr}</p>
                )}
              </div>
            </div>

            {/* Hero metrics — 4-col */}
            <div className="grid grid-cols-4 gap-1.5">
              {heroMetrics.map((hm) => (
                <HeroMetricTile
                  key={hm.key}
                  label={hm.label}
                  value={hm.value}
                  isVerified={hm.isVerified}
                  onClick={() => setSelectedMetricKey(hm.key)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* ── 2. ATHLETEIQ SCORE ─────────────────────────────────────────── */}
        {dashData?.athleteIQ != null && (
          <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
            <div className="px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">AthleteIQ Score</p>
                  <div className="flex items-end gap-2 mt-0.5">
                    <span className="font-display font-bold text-5xl text-primary leading-none tabular-nums">
                      {dashData.athleteIQ}
                    </span>
                    <span className="text-sm font-mono text-muted-foreground/40 mb-1.5">/ 100</span>
                  </div>
                  {tierCfg && (
                    <p className="text-xs text-muted-foreground/60 mt-1.5 leading-relaxed max-w-[220px]">
                      {tierCfg.desc}
                    </p>
                  )}
                </div>
                {tier && tierCfg && (
                  <span className={cn(
                    "flex-shrink-0 text-[10px] font-mono font-bold px-3 py-1.5 rounded-full border uppercase tracking-wider mt-1",
                    tierCfg.bg, tierCfg.border, tierCfg.color,
                  )}>
                    {tier}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── 3. RECRUITING STATS ────────────────────────────────────────── */}
        {sessionCount > 0 && (
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col items-center py-3.5 px-2 rounded-xl bg-card border border-border">
              <span className="font-display font-bold text-2xl text-foreground leading-none">{sessionCount}</span>
              <span className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/60 mt-1 text-center leading-tight">Sessions</span>
            </div>
            <div className="flex flex-col items-center py-3.5 px-2 rounded-xl bg-card border border-primary/20">
              <div className="flex items-center gap-0.5">
                <span className="font-display font-bold text-2xl text-primary leading-none">{verifiedMetricCount}</span>
                {verifiedMetricCount > 0 && <BadgeCheck size={12} className="text-primary mb-0.5" />}
              </div>
              <span className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/60 mt-1 text-center leading-tight">Verified</span>
            </div>
            <div className="flex flex-col items-center py-3.5 px-2 rounded-xl bg-card border border-border">
              <span className="font-display font-bold text-2xl text-foreground leading-none">{daysTraining ?? "—"}</span>
              <span className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/60 mt-1 text-center leading-tight">Days Active</span>
            </div>
          </div>
        )}

        {/* ── 4. FILM ────────────────────────────────────────────────────── */}
        {filmLinks.length > 0 && (
          <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
            <div className="px-5 py-4 border-b border-border/60">
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Film</p>
              <h2 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight mt-0.5">Highlight Film</h2>
            </div>
            <div className="p-3 space-y-2">
              {filmLinks.map(({ label, url, icon: Icon }) => (
                <a
                  key={label}
                  href={url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-4 py-3 rounded-xl bg-surface border border-border hover:border-primary/35 hover:bg-primary/5 transition-all group"
                >
                  <span className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
                    <Icon size={15} className="text-primary flex-shrink-0" />
                    {label}
                  </span>
                  <ExternalLink size={13} className="text-muted-foreground/40 group-hover:text-primary transition-colors" />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* ── 5. PERFORMANCE METRICS ─────────────────────────────────────── */}
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Performance</p>
            <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Metrics</h2>
          </div>

          {hasPerformanceData ? (
            <div className="divide-y divide-border/50">
              {PERF_CATEGORIES.map((cat) => (
                <PerformanceCategorySection
                  key={cat.key}
                  cat={cat}
                  allTimeBests={allTimeBests}
                  firstValues={firstValues}
                  verifiedKeys={verifiedKeys}
                  onMetricClick={setSelectedMetricKey}
                />
              ))}
            </div>
          ) : (
            <div className="p-8 text-center">
              <div className="w-10 h-10 rounded-full bg-surface border border-border flex items-center justify-center mx-auto mb-3">
                <TrendingUp size={18} className="text-muted-foreground/50" />
              </div>
              <p className="text-sm font-semibold text-foreground">No sessions yet</p>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">Log a session to see your performance profile.</p>
            </div>
          )}
        </div>

        {/* ── 6. PROGRESS SUMMARY ────────────────────────────────────────── */}
        {topProgress.length > 0 && (
          <div className="rounded-2xl bg-card border border-primary/15 overflow-hidden card-glow">
            <div className="h-0.5 w-full bg-gradient-to-r from-primary/20 via-primary/60 to-primary/20" />
            <div className="px-5 py-4 border-b border-border/60">
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Development</p>
              <h2 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight mt-0.5">Athlete Progress</h2>
            </div>
            <div className="p-4 space-y-2">
              {topProgress.map((item, i) => (
                <div key={i} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-surface/60 border border-border/50">
                  <div className="w-6 h-6 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center flex-shrink-0">
                    <TrendingUp size={11} className="text-primary" />
                  </div>
                  <p className="text-[12px] font-semibold text-foreground leading-snug">
                    Improved <span className="text-primary">{item.label}</span> by{" "}
                    <span className="text-primary font-mono">{item.delta.toFixed(item.decimals)} {item.unit}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── 7. ADMIN TOOLS ─────────────────────────────────────────────── */}
        {adminCheck.data?.isAdmin && (
          <button
            type="button"
            onClick={() => navigate("/admin")}
            className="w-full text-left rounded-2xl border border-primary/30 bg-card overflow-hidden card-glow group transition-all hover:border-primary/50"
          >
            <div className="h-0.5 w-full bg-gradient-to-r from-primary/60 via-primary to-primary/40" />
            <div className="px-5 py-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
                    <ShieldCheck size={14} className="text-primary" />
                  </div>
                  <div>
                    <p className="text-[9px] font-mono uppercase tracking-widest text-primary/70 leading-none">Admin</p>
                    <p className="font-display font-bold text-base text-foreground leading-tight tracking-wide">Admin Tools</p>
                  </div>
                </div>
                <ArrowRight size={16} className="text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-background/60 border border-border/60 px-3 py-2.5 text-center">
                  <p className={cn("font-display font-bold text-xl leading-none", (adminStats.data?.pendingUploads ?? 0) > 0 ? "text-amber-400" : "text-foreground")}>
                    {adminStats.isLoading ? "—" : (adminStats.data?.pendingUploads ?? 0)}
                  </p>
                  <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground/50 mt-1 leading-tight">Pending</p>
                </div>
                <div className="rounded-xl bg-background/60 border border-border/60 px-3 py-2.5 text-center">
                  <p className="font-display font-bold text-xl text-foreground leading-none">
                    {adminStats.isLoading ? "—" : (adminStats.data?.totalAthletes ?? 0)}
                  </p>
                  <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground/50 mt-1 leading-tight">Athletes</p>
                </div>
                <div className="rounded-xl bg-background/60 border border-border/60 px-3 py-2.5 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <p className="font-display font-bold text-xl text-primary leading-none">
                      {adminStats.isLoading ? "—" : (adminStats.data?.verifiedAthletes ?? 0)}
                    </p>
                    <BadgeCheck size={11} className="text-primary flex-shrink-0 mb-0.5" />
                  </div>
                  <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground/50 mt-1 leading-tight">Verified</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-primary/8 border border-primary/20">
                <ShieldCheck size={11} className="text-primary" />
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-primary">Open Admin Dashboard</span>
              </div>
            </div>
          </button>
        )}

        {/* ── 8. SHARE CARD ──────────────────────────────────────────────── */}
        <ShareCard athlete={athlete} />

        {/* ── 9. CONNECTIONS ─────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border flex items-center gap-3">
            <Users size={15} className="text-primary flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Social</p>
              <h2 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight">Connections</h2>
            </div>
            {incoming.length > 0 && (
              <button
                onClick={() => navigate("/friends")}
                className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                {incoming.length} Request{incoming.length !== 1 ? "s" : ""}
              </button>
            )}
          </div>
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => navigate("/friends")}
                className="flex flex-col items-center gap-1 py-3.5 rounded-xl bg-surface border border-border hover:border-primary/30 hover:bg-primary/5 transition-all"
              >
                <span className="font-display font-bold text-2xl text-foreground">{following.length}</span>
                <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                  <UserCheck size={10} /> Following
                </span>
              </button>
              <button
                onClick={() => navigate("/friends")}
                className="flex flex-col items-center gap-1 py-3.5 rounded-xl bg-surface border border-border hover:border-primary/30 hover:bg-primary/5 transition-all"
              >
                <span className="font-display font-bold text-2xl text-foreground">{followers.length}</span>
                <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                  <Users size={10} /> Followers
                </span>
              </button>
            </div>
            <button
              onClick={() => navigate("/friends")}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <span className="flex items-center gap-2 text-sm font-semibold"><Search size={14} /> Find Athletes</span>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {/* ── 10. VERIFICATION STATUS ────────────────────────────────────── */}
        {athlete && (
          <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
            <div className="px-5 py-4 border-b border-border">
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Status</p>
              <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Verification Status</h2>
            </div>
            <div className="p-5">
              <VerifiedBadge
                tier={(athlete.verificationTier as VerificationTier) ?? "self_reported"}
                size="lg"
                showLabel
                showDescription
              />
            </div>
          </div>
        )}

        {/* ── 11. VERIFIED UPLOADS ───────────────────────────────────────── */}
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Evidence</p>
            <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Verified Uploads</h2>
          </div>
          <div className="p-5">
            <UploadsSection />
          </div>
        </div>

        {/* ── 12. EDIT PROFILE FORM ──────────────────────────────────────── */}
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Account</p>
            <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Edit Profile</h2>
          </div>

          <div className="p-5">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Full Name</FormLabel>
                    <FormControl>
                      <Input data-testid="input-name" placeholder="Your name" {...field} className="bg-background border-border rounded-xl focus-visible:ring-primary/30" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <FormField control={form.control} name="school" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">School</FormLabel>
                    <FormControl>
                      <Input data-testid="input-school" placeholder="Your high school or program" {...field} className="bg-background border-border rounded-xl focus-visible:ring-primary/30" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <div className="grid grid-cols-2 gap-3">
                  <FormField control={form.control} name="position" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Position</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger data-testid="select-position" className="bg-background border-border rounded-xl">
                            <SelectValue placeholder="Select" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {POSITIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="gradClass" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Grad Class</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger data-testid="select-grad-class" className="bg-background border-border rounded-xl">
                            <SelectValue placeholder="Year" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {GRAD_CLASSES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <FormField control={form.control} name="state" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">State</FormLabel>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger data-testid="select-state" className="bg-background border-border rounded-xl">
                            <SelectValue placeholder="State" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {US_STATES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="age" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Age</FormLabel>
                      <FormControl>
                        <Input data-testid="input-age" inputMode="numeric" placeholder="Your age" {...field} className="bg-background border-border rounded-xl focus-visible:ring-primary/30" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                {/* Social & Media Links */}
                <div className="pt-3 border-t border-border/50 space-y-3">
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                    <ExternalLink size={10} /> Social & Media Links
                  </p>

                  <FormField control={form.control} name="hudlUrl" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                        <Film size={10} className="text-primary" /> Hudl
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="https://hudl.com/video/..." {...field} className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="highlightUrl" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                        <Video size={10} className="text-primary" /> Highlight Film
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="https://..." {...field} className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="youtubeUrl" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                        <Youtube size={10} className="text-primary" /> YouTube
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="https://youtube.com/..." {...field} className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="instagramUrl" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                        <Instagram size={10} className="text-primary" /> Instagram
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="@handle or URL" {...field} className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="twitterUrl" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                        <Twitter size={10} className="text-primary" /> X / Twitter
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="@handle or URL" {...field} className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                {/* Social display (read-only links if set) */}
                {socialLinks.length > 0 && (
                  <div className="flex gap-2 flex-wrap pt-1">
                    {socialLinks.map(({ label, url, icon: Icon }) => (
                      <a key={label} href={url!} target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-1.5 rounded-lg border border-border bg-surface text-muted-foreground hover:text-primary hover:border-primary/30 transition-all">
                        <Icon size={11} /> {label}
                      </a>
                    ))}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={updateAthlete.isPending}
                  className="w-full bg-primary text-primary-foreground font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {updateAthlete.isPending ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" />
                      Saving…
                    </div>
                  ) : (
                    <span className="flex items-center gap-2"><Save size={15} /> Save Profile</span>
                  )}
                </Button>
              </form>
            </Form>
          </div>
        </div>

      </div>

      {/* Metric history drawer */}
      <MetricHistoryDrawer
        metricKey={selectedMetricKey}
        sessions={sessions ?? []}
        verifiedMetrics={verifiedMetrics ?? []}
        onClose={() => setSelectedMetricKey(null)}
      />
    </>
  );
}
