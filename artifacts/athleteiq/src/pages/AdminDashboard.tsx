import { useState } from "react";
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
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocation } from "wouter";

type UploadStatus = "pending" | "verified" | "rejected";
type UploadType = "profile_photo" | "speed_screenshot" | "camp_result";
type FilterTab = "all" | UploadStatus;

interface AdminUpload {
  id: number;
  athleteId: number;
  athleteName: string;
  type: UploadType;
  publicUrl: string;
  status: UploadStatus;
  createdAt: string;
}

const TYPE_LABELS: Record<UploadType, string> = {
  profile_photo: "Profile Photo",
  speed_screenshot: "Speed Screenshot",
  camp_result: "Camp Result",
};

const TYPE_COLORS: Record<UploadType, string> = {
  profile_photo: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  speed_screenshot: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  camp_result: "bg-amber-500/10 text-amber-400 border-amber-500/20",
};

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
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

function StatusBadge({ status }: { status: UploadStatus }) {
  const config = {
    pending: {
      icon: Clock,
      label: "Pending",
      className: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    verified: {
      icon: ShieldCheck,
      label: "Approved",
      className: "bg-primary/10 text-primary border-primary/20",
    },
    rejected: {
      icon: XCircle,
      label: "Rejected",
      className: "bg-red-500/10 text-red-400 border-red-500/20",
    },
  }[status];

  const Icon = config.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-widest",
        config.className,
      )}
    >
      <Icon className="w-3 h-3" />
      {config.label}
    </span>
  );
}

function UploadCard({
  upload,
  token,
  onMutate,
}: {
  upload: AdminUpload;
  token: string;
  onMutate: () => void;
}) {
  const queryClient = useQueryClient();
  const [imgError, setImgError] = useState(false);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-uploads"] });
    onMutate();
  };

  const approveMutation = useMutation({
    mutationFn: () =>
      adminFetch(`/admin/uploads/${upload.id}/approve`, token, { method: "POST" }),
    onSuccess: invalidate,
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      adminFetch(`/admin/uploads/${upload.id}/reject`, token, { method: "POST" }),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      adminFetch(`/admin/uploads/${upload.id}`, token, { method: "DELETE" }),
    onSuccess: invalidate,
  });

  const isBusy =
    approveMutation.isPending || rejectMutation.isPending || deleteMutation.isPending;

  return (
    <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex gap-0">
        {/* Image preview */}
        <div className="w-24 sm:w-32 shrink-0 bg-muted/30 flex items-center justify-center overflow-hidden">
          {imgError || !upload.publicUrl ? (
            <div className="flex flex-col items-center gap-1 p-3 text-muted-foreground/40">
              <ImageOff className="w-6 h-6" />
              <span className="text-[9px] font-mono uppercase tracking-wider">No image</span>
            </div>
          ) : (
            <img
              src={upload.publicUrl}
              alt={`${upload.athleteName} upload`}
              className="w-full h-full object-cover"
              style={{ minHeight: "96px" }}
              onError={() => setImgError(true)}
            />
          )}
        </div>

        {/* Info + actions */}
        <div className="flex-1 min-w-0 p-3 flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-foreground truncate">
                {upload.athleteName}
              </p>
              <span
                className={cn(
                  "inline-block mt-0.5 px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold uppercase tracking-wider",
                  TYPE_COLORS[upload.type],
                )}
              >
                {TYPE_LABELS[upload.type]}
              </span>
            </div>
            <StatusBadge status={upload.status} />
          </div>

          <p className="text-[10px] font-mono text-muted-foreground">
            {formatDate(upload.createdAt)}
          </p>

          {/* Action buttons */}
          <div className="flex items-center gap-1.5 flex-wrap mt-auto">
            {upload.status !== "verified" && (
              <button
                onClick={() => approveMutation.mutate()}
                disabled={isBusy}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors disabled:opacity-40"
              >
                <Check className="w-3 h-3" />
                Approve
              </button>
            )}
            {upload.status !== "rejected" && (
              <button
                onClick={() => rejectMutation.mutate()}
                disabled={isBusy}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-colors disabled:opacity-40"
              >
                <X className="w-3 h-3" />
                Reject
              </button>
            )}
            <button
              onClick={() => {
                if (confirm("Delete this upload permanently?")) deleteMutation.mutate();
              }}
              disabled={isBusy}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-40"
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "verified", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

export default function AdminDashboard({ signOut }: { signOut: () => Promise<void> }) {
  const { session } = useAuth();
  const [, navigate] = useLocation();
  const [activeFilter, setActiveFilter] = useState<FilterTab>("pending");
  const token = session?.access_token ?? "";

  // Check admin access
  const adminCheck = useQuery({
    queryKey: ["admin-check"],
    queryFn: () => adminFetch<{ isAdmin: boolean }>("/admin/check", token),
    enabled: !!token,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  // Load all uploads
  const uploadsQuery = useQuery({
    queryKey: ["admin-uploads"],
    queryFn: () => adminFetch<AdminUpload[]>("/admin/uploads", token),
    enabled: adminCheck.data?.isAdmin === true,
    staleTime: 0,
  });

  const uploads = uploadsQuery.data ?? [];

  // Count per status
  const counts = {
    all: uploads.length,
    pending: uploads.filter((u) => u.status === "pending").length,
    verified: uploads.filter((u) => u.status === "verified").length,
    rejected: uploads.filter((u) => u.status === "rejected").length,
  };

  const filtered =
    activeFilter === "all" ? uploads : uploads.filter((u) => u.status === activeFilter);

  const isLoading = adminCheck.isLoading || uploadsQuery.isLoading;
  const isAccessDenied = adminCheck.isError;

  return (
    <div className="flex flex-col min-h-dvh bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/60">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/")}
              className="w-8 h-8 rounded-md bg-muted flex items-center justify-center hover:bg-muted/80 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-muted-foreground" />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center flex-shrink-0">
                <span className="font-display font-bold text-sm text-primary-foreground leading-none">
                  IQ
                </span>
              </div>
              <div>
                <h1 className="font-display font-bold text-base tracking-wide text-foreground leading-none">
                  Athlete<span className="text-primary">IQ</span>
                </h1>
                <p className="text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground leading-none mt-0.5">
                  Admin Panel
                </p>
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
          {/* Page title */}
          <div>
            <h2 className="font-display font-bold text-xl text-foreground">
              Verification Queue
            </h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Review and approve athlete performance uploads
            </p>
          </div>

          {/* Loading */}
          {isLoading && (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
          )}

          {/* Access denied */}
          {isAccessDenied && !isLoading && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-6 text-center space-y-3">
              <ShieldAlert className="w-10 h-10 text-red-400 mx-auto" />
              <div>
                <p className="font-display font-bold text-foreground">Access Denied</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Your account does not have admin privileges. Ask the app owner to add your
                  email to the{" "}
                  <code className="text-xs font-mono bg-muted px-1 py-0.5 rounded">
                    ADMIN_EMAILS
                  </code>{" "}
                  environment variable.
                </p>
              </div>
              <button
                onClick={() => navigate("/")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-bold uppercase tracking-wider bg-muted text-muted-foreground hover:text-foreground transition-colors border border-border"
              >
                <ArrowLeft className="w-3 h-3" />
                Back to app
              </button>
            </div>
          )}

          {/* Content */}
          {adminCheck.data?.isAdmin && !isLoading && (
            <>
              {/* Filter tabs */}
              <div className="flex gap-1.5 flex-wrap">
                {FILTER_TABS.map((tab) => {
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
                      <span
                        className={cn(
                          "inline-flex items-center justify-center w-4 h-4 rounded text-[9px] font-bold",
                          isActive
                            ? "bg-white/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Upload cards */}
              {filtered.length === 0 ? (
                <div className="rounded-xl border border-border/60 bg-card p-10 text-center">
                  <ShieldCheck className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="font-display font-bold text-foreground">
                    {activeFilter === "all" ? "No uploads yet" : `No ${activeFilter} uploads`}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {activeFilter === "pending"
                      ? "All uploads have been reviewed."
                      : "Nothing here yet."}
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
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
