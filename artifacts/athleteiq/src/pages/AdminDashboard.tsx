import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import {
  ShieldCheck,
  Clock,
  XCircle,
  Check,
  X,
  Trash2,
  ImageOff,
  ShieldAlert,
  ArrowLeft,
  BadgeCheck,
  Search,
  ChevronDown,
  Plus,
  ExternalLink,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Square,
  Filter,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocation } from "wouter";
import { METRICS, formatValue } from "@/lib/metrics";

// ── Types ─────────────────────────────────────────────────────────────────────

type UploadStatus = "pending" | "verified" | "rejected";
type UploadType = "profile_photo" | "speed_screenshot" | "camp_result";
type FilterTab = "all" | UploadStatus;
type AdminTab = "uploads" | "verified";

interface AdminUpload {
  id: number;
  athleteId: number;
  athleteName: string;
  athleteSchool: string | null;
  athleteGradClass: string | null;
  athleteUsername: string | null;
  type: UploadType;
  publicUrl: string;
  status: UploadStatus;
  metricKey: string | null;
  metricValue: number | null;
  rejectionReason: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
}

interface AdminAthlete {
  id: number;
  name: string | null;
  school: string | null;
  position: string | null;
  gradClass: string | null;
  username: string | null;
}

interface AdminVerifiedMetric {
  id: number;
  metricKey: string;
  value: number;
  source: string;
  verifiedAt: string;
  notes: string | null;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const VALID_SOURCES = [
  { value: "freelap", label: "Freelap / OVR" },
  { value: "laser",   label: "Laser Timing"  },
  { value: "camp",    label: "Camp"           },
  { value: "combine", label: "Combine"        },
  { value: "video",   label: "Video"          },
  { value: "other",   label: "Other"          },
] as const;

const SOURCE_LABELS: Record<string, string> = Object.fromEntries(
  VALID_SOURCES.map((s) => [s.value, s.label]),
);

const PERFORMANCE_METRICS = METRICS.filter((m) => m.category !== "Profile");

const TYPE_LABELS: Record<UploadType, string> = {
  profile_photo:    "Profile Photo",
  speed_screenshot: "Speed Screenshot",
  camp_result:      "Camp Result",
};

const TYPE_COLORS: Record<UploadType, string> = {
  profile_photo:    "bg-blue-500/10 text-blue-400 border-blue-500/20",
  speed_screenshot: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  camp_result:      "bg-amber-500/10 text-amber-400 border-amber-500/20",
};

const REJECTION_REASONS = [
  "Image unreadable",
  "Wrong metric selected",
  "Duplicate submission",
  "Insufficient evidence",
  "Invalid screenshot",
  "Suspicious result",
  "Other",
] as const;

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatShortDate(iso: string) {
  const parts = iso.slice(0, 10).split("-").map(Number);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${months[(parts[1] ?? 1) - 1]} ${parts[2]}, ${parts[0]}`;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

async function adminFetch<T>(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers as Record<string, string>),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: string };
    const err = new Error(body.error ?? `HTTP ${res.status}`);
    (err as Error & { status: number }).status = res.status;
    throw err;
  }
  return res.json() as Promise<T>;
}

// ── Lightbox ──────────────────────────────────────────────────────────────────

function Lightbox({
  images,
  startIndex,
  onClose,
}: {
  images: string[];
  startIndex: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(startIndex);

  const prev = useCallback(() => setIndex((i) => (i - 1 + images.length) % images.length), [images.length]);
  const next = useCallback(() => setIndex((i) => (i + 1) % images.length), [images.length]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft")  prev();
      if (e.key === "ArrowRight") next();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, prev, next]);

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center"
      onClick={onClose}
    >
      {/* Close */}
      <button
        className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
        onClick={onClose}
      >
        <X size={20} className="text-white" />
      </button>

      {/* Counter */}
      {images.length > 1 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 text-[11px] font-mono text-white/50">
          {index + 1} / {images.length}
        </div>
      )}

      {/* Image */}
      <img
        src={images[index]}
        alt="Upload preview"
        className="max-w-full max-h-full object-contain select-none"
        style={{ maxHeight: "90dvh", maxWidth: "95dvw" }}
        onClick={(e) => e.stopPropagation()}
      />

      {/* Prev / Next */}
      {images.length > 1 && (
        <>
          <button
            className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            onClick={(e) => { e.stopPropagation(); prev(); }}
          >
            <ChevronLeft size={20} className="text-white" />
          </button>
          <button
            className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            onClick={(e) => { e.stopPropagation(); next(); }}
          >
            <ChevronRight size={20} className="text-white" />
          </button>
        </>
      )}
    </div>
  );
}

// ── Rejection Modal ───────────────────────────────────────────────────────────

function RejectModal({
  upload,
  token,
  onClose,
  onSuccess,
}: {
  upload: AdminUpload;
  token: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [reason, setReason] = useState<string>(REJECTION_REASONS[0]);
  const queryClient = useQueryClient();

  const rejectMutation = useMutation({
    mutationFn: () =>
      adminFetch(`/admin/uploads/${upload.id}/reject`, token, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-uploads"] });
      onSuccess();
      onClose();
    },
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-card border border-border overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              Review Decision
            </p>
            <h3 className="font-display font-bold text-lg text-foreground mt-0.5">
              Reason for Rejection
            </h3>
          </div>
          <button onClick={onClose} className="w-7 h-7 rounded-md flex items-center justify-center bg-surface hover:bg-muted transition-colors">
            <X size={14} className="text-muted-foreground" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-2.5">
          <p className="text-xs text-muted-foreground">
            Rejecting: <span className="text-foreground font-semibold">{upload.athleteName}</span> — {TYPE_LABELS[upload.type]}
          </p>
          {REJECTION_REASONS.map((r) => (
            <label
              key={r}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl border cursor-pointer transition-all",
                reason === r
                  ? "border-destructive/40 bg-destructive/5"
                  : "border-border bg-surface hover:border-border/80",
              )}
            >
              <div className={cn(
                "w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all",
                reason === r ? "border-destructive" : "border-muted-foreground/30",
              )}>
                {reason === r && <div className="w-2 h-2 rounded-full bg-destructive" />}
              </div>
              <input
                type="radio"
                name="reject-reason"
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
                className="sr-only"
              />
              <span className="text-sm text-foreground">{r}</span>
            </label>
          ))}
        </div>

        <div className="px-5 py-4 border-t border-border flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-surface transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => rejectMutation.mutate()}
            disabled={rejectMutation.isPending}
            className="flex-1 py-2.5 rounded-xl bg-destructive/90 text-white text-sm font-semibold hover:bg-destructive transition-colors disabled:opacity-50"
          >
            {rejectMutation.isPending ? "Rejecting…" : "Confirm Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── StatusBadge ───────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: UploadStatus }) {
  const config = {
    pending:  { icon: Clock,       label: "Pending",  className: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
    verified: { icon: ShieldCheck, label: "Approved", className: "bg-primary/10 text-primary border-primary/20"       },
    rejected: { icon: XCircle,     label: "Rejected", className: "bg-red-500/10 text-red-400 border-red-500/20"       },
  }[status];
  const Icon = config.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-widest", config.className)}>
      <Icon className="w-3 h-3" />
      {config.label}
    </span>
  );
}

// ── UploadCard ────────────────────────────────────────────────────────────────

function UploadCard({
  upload,
  token,
  onMutate,
  onOpenLightbox,
  onOpenRejectModal,
  selected,
  onToggleSelect,
}: {
  upload: AdminUpload;
  token: string;
  onMutate: () => void;
  onOpenLightbox: (url: string) => void;
  onOpenRejectModal: (upload: AdminUpload) => void;
  selected: boolean;
  onToggleSelect: (id: number) => void;
}) {
  const queryClient = useQueryClient();
  const [imgError, setImgError] = useState(false);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-uploads"] });
    onMutate();
  };

  const approveMutation = useMutation({
    mutationFn: () => adminFetch(`/admin/uploads/${upload.id}/approve`, token, { method: "POST" }),
    onSuccess: invalidate,
  });
  const deleteMutation = useMutation({
    mutationFn: () => adminFetch(`/admin/uploads/${upload.id}`, token, { method: "DELETE" }),
    onSuccess: invalidate,
  });
  const isBusy = approveMutation.isPending || deleteMutation.isPending;

  const metricMeta = upload.metricKey ? METRICS.find((m) => m.key === upload.metricKey) : null;

  return (
    <div
      className={cn(
        "rounded-xl border bg-card overflow-hidden transition-all",
        selected ? "border-primary/50 shadow-[0_0_0_1px_hsl(75_100%_50%_/_0.2)]" : "border-border/60",
      )}
    >
      {/* ── Top row: athlete info + select + status ── */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-start gap-3">
        {/* Select checkbox */}
        <button
          onClick={() => onToggleSelect(upload.id)}
          className="mt-0.5 flex-shrink-0 text-muted-foreground/50 hover:text-primary transition-colors"
        >
          {selected ? <CheckSquare size={16} className="text-primary" /> : <Square size={16} />}
        </button>

        {/* Athlete info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-foreground">{upload.athleteName}</p>
              <p className="text-[10px] font-mono text-muted-foreground mt-0.5">
                {[upload.athleteSchool, upload.athleteGradClass ? `Class of ${upload.athleteGradClass}` : null]
                  .filter(Boolean).join(" · ")}
              </p>
            </div>
            <StatusBadge status={upload.status} />
          </div>

          {/* Badges row */}
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <span className={cn(
              "inline-block px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold uppercase tracking-wider",
              TYPE_COLORS[upload.type],
            )}>
              {TYPE_LABELS[upload.type]}
            </span>
            <span className="text-[9px] font-mono text-muted-foreground/50">
              {formatDate(upload.createdAt)}
            </span>
            {upload.athleteUsername && (
              <a
                href={`/athlete/${upload.athleteUsername}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-[9px] font-mono text-primary/70 hover:text-primary transition-colors"
              >
                View Profile <ExternalLink size={9} />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* ── Metric info (if available) ── */}
      {metricMeta && upload.metricValue != null && (
        <div className="mx-4 mb-2.5 px-3 py-2 rounded-lg bg-surface border border-border/60">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-1">
            Submitted Performance
          </p>
          <p className="text-sm font-semibold text-foreground">
            {metricMeta.label}:{" "}
            <span className="font-mono text-primary">
              {formatValue(upload.metricKey!, upload.metricValue)}
              <span className="text-muted-foreground/60 font-normal text-xs ml-1">{metricMeta.unit}</span>
            </span>
          </p>
        </div>
      )}

      {/* ── Audit trail ── */}
      {upload.status === "verified" && upload.approvedBy && (
        <div className="mx-4 mb-2.5 px-3 py-2 rounded-lg bg-primary/5 border border-primary/15">
          <p className="text-[9px] font-mono text-primary/70">
            <ShieldCheck className="inline w-3 h-3 mr-1" />
            Approved by {upload.approvedBy}
            {upload.approvedAt && <> · {formatDate(upload.approvedAt)}</>}
          </p>
        </div>
      )}
      {upload.status === "rejected" && upload.rejectionReason && (
        <div className="mx-4 mb-2.5 px-3 py-2 rounded-lg bg-destructive/5 border border-destructive/15">
          <p className="text-[9px] font-mono text-destructive/70">
            <XCircle className="inline w-3 h-3 mr-1" />
            Reason: {upload.rejectionReason}
          </p>
        </div>
      )}

      {/* ── Image preview ── */}
      {upload.publicUrl && !imgError ? (
        <div
          className="mx-4 mb-3 rounded-lg overflow-hidden bg-muted/20 border border-border/40 cursor-pointer group relative"
          style={{ height: "140px" }}
          onClick={() => onOpenLightbox(upload.publicUrl)}
        >
          <img
            src={upload.publicUrl}
            alt={`${upload.athleteName} upload`}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            onError={() => setImgError(true)}
          />
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
            <div className="w-8 h-8 rounded-full bg-black/60 flex items-center justify-center">
              <Maximize2 size={14} className="text-white" />
            </div>
          </div>
        </div>
      ) : imgError ? (
        <div className="mx-4 mb-3 rounded-lg h-16 flex items-center justify-center gap-2 bg-muted/10 border border-border/30 text-muted-foreground/30">
          <ImageOff size={16} />
          <span className="text-[10px] font-mono uppercase tracking-wider">No image</span>
        </div>
      ) : null}

      {/* ── Action buttons ── */}
      <div className="px-4 pb-3.5 flex items-center gap-1.5 flex-wrap">
        {upload.status !== "verified" && (
          <button
            onClick={() => approveMutation.mutate()}
            disabled={isBusy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors disabled:opacity-40"
          >
            <Check className="w-3 h-3" /> Approve
          </button>
        )}
        {upload.status !== "rejected" && (
          <button
            onClick={() => onOpenRejectModal(upload)}
            disabled={isBusy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-colors disabled:opacity-40"
          >
            <X className="w-3 h-3" /> Reject
          </button>
        )}
        <button
          onClick={() => { if (confirm("Delete this upload permanently?")) deleteMutation.mutate(); }}
          disabled={isBusy}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-40"
        >
          <Trash2 className="w-3 h-3" /> Delete
        </button>
      </div>
    </div>
  );
}

// ── Filter tabs ───────────────────────────────────────────────────────────────

const STATUS_TABS: { key: FilterTab; label: string }[] = [
  { key: "all",      label: "All"      },
  { key: "pending",  label: "Pending"  },
  { key: "verified", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

const TYPE_TABS: { key: string; label: string }[] = [
  { key: "all",              label: "All Types"    },
  { key: "speed_screenshot", label: "Speed"        },
  { key: "camp_result",      label: "Camp Results" },
];

// ── BulkRejectModal ───────────────────────────────────────────────────────────

function BulkRejectModal({
  count,
  token,
  ids,
  onClose,
  onSuccess,
}: {
  count: number;
  token: string;
  ids: number[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [reason, setReason] = useState<string>(REJECTION_REASONS[0]);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () =>
      adminFetch("/admin/uploads/bulk-reject", token, {
        method: "POST",
        body: JSON.stringify({ ids, reason }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-uploads"] });
      onSuccess();
      onClose();
    },
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-card border border-border overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Bulk Action</p>
            <h3 className="font-display font-bold text-lg text-foreground mt-0.5">
              Reject {count} Upload{count !== 1 ? "s" : ""}
            </h3>
          </div>
          <button onClick={onClose} className="w-7 h-7 rounded-md flex items-center justify-center bg-surface hover:bg-muted transition-colors">
            <X size={14} className="text-muted-foreground" />
          </button>
        </div>
        <div className="px-5 py-4 space-y-2">
          {REJECTION_REASONS.map((r) => (
            <label
              key={r}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl border cursor-pointer transition-all",
                reason === r ? "border-destructive/40 bg-destructive/5" : "border-border bg-surface hover:border-border/80",
              )}
            >
              <div className={cn("w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0", reason === r ? "border-destructive" : "border-muted-foreground/30")}>
                {reason === r && <div className="w-2 h-2 rounded-full bg-destructive" />}
              </div>
              <input type="radio" className="sr-only" checked={reason === r} onChange={() => setReason(r)} />
              <span className="text-sm text-foreground">{r}</span>
            </label>
          ))}
        </div>
        <div className="px-5 py-4 border-t border-border flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-surface transition-colors">
            Cancel
          </button>
          <button
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
            className="flex-1 py-2.5 rounded-xl bg-destructive/90 text-white text-sm font-semibold hover:bg-destructive transition-colors disabled:opacity-50"
          >
            {mutation.isPending ? "Rejecting…" : "Confirm Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── VerifiedTimesSection ──────────────────────────────────────────────────────

function VerifiedTimesSection({ token }: { token: string }) {
  const queryClient = useQueryClient();

  const [athleteSearch, setAthleteSearch] = useState("");
  const [selectedAthlete, setSelectedAthlete] = useState<AdminAthlete | null>(null);
  const [showAthleteList, setShowAthleteList] = useState(false);

  const [metricKey, setMetricKey] = useState("forty");
  const [value, setValue] = useState("");
  const [source, setSource] = useState<string>("freelap");
  const [verifiedAt, setVerifiedAt] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState(false);

  const athletesQuery = useQuery({
    queryKey: ["admin-athletes"],
    queryFn: () => adminFetch<AdminAthlete[]>("/admin/athletes", token),
    staleTime: 60 * 1000,
  });

  const metricsQuery = useQuery({
    queryKey: ["admin-athlete-verified", selectedAthlete?.id],
    queryFn: () =>
      adminFetch<AdminVerifiedMetric[]>(`/admin/athletes/${selectedAthlete!.id}/verified-metrics`, token),
    enabled: selectedAthlete !== null,
    staleTime: 0,
  });

  const addMutation = useMutation({
    mutationFn: (body: object) =>
      adminFetch("/admin/verified-metrics", token, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-athlete-verified", selectedAthlete?.id] });
      setValue("");
      setNotes("");
      setFormError(null);
      setFormSuccess(true);
      setTimeout(() => setFormSuccess(false), 3000);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      adminFetch(`/admin/verified-metrics/${id}`, token, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-athlete-verified", selectedAthlete?.id] });
    },
  });

  const athletes = athletesQuery.data ?? [];
  const filtered = athletes.filter((a) => {
    const q = athleteSearch.toLowerCase();
    return (
      (a.name ?? "").toLowerCase().includes(q) ||
      (a.school ?? "").toLowerCase().includes(q) ||
      (a.username ?? "").toLowerCase().includes(q)
    );
  });

  const selectedMeta = METRICS.find((m) => m.key === metricKey);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!selectedAthlete) return setFormError("Select an athlete first.");
    const num = parseFloat(value);
    if (!value || isNaN(num)) return setFormError("Enter a valid numeric value.");
    addMutation.mutate({
      athleteId: selectedAthlete.id,
      metricKey,
      value: num,
      source,
      verifiedAt,
      notes: notes.trim() || null,
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display font-bold text-xl text-foreground">Verified Times</h2>
        <p className="text-sm text-muted-foreground mt-0.5">Enter coach-verified metric results for any athlete</p>
      </div>

      {/* Step 1: Select athlete */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground font-bold">Step 1 · Select Athlete</p>
          {selectedAthlete && (
            <button
              onClick={() => { setSelectedAthlete(null); setShowAthleteList(false); setAthleteSearch(""); }}
              className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors"
            >
              Change
            </button>
          )}
        </div>
        {selectedAthlete ? (
          <div className="px-4 py-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
              <span className="font-display font-bold text-sm text-primary leading-none">
                {(selectedAthlete.name ?? "?")[0]?.toUpperCase()}
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-sm text-foreground">{selectedAthlete.name ?? "Unknown"}</p>
              <p className="text-[11px] font-mono text-muted-foreground">
                {[selectedAthlete.school, selectedAthlete.position, selectedAthlete.gradClass ? `'${selectedAthlete.gradClass.slice(-2)}` : null]
                  .filter(Boolean).join(" · ")}
              </p>
            </div>
            {selectedAthlete.username && (
              <a
                href={`/athlete/${selectedAthlete.username}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto flex-shrink-0 inline-flex items-center gap-1 text-[10px] font-mono text-primary/70 hover:text-primary transition-colors"
              >
                Profile <ExternalLink size={10} />
              </a>
            )}
            <BadgeCheck size={16} className="text-primary flex-shrink-0" />
          </div>
        ) : (
          <div className="p-3 space-y-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50" />
              <input
                type="text"
                placeholder="Search by name, school, or username…"
                value={athleteSearch}
                onChange={(e) => { setAthleteSearch(e.target.value); setShowAthleteList(true); }}
                onFocus={() => setShowAthleteList(true)}
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition-all"
              />
            </div>
            {showAthleteList && (
              <div className="rounded-lg border border-border overflow-hidden max-h-52 overflow-y-auto">
                {athletesQuery.isLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="w-5 h-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="px-4 py-6 text-center">
                    <p className="text-sm text-muted-foreground">No athletes found</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/50">
                    {filtered.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => { setSelectedAthlete(a); setShowAthleteList(false); }}
                        className="w-full px-4 py-3 flex items-center gap-3 hover:bg-muted/30 transition-colors text-left"
                      >
                        <div className="w-8 h-8 rounded-full bg-surface border border-border flex items-center justify-center flex-shrink-0">
                          <span className="font-bold text-xs text-foreground">{(a.name ?? "?")[0]?.toUpperCase()}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{a.name ?? "—"}</p>
                          <p className="text-[10px] font-mono text-muted-foreground">{[a.school, a.position].filter(Boolean).join(" · ")}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Step 2: Enter metric */}
      <div className={cn("rounded-xl border bg-card overflow-hidden transition-opacity", !selectedAthlete && "opacity-40 pointer-events-none")}>
        <div className="px-4 py-3 border-b border-border/60">
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground font-bold">Step 2 · Enter Verified Result</p>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">Metric</label>
              <div className="relative">
                <select
                  value={metricKey}
                  onChange={(e) => setMetricKey(e.target.value)}
                  className="w-full appearance-none pl-3 pr-8 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition-all"
                >
                  {PERFORMANCE_METRICS.map((m) => (
                    <option key={m.key} value={m.key}>{m.label}</option>
                  ))}
                </select>
                <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
                Value {selectedMeta && <span className="normal-case text-muted-foreground/50">({selectedMeta.unit})</span>}
              </label>
              <input
                type="number"
                step="any"
                placeholder={selectedMeta?.placeholder ?? "0"}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition-all"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">Source</label>
              <div className="relative">
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="w-full appearance-none pl-3 pr-8 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition-all"
                >
                  {VALID_SOURCES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
                <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">Date Verified</label>
              <input
                type="date"
                value={verifiedAt}
                onChange={(e) => setVerifiedAt(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition-all"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
              Notes <span className="normal-case text-muted-foreground/40">(optional)</span>
            </label>
            <textarea
              placeholder="e.g. Regional combine, Lane 3, hand-timed backup"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition-all resize-none"
            />
          </div>
          {formError && (
            <p className="text-xs font-mono text-red-400 px-3 py-2 rounded-lg bg-red-500/5 border border-red-500/20">{formError}</p>
          )}
          {formSuccess && (
            <p className="text-xs font-mono text-primary px-3 py-2 rounded-lg bg-primary/5 border border-primary/20 flex items-center gap-1.5">
              <BadgeCheck size={12} /> Verified result saved successfully
            </p>
          )}
          <button
            type="submit"
            disabled={addMutation.isPending || !selectedAthlete}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-mono font-bold text-[11px] uppercase tracking-wider hover:bg-primary/90 transition-colors disabled:opacity-40"
          >
            {addMutation.isPending
              ? <div className="w-4 h-4 rounded-full border-2 border-primary-foreground border-t-transparent animate-spin" />
              : <Plus size={13} />}
            Save Verified Result
          </button>
        </form>
      </div>

      {/* Step 3: Existing verified metrics */}
      {selectedAthlete && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground font-bold">
              Verification History · {selectedAthlete.name}
            </p>
            {metricsQuery.data && (
              <span className="text-[10px] font-mono text-muted-foreground">
                {metricsQuery.data.length} result{metricsQuery.data.length !== 1 ? "s" : ""}
              </span>
            )}
          </div>
          {metricsQuery.isLoading ? (
            <div className="flex items-center justify-center py-10">
              <div className="w-5 h-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
          ) : !metricsQuery.data || metricsQuery.data.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <BadgeCheck size={24} className="text-muted-foreground/20 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No verified results yet</p>
              <p className="text-xs text-muted-foreground/50 mt-0.5">Use the form above to add the first one</p>
            </div>
          ) : (
            <div className="divide-y divide-border/50">
              {metricsQuery.data.map((vm) => {
                const meta = METRICS.find((m) => m.key === vm.metricKey);
                return (
                  <div key={vm.id} className="px-4 py-3 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {formatValue(vm.metricKey, vm.value)}
                          <span className="text-muted-foreground/50 font-normal text-xs ml-1">{meta?.unit}</span>
                        </p>
                        <span className="inline-flex items-center gap-0.5 text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/30">
                          <BadgeCheck size={8} /> Verified
                        </span>
                      </div>
                      <p className="text-[10px] font-mono text-muted-foreground mt-0.5">
                        {meta?.label ?? vm.metricKey} · {SOURCE_LABELS[vm.source] ?? vm.source} · {formatShortDate(vm.verifiedAt)}
                      </p>
                      {vm.notes && (
                        <p className="text-[10px] font-mono text-muted-foreground/50 mt-0.5 truncate">{vm.notes}</p>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        if (confirm(`Delete verified ${meta?.label ?? vm.metricKey} result?`)) {
                          deleteMutation.mutate(vm.id);
                        }
                      }}
                      disabled={deleteMutation.isPending}
                      className="flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center bg-red-500/5 border border-red-500/15 text-red-400 hover:bg-red-500/15 transition-colors disabled:opacity-40"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main AdminDashboard ───────────────────────────────────────────────────────

export default function AdminDashboard({ signOut }: { signOut: () => Promise<void> }) {
  const { session } = useAuth();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const token = session?.access_token ?? "";

  const [adminTab, setAdminTab] = useState<AdminTab>("uploads");
  const [activeFilter, setActiveFilter] = useState<FilterTab>("pending");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Rejection modal (single)
  const [rejectModalUpload, setRejectModalUpload] = useState<AdminUpload | null>(null);

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkRejectOpen, setBulkRejectOpen] = useState(false);

  const adminCheck = useQuery({
    queryKey: ["admin-check"],
    queryFn: () => adminFetch<{ isAdmin: boolean }>("/admin/check", token),
    enabled: !!token,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const uploadsQuery = useQuery({
    queryKey: ["admin-uploads"],
    queryFn: () => adminFetch<AdminUpload[]>("/admin/uploads", token),
    enabled: adminCheck.data?.isAdmin === true,
    staleTime: 0,
  });

  const uploads = uploadsQuery.data ?? [];

  // Filter uploads
  const filteredByStatus = activeFilter === "all" ? uploads : uploads.filter((u) => u.status === activeFilter);
  const filtered = typeFilter === "all" ? filteredByStatus : filteredByStatus.filter((u) => u.type === typeFilter);

  const counts = {
    all:      uploads.length,
    pending:  uploads.filter((u) => u.status === "pending").length,
    verified: uploads.filter((u) => u.status === "verified").length,
    rejected: uploads.filter((u) => u.status === "rejected").length,
  };

  const isLoading     = adminCheck.isLoading || uploadsQuery.isLoading;
  const isAccessDenied = adminCheck.isError;

  // Reset selection when filter changes
  useEffect(() => { setSelectedIds(new Set()); }, [activeFilter, typeFilter]);

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((u) => u.id)));
    }
  }

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-uploads"] });

  const bulkApproveMutation = useMutation({
    mutationFn: () =>
      adminFetch("/admin/uploads/bulk-approve", token, {
        method: "POST",
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      }),
    onSuccess: () => { invalidate(); setSelectedIds(new Set()); },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: () =>
      adminFetch("/admin/uploads/bulk-delete", token, {
        method: "POST",
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      }),
    onSuccess: () => { invalidate(); setSelectedIds(new Set()); },
  });

  return (
    <div className="flex flex-col min-h-dvh bg-background">
      {/* Lightbox */}
      {lightboxUrl && (
        <Lightbox
          images={[lightboxUrl]}
          startIndex={0}
          onClose={() => setLightboxUrl(null)}
        />
      )}

      {/* Rejection modal (single) */}
      {rejectModalUpload && (
        <RejectModal
          upload={rejectModalUpload}
          token={token}
          onClose={() => setRejectModalUpload(null)}
          onSuccess={() => setRejectModalUpload(null)}
        />
      )}

      {/* Bulk rejection modal */}
      {bulkRejectOpen && (
        <BulkRejectModal
          count={selectedIds.size}
          token={token}
          ids={Array.from(selectedIds)}
          onClose={() => setBulkRejectOpen(false)}
          onSuccess={() => setSelectedIds(new Set())}
        />
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/60">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate("/")} className="w-8 h-8 rounded-md bg-muted flex items-center justify-center hover:bg-muted/80 transition-colors">
              <ArrowLeft className="w-4 h-4 text-muted-foreground" />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center flex-shrink-0">
                <span className="font-display font-bold text-sm text-primary-foreground leading-none">IQ</span>
              </div>
              <div>
                <h1 className="font-display font-bold text-base tracking-wide text-foreground leading-none">
                  Athlete<span className="text-primary">IQ</span>
                </h1>
                <p className="text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground leading-none mt-0.5">Admin Panel</p>
              </div>
            </div>
          </div>
          <button
            onClick={signOut}
            className="text-[10px] font-mono font-semibold uppercase px-2.5 py-1.5 rounded-md bg-surface text-muted-foreground hover:text-foreground hover:bg-muted transition-colors tracking-wider border border-border"
          >
            Log out
          </button>
        </div>
      </header>

      <main className="flex-1 px-4 py-6">
        <div className="max-w-lg mx-auto space-y-5">

          {isLoading && (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
          )}

          {isAccessDenied && !isLoading && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-6 text-center space-y-3">
              <ShieldAlert className="w-10 h-10 text-red-400 mx-auto" />
              <div>
                <p className="font-display font-bold text-foreground">Access Denied</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Your account does not have admin privileges. Ask the app owner to add your email to the{" "}
                  <code className="text-xs font-mono bg-muted px-1 py-0.5 rounded">ADMIN_EMAILS</code>{" "}
                  environment variable.
                </p>
              </div>
              <button
                onClick={() => navigate("/")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-bold uppercase tracking-wider bg-muted text-muted-foreground hover:text-foreground transition-colors border border-border"
              >
                <ArrowLeft className="w-3 h-3" /> Back to app
              </button>
            </div>
          )}

          {adminCheck.data?.isAdmin && !isLoading && (
            <>
              {/* Tab switcher */}
              <div className="flex gap-1.5 p-1 rounded-xl bg-muted/30 border border-border/60">
                <button
                  onClick={() => setAdminTab("uploads")}
                  className={cn(
                    "flex-1 py-2 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider transition-all",
                    adminTab === "uploads" ? "bg-card text-foreground shadow-sm border border-border" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Verification Queue
                  {counts.pending > 0 && (
                    <span className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded bg-amber-500/20 text-amber-400 text-[9px] font-bold">
                      {counts.pending}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setAdminTab("verified")}
                  className={cn(
                    "flex-1 py-2 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider transition-all",
                    adminTab === "verified" ? "bg-card text-foreground shadow-sm border border-border" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Verified Times
                </button>
              </div>

              {/* ── Uploads queue tab ── */}
              {adminTab === "uploads" && (
                <>
                  <div>
                    <h2 className="font-display font-bold text-xl text-foreground">Verification Queue</h2>
                    <p className="text-sm text-muted-foreground mt-0.5">Review and approve athlete performance uploads</p>
                  </div>

                  {/* Status filter chips */}
                  <div className="flex gap-1.5 flex-wrap">
                    {STATUS_TABS.map((tab) => {
                      const count = counts[tab.key];
                      const isActive = activeFilter === tab.key;
                      return (
                        <button
                          key={tab.key}
                          onClick={() => setActiveFilter(tab.key)}
                          className={cn(
                            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider border transition-colors",
                            isActive
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-card text-muted-foreground border-border hover:text-foreground hover:border-border/80",
                          )}
                        >
                          {tab.label}
                          <span className={cn(
                            "inline-flex items-center justify-center w-4 h-4 rounded text-[9px] font-bold",
                            isActive ? "bg-white/20 text-primary-foreground" : "bg-muted text-muted-foreground",
                          )}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Type filter chips */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Filter size={11} className="text-muted-foreground/40 flex-shrink-0" />
                    {TYPE_TABS.map((tab) => (
                      <button
                        key={tab.key}
                        onClick={() => setTypeFilter(tab.key)}
                        className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-semibold uppercase tracking-wider border transition-colors",
                          typeFilter === tab.key
                            ? "bg-foreground/10 text-foreground border-foreground/20"
                            : "bg-transparent text-muted-foreground border-border/50 hover:text-foreground hover:border-border",
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Bulk action bar */}
                  {filtered.length > 0 && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface border border-border/60">
                      <button
                        onClick={toggleSelectAll}
                        className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {selectedIds.size === filtered.length && filtered.length > 0
                          ? <CheckSquare size={14} className="text-primary" />
                          : <Square size={14} />}
                        <span>{selectedIds.size > 0 ? `${selectedIds.size} selected` : "Select all"}</span>
                      </button>
                      {selectedIds.size > 0 && (
                        <div className="ml-auto flex items-center gap-1.5">
                          <button
                            onClick={() => bulkApproveMutation.mutate()}
                            disabled={bulkApproveMutation.isPending}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors disabled:opacity-40"
                          >
                            <Check size={10} /> Approve
                          </button>
                          <button
                            onClick={() => setBulkRejectOpen(true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-colors"
                          >
                            <X size={10} /> Reject
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Delete ${selectedIds.size} uploads permanently?`)) {
                                bulkDeleteMutation.mutate();
                              }
                            }}
                            disabled={bulkDeleteMutation.isPending}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-40"
                          >
                            <Trash2 size={10} /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Upload cards */}
                  {filtered.length === 0 ? (
                    <div className="rounded-xl border border-border/60 bg-card p-10 text-center">
                      <ShieldCheck className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
                      <p className="font-display font-bold text-foreground">
                        {activeFilter === "all" ? "No uploads yet" : `No ${activeFilter} uploads`}
                      </p>
                      <p className="text-sm text-muted-foreground mt-1">
                        {activeFilter === "pending" ? "All uploads have been reviewed." : "Nothing here yet."}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filtered.map((upload) => (
                        <UploadCard
                          key={upload.id}
                          upload={upload}
                          token={token}
                          onMutate={() => {}}
                          onOpenLightbox={(url) => setLightboxUrl(url)}
                          onOpenRejectModal={(u) => setRejectModalUpload(u)}
                          selected={selectedIds.has(upload.id)}
                          onToggleSelect={toggleSelect}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Verified Times tab */}
              {adminTab === "verified" && <VerifiedTimesSection token={token} />}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
