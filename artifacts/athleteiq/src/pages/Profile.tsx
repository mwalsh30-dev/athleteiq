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
} from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { POSITIONS, GRAD_CLASSES, US_STATES } from "@/lib/metrics";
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
import { UserCircle, Save, Camera, Share2, Globe, Lock, ExternalLink, Users, ChevronRight, Search, UserCheck, Instagram, Twitter, Youtube, Film, Video, ShieldCheck, ArrowRight, BadgeCheck } from "lucide-react";

// ── Social link normalizers ─────────────────────────────────────────────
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

const profileSchema = z.object({
  name: z.string().min(1, "Name is required"),
  school: z.string().optional(),
  position: z.string().optional(),
  gradClass: z.string().optional(),
  state: z.string().optional(),
  age: z.string().optional(),
  instagramUrl: z.string().optional(),
  twitterUrl: z.string().optional(),
  hudlUrl: z.string().optional(),
  youtubeUrl: z.string().optional(),
  highlightUrl: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

// ── Public Profile Card ────────────────────────────────────────────────

function PublicProfileCard({
  athlete,
}: {
  athlete: { username?: string | null; profileVisibility?: string | null } | undefined;
}) {
  const [copied, setCopied] = useState(false);
  const [savingUsername, setSavingUsername] = useState(false);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const [usernameInput, setUsernameInput] = useState(athlete?.username ?? "");
  const [usernameError, setUsernameError] = useState("");
  // locked = saved/display state; editing = user pressed Edit
  const [editingUsername, setEditingUsername] = useState(!athlete?.username);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const username = athlete?.username;
  const isPublic = (athlete?.profileVisibility ?? "public") === "public";

  const profileUrl = username
    ? `${window.location.origin}${import.meta.env.BASE_URL}athlete/${username}`
    : null;

  // Sync input when athlete data loads; if a username already exists, start locked
  useEffect(() => {
    setUsernameInput(athlete?.username ?? "");
    if (athlete?.username) setEditingUsername(false);
  }, [athlete?.username]);

  async function handleSaveUsername() {
    const raw = usernameInput.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (!raw || raw.length < 3) {
      setUsernameError("Username must be at least 3 characters (letters, numbers, _)");
      return;
    }
    if (raw.length > 24) {
      setUsernameError("Username must be 24 characters or less");
      return;
    }
    setUsernameError("");
    setSavingUsername(true);
    try {
      await customFetch("/api/athlete/username", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: raw }),
      });
      queryClient.setQueryData(
        getGetAthleteQueryKey(),
        (prev: Record<string, unknown> | undefined) =>
          prev ? { ...prev, username: raw } : prev,
      );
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
      queryClient.setQueryData(
        getGetAthleteQueryKey(),
        (prev: Record<string, unknown> | undefined) =>
          prev ? { ...prev, profileVisibility: next } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
      toast({
        title: next === "public" ? "Profile is now public" : "Profile set to private",
        description: next === "public" ? "Anyone with your link can view your stats." : "Only you can see your profile.",
      });
    } finally {
      setSavingVisibility(false);
    }
  }

  function handleShare() {
    if (!profileUrl) return;
    if (navigator.share) {
      navigator.share({ title: "My AthleteIQ Profile", url: profileUrl }).catch(() => {});
    } else {
      navigator.clipboard.writeText(profileUrl).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  }

  return (
    <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up">
      <div className="px-5 py-4 border-b border-border flex items-center gap-3">
        <Globe size={15} className="text-primary flex-shrink-0" />
        <div>
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Sharing</p>
          <h2 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight">
            Public Profile
          </h2>
        </div>
        {/* Visibility toggle */}
        <button
          onClick={handleToggleVisibility}
          disabled={savingVisibility}
          className={`ml-auto flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1.5 rounded-lg border transition-all ${
            isPublic
              ? "bg-primary/10 border-primary/25 text-primary hover:bg-primary/15"
              : "bg-surface border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          {savingVisibility ? (
            <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
          ) : isPublic ? (
            <Globe size={11} />
          ) : (
            <Lock size={11} />
          )}
          {isPublic ? "Public" : "Private"}
        </button>
      </div>

      <div className="p-5 space-y-4">
        {/* Username — locked/edit UX */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              Username
            </label>
            {/* Only show Edit pill when a username is saved and we're not already editing */}
            {!editingUsername && username && (
              <button
                onClick={() => setEditingUsername(true)}
                className="text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground hover:text-primary border border-border hover:border-primary/40 rounded-lg px-2 py-0.5 transition-all duration-200"
              >
                Edit
              </button>
            )}
          </div>

          <div className="flex gap-2">
            {/* Input — locked vs editing styles */}
            <div
              className={`flex-1 flex items-center rounded-xl border overflow-hidden transition-all duration-200 ${
                editingUsername
                  ? "border-primary/50 bg-background focus-within:ring-2 focus-within:ring-primary/30 shadow-[0_0_12px_rgba(var(--primary-rgb),0.15)]"
                  : "border-border/50 bg-surface/60"
              }`}
            >
              <span
                className={`pl-3 text-sm font-mono select-none transition-colors duration-200 ${
                  editingUsername ? "text-primary/70" : "text-muted-foreground/40"
                }`}
              >
                @
              </span>
              <input
                type="text"
                value={usernameInput}
                disabled={!editingUsername}
                onChange={(e) => {
                  setUsernameInput(e.target.value);
                  setUsernameError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && handleSaveUsername()}
                placeholder="your_username"
                maxLength={24}
                className={`flex-1 px-2 py-2.5 text-sm bg-transparent outline-none font-mono transition-colors duration-200 ${
                  editingUsername
                    ? "text-foreground placeholder:text-muted-foreground/40"
                    : "text-foreground/60 cursor-default select-none"
                }`}
              />
            </div>

            {/* Save button — only visible while editing */}
            <div
              className={`transition-all duration-200 overflow-hidden flex-shrink-0 ${
                editingUsername ? "w-auto opacity-100" : "w-0 opacity-0 pointer-events-none"
              }`}
            >
              <button
                onClick={handleSaveUsername}
                disabled={savingUsername || !usernameInput.trim()}
                className="h-full px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                {savingUsername ? (
                  <div className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" />
                ) : (
                  "Save"
                )}
              </button>
            </div>
          </div>

          {usernameError && (
            <p className="text-xs text-destructive mt-1.5">{usernameError}</p>
          )}
          {editingUsername && (
            <p className="text-[10px] text-muted-foreground/50 mt-1.5 font-mono">
              Letters, numbers, underscores only · 3–24 characters
            </p>
          )}
        </div>

        {/* Share link */}
        {username && isPublic ? (
          <div className="rounded-xl bg-surface border border-border/50 p-3 space-y-2">
            <p className="text-[10px] font-mono text-muted-foreground/60 break-all">{profileUrl}</p>
            <div className="flex gap-2">
              <button
                onClick={handleShare}
                className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg bg-primary/10 border border-primary/25 text-primary text-xs font-semibold hover:bg-primary/15 transition-colors"
              >
                <Share2 size={13} />
                {copied ? "Copied!" : "Share Profile"}
              </button>
              <a
                href={`${import.meta.env.BASE_URL}athlete/${username}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-surface text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
              >
                <ExternalLink size={13} />
              </a>
            </div>
          </div>
        ) : username && !isPublic ? (
          <div className="rounded-xl bg-surface border border-border/50 p-3 text-center">
            <Lock size={14} className="text-muted-foreground/50 mx-auto mb-1" />
            <p className="text-xs text-muted-foreground/60">
              Your profile is private. Toggle to Public to share it.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-surface border border-border/50 p-3 text-center">
            <p className="text-xs text-muted-foreground/60">
              Set a username above to get your shareable profile link.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Profile() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const { session } = useAuth();
  const token = session?.access_token ?? "";
  const { data: athlete, isLoading } = useGetAthlete();

  const adminCheck = useQuery({
    queryKey: ["admin-check"],
    queryFn: async () => {
      const res = await fetch("/api/admin/check", {
        headers: { Authorization: `Bearer ${token}` },
      });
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
      const res = await fetch("/api/admin/stats", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("failed");
      return res.json() as Promise<{ totalAthletes: number; verifiedAthletes: number; pendingUploads: number }>;
    },
    enabled: adminCheck.data?.isAdmin === true,
    staleTime: 60 * 1000,
  });
  const updateAthlete = useUpdateAthlete();
  const { data: following = [] } = useGetFollowFollowing();
  const { data: followers = [] } = useGetFollowFollowers();
  const { data: incoming = [] } = useGetFollowIncoming();

  // ── Avatar upload state ──────────────────────────────────────────────
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarCropFile, setAvatarCropFile] = useState<File | null>(null);
  // Reset on URL change so a newly uploaded photo always renders
  const [avatarImgError, setAvatarImgError] = useState(false);

  // ── Profile form ─────────────────────────────────────────────────────
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: "", school: "", position: "", gradClass: "", state: "", age: "" },
  });

  const { reset } = form;

  // When profilePhotoUrl changes (new upload landed), clear any prior img error
  useEffect(() => {
    setAvatarImgError(false);
  }, [athlete?.profilePhotoUrl]);

  useEffect(() => {
    if (!athlete) return;
    const values: ProfileFormValues = {
      name: athlete.name ?? "",
      school: athlete.school ?? "",
      position: athlete.position ?? "",
      gradClass: athlete.gradClass ?? "",
      state: athlete.state ?? "",
      age: athlete.age != null ? String(athlete.age) : "",
      instagramUrl: athlete.instagramUrl ?? "",
      twitterUrl: athlete.twitterUrl ?? "",
      hudlUrl: athlete.hudlUrl ?? "",
      youtubeUrl: athlete.youtubeUrl ?? "",
      highlightUrl: athlete.highlightUrl ?? "",
    };
    reset(values);
  }, [athlete, reset]);

  // ── Avatar file selection ────────────────────────────────────────────
  //
  // The avatar is wrapped in a <label htmlFor="avatar-file-input">.
  // This is the most reliable pattern for iOS Safari — the browser natively
  // forwards a label tap to the associated input without needing a
  // programmatic .click() call. No setTimeout, no gesture-context issues.
  function handleAvatarFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // reset so the same file can be re-selected
    if (!file) return;
    console.log("[Profile] Avatar file selected:", {
      name: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });
    setAvatarCropFile(file);
  }

  // ── Called when crop modal confirms ─────────────────────────────────
  async function handleAvatarCropConfirm(blob: Blob) {
    setAvatarCropFile(null);
    setAvatarUploading(true);

    try {
      const croppedFile = new File([blob], "profile_photo.jpg", { type: "image/jpeg" });

      // 1. Get signed upload URL
      const { signedUrl, uploadId } = await customFetch<{
        signedUrl: string;
        publicUrl: string;
        uploadId: number;
        storagePath: string;
      }>("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "profile_photo",
          fileName: "profile_photo.jpg",
          contentType: "image/jpeg",
        }),
      });

      // 2. PUT directly to Supabase Storage
      const uploadRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/jpeg" },
        body: croppedFile,
      });
      if (!uploadRes.ok) {
        throw new Error(`Storage upload failed: HTTP ${uploadRes.status}`);
      }

      // 3. Promote to profile photo — response includes the canonical CDN URL
      const { profilePhotoUrl: newPhotoUrl } = await customFetch<{
        success: boolean;
        profilePhotoUrl: string;
      }>(`/api/uploads/${uploadId}/set-profile-photo`, { method: "POST" });

      // 4. Pre-load the CDN image while the spinner is still visible.
      //    This ensures the browser has the image cached before we clear
      //    the spinner — so the transition is instant with no blank gap.
      //    We cap the wait at 3 s to avoid blocking indefinitely on a slow CDN.
      await Promise.race([
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve(); // don't block on CDN error
          img.src = newPhotoUrl;
        }),
        new Promise<void>((resolve) => setTimeout(resolve, 3000)),
      ]);

      // 5. Update the React Query cache directly for an instant optimistic
      //    render — no round-trip needed. invalidateQueries keeps it fresh.
      queryClient.setQueryData(
        getGetAthleteQueryKey(),
        (prev: Record<string, unknown> | undefined) =>
          prev ? { ...prev, profilePhotoUrl: newPhotoUrl } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });

      toast({ title: "Photo updated", description: "Your profile photo has been updated." });
    } catch (err) {
      console.error("[Profile] Avatar upload error:", err);
      toast({
        title: "Upload failed",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setAvatarUploading(false);
    }
  }

  // ── Profile form submit ──────────────────────────────────────────────
  function onSubmit(values: ProfileFormValues) {
    updateAthlete.mutate(
      {
        data: {
          name: values.name,
          school: values.school || null,
          position: values.position || null,
          gradClass: values.gradClass || null,
          state: values.state || null,
          age: values.age ? parseInt(values.age, 10) : null,
          instagramUrl: normalizeHandle(values.instagramUrl, "https://instagram.com"),
          twitterUrl: normalizeHandle(values.twitterUrl, "https://x.com"),
          hudlUrl: normalizeUrl(values.hudlUrl),
          youtubeUrl: normalizeUrl(values.youtubeUrl),
          highlightUrl: normalizeUrl(values.highlightUrl),
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
          toast({ title: "Profile saved", description: "Your athlete profile has been updated." });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to save profile.", variant: "destructive" });
        },
      },
    );
  }

  if (isLoading) {
    return (
      <div className="px-4 py-5 space-y-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    );
  }

  return (
    <>
      {/* Crop modal — rendered outside the page scroll container so
          position:fixed on body doesn't cause layout shift */}
      {avatarCropFile && (
        <PhotoCropModal
          file={avatarCropFile}
          onConfirm={handleAvatarCropConfirm}
          onCancel={() => setAvatarCropFile(null)}
        />
      )}

      <div className="px-4 py-5 space-y-5 animate-fade-up" data-testid="profile-page">
        {/* Identity card */}
        <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="absolute inset-0 bg-gradient-to-br from-card to-primary/5 pointer-events-none" />
          <div className="relative p-5 flex items-center gap-4">

            {/*
             * Avatar — wrapped in a <label> so the entire circle is a tap
             * target that opens the file picker natively. A <label htmlFor>
             * click is treated as a user gesture on all browsers including
             * iOS Safari, so no programmatic .click() or setTimeout is needed.
             */}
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
                {/* Camera overlay — visible on hover/active */}
                {!avatarUploading && (
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity flex items-center justify-center">
                    <Camera size={18} className="text-white" />
                  </div>
                )}
              </label>
              <p className="text-[9px] font-mono text-muted-foreground/60 tracking-wide select-none">
                Tap to edit
              </p>
            </div>

            {/*
             * Hidden file input for avatar.
             * accept includes image/heif for iPhone HEIC photos.
             * Placed immediately after the label so the DOM association is clear.
             */}
            <input
              id="avatar-file-input"
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              className="hidden"
              onChange={handleAvatarFileChange}
            />

            <div className="min-w-0 flex-1">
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
              <p className="text-sm text-muted-foreground mt-0.5 truncate">
                {athlete?.school || "No school set"}
              </p>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                {athlete?.position && (
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground">
                    {athlete.position}
                  </span>
                )}
                {athlete?.gradClass && (
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground">
                    Class of {athlete.gradClass}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Admin Tools card — visible to admins only */}
        {adminCheck.data?.isAdmin && (
          <button
            type="button"
            onClick={() => navigate("/admin")}
            className="w-full text-left rounded-2xl border border-primary/30 bg-card overflow-hidden card-glow animate-fade-up group transition-all hover:border-primary/50 hover:shadow-[0_0_24px_hsl(75_100%_50%/0.08)]"
          >
            {/* Top accent bar */}
            <div className="h-0.5 w-full bg-gradient-to-r from-primary/60 via-primary to-primary/40" />

            <div className="px-5 py-4">
              {/* Header row */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
                    <ShieldCheck size={14} className="text-primary" />
                  </div>
                  <div>
                    <p className="text-[9px] font-mono uppercase tracking-widest text-primary/70 leading-none">Admin</p>
                    <p className="font-display font-bold text-base text-foreground leading-tight tracking-wide">
                      Admin Tools
                    </p>
                  </div>
                </div>
                <ArrowRight size={16} className="text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
              </div>

              {/* Sub-label */}
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-3">
                Platform Management
              </p>

              {/* Stats grid */}
              <div className="grid grid-cols-3 gap-2">
                {/* Pending */}
                <div className="rounded-xl bg-background/60 border border-border/60 px-3 py-2.5 text-center">
                  <p className={`font-display font-bold text-xl leading-none ${(adminStats.data?.pendingUploads ?? 0) > 0 ? "text-amber-400" : "text-foreground"}`}>
                    {adminStats.isLoading ? "—" : (adminStats.data?.pendingUploads ?? 0)}
                  </p>
                  <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground/50 mt-1 leading-tight">
                    Pending
                  </p>
                </div>

                {/* Total athletes */}
                <div className="rounded-xl bg-background/60 border border-border/60 px-3 py-2.5 text-center">
                  <p className="font-display font-bold text-xl text-foreground leading-none">
                    {adminStats.isLoading ? "—" : (adminStats.data?.totalAthletes ?? 0)}
                  </p>
                  <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground/50 mt-1 leading-tight">
                    Athletes
                  </p>
                </div>

                {/* Verified */}
                <div className="rounded-xl bg-background/60 border border-border/60 px-3 py-2.5 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <p className="font-display font-bold text-xl text-primary leading-none">
                      {adminStats.isLoading ? "—" : (adminStats.data?.verifiedAthletes ?? 0)}
                    </p>
                    <BadgeCheck size={11} className="text-primary flex-shrink-0 mb-0.5" />
                  </div>
                  <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground/50 mt-1 leading-tight">
                    Verified
                  </p>
                </div>
              </div>

              {/* CTA */}
              <div className="mt-3 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-primary/8 border border-primary/20">
                <ShieldCheck size={11} className="text-primary" />
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-primary">
                  Open Admin Dashboard
                </span>
              </div>
            </div>
          </button>
        )}

        {/* Public Profile / Share card */}
        <PublicProfileCard athlete={athlete} />

        {/* Connections */}
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-25">
          <div className="px-5 py-4 border-b border-border flex items-center gap-3">
            <Users size={15} className="text-primary flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Social</p>
              <h2 className="font-display font-bold text-lg text-foreground tracking-wide leading-tight">
                Connections
              </h2>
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

          <div className="p-5 space-y-4">
            {/* Stats row */}
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => navigate("/friends")}
                className="flex flex-col items-center gap-1 p-4 rounded-xl bg-surface border border-border hover:border-primary/30 hover:bg-primary/5 transition-all"
              >
                <span className="font-display font-bold text-2xl text-foreground tracking-wide">
                  {following.length}
                </span>
                <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                  <UserCheck size={11} />
                  Following
                </span>
              </button>
              <button
                onClick={() => navigate("/friends")}
                className="flex flex-col items-center gap-1 p-4 rounded-xl bg-surface border border-border hover:border-primary/30 hover:bg-primary/5 transition-all"
              >
                <span className="font-display font-bold text-2xl text-foreground tracking-wide">
                  {followers.length}
                </span>
                <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                  <Users size={11} />
                  Followers
                </span>
              </button>
            </div>

            {/* CTAs */}
            <div className="space-y-2">
              <button
                onClick={() => navigate("/friends")}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <Search size={15} />
                  Find Athletes
                </span>
                <ChevronRight size={16} />
              </button>
              <button
                onClick={() => navigate("/friends")}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-surface border border-border text-foreground hover:border-primary/30 hover:bg-primary/5 transition-all"
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <Users size={15} />
                  View All Connections
                </span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Verification Status */}
        {athlete && (
          <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-50">
            <div className="px-5 py-4 border-b border-border">
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Status</p>
              <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                Verification Status
              </h2>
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

        {/* Uploads & Verification */}
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-75">
          <div className="px-5 py-4 border-b border-border">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Evidence</p>
            <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
              Verified Uploads
            </h2>
          </div>
          <div className="p-5">
            <UploadsSection />
          </div>
        </div>

        {/* Edit Profile Form */}
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-100">
          <div className="px-5 py-4 border-b border-border">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Account</p>
            <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
              Edit Profile
            </h2>
          </div>

          <div className="p-5">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                        Full Name
                      </FormLabel>
                      <FormControl>
                        <Input
                          data-testid="input-name"
                          placeholder="Your name"
                          {...field}
                          className="bg-background border-border rounded-xl focus-visible:ring-primary/30"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="school"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                        School
                      </FormLabel>
                      <FormControl>
                        <Input
                          data-testid="input-school"
                          placeholder="Your high school or program"
                          {...field}
                          className="bg-background border-border rounded-xl focus-visible:ring-primary/30"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="position"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                          Position
                        </FormLabel>
                        <Select value={field.value || ""} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger
                              data-testid="select-position"
                              className="bg-background border-border rounded-xl"
                            >
                              <SelectValue placeholder="Select" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {POSITIONS.map((p) => (
                              <SelectItem key={p} value={p}>
                                {p}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="gradClass"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                          Grad Class
                        </FormLabel>
                        <Select value={field.value || ""} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger
                              data-testid="select-grad-class"
                              className="bg-background border-border rounded-xl"
                            >
                              <SelectValue placeholder="Year" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {GRAD_CLASSES.map((c) => (
                              <SelectItem key={c} value={c}>
                                {c}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="state"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                          State
                        </FormLabel>
                        <Select value={field.value || ""} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger
                              data-testid="select-state"
                              className="bg-background border-border rounded-xl"
                            >
                              <SelectValue placeholder="State" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {US_STATES.map((s) => (
                              <SelectItem key={s} value={s}>
                                {s}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="age"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                          Age
                        </FormLabel>
                        <FormControl>
                          <Input
                            data-testid="input-age"
                            inputMode="numeric"
                            placeholder="Your age"
                            {...field}
                            className="bg-background border-border rounded-xl focus-visible:ring-primary/30"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* ── Social & Media Links ─────────────────────────── */}
                <div className="pt-3 border-t border-border/50 space-y-3">
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                    <ExternalLink size={10} />
                    Social & Media Links
                  </p>

                  {/* Hudl — recruiting priority */}
                  <FormField
                    control={form.control}
                    name="hudlUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                          <Film size={10} className="text-primary" />
                          Hudl
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="https://hudl.com/video/..."
                            {...field}
                            className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Highlight Film */}
                  <FormField
                    control={form.control}
                    name="highlightUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                          <Video size={10} className="text-primary" />
                          Highlight Film
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="https://..."
                            {...field}
                            className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-2 gap-3">
                    {/* Instagram */}
                    <FormField
                      control={form.control}
                      name="instagramUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                            <Instagram size={10} />
                            Instagram
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="@username"
                              {...field}
                              className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* X / Twitter */}
                    <FormField
                      control={form.control}
                      name="twitterUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                            <Twitter size={10} />
                            X / Twitter
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="@username"
                              {...field}
                              className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  {/* YouTube */}
                  <FormField
                    control={form.control}
                    name="youtubeUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                          <Youtube size={10} />
                          YouTube
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="https://youtube.com/..."
                            {...field}
                            className="bg-background border-border rounded-xl focus-visible:ring-primary/30 font-mono text-xs"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <Button
                  type="submit"
                  data-testid="button-save-profile"
                  className="w-full rounded-xl h-12 font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/20 flex items-center gap-2"
                  disabled={updateAthlete.isPending}
                >
                  {updateAthlete.isPending ? (
                    <div className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" />
                  ) : (
                    <Save size={16} />
                  )}
                  {updateAthlete.isPending ? "Saving..." : "Save Profile"}
                </Button>

              </form>
            </Form>
          </div>
        </div>
      </div>
    </>
  );
}
