import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetUploads,
  useDeleteUpload,
  getGetUploadsQueryKey,
  getGetAthleteQueryKey,
  customFetch,
} from "@workspace/api-client-react";
import { ShieldCheck, Trash2, Upload, ImagePlus, Timer, Trophy, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import PhotoCropModal from "@/components/PhotoCropModal";

type UploadType = "profile_photo" | "speed_screenshot" | "camp_result";

const UPLOAD_CATEGORIES: {
  type: UploadType;
  label: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    type: "profile_photo",
    label: "Profile Photo",
    desc: "A clear photo of you in uniform or athletic gear.",
    icon: <ImagePlus size={18} />,
  },
  {
    type: "speed_screenshot",
    label: "Speed Timing App",
    desc: "Screenshot from VERTEC, Blast Motion, SpeedScore or similar.",
    icon: <Timer size={18} />,
  },
  {
    type: "camp_result",
    label: "Camp / Combine Result",
    desc: "Official result sheet or confirmation from a verified camp.",
    icon: <Trophy size={18} />,
  },
];

function statusColor(status: string) {
  if (status === "verified") return "text-primary bg-primary/10 border-primary/30";
  if (status === "rejected") return "text-red-400 bg-red-500/10 border-red-500/20";
  return "text-yellow-400 bg-yellow-500/10 border-yellow-500/20";
}

function statusLabel(status: string) {
  if (status === "verified") return "Verified";
  if (status === "rejected") return "Rejected";
  return "Under review";
}

export default function UploadsSection() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: uploads = [], isLoading } = useGetUploads();
  const deleteUpload = useDeleteUpload();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeType, setActiveType] = useState<UploadType | null>(null);
  const [uploading, setUploading] = useState(false);

  // Crop modal state — only for profile photos
  const [cropFile, setCropFile] = useState<File | null>(null);

  // Single source of truth for which upload type is in flight.
  // Using a ref instead of state because it is read synchronously in
  // handleFileChange — React's async state batching means `activeType`
  // state may still be null at the point onChange fires on slow devices.
  const pendingTypeRef = useRef<UploadType | null>(null);

  // ── Trigger file picker ───────────────────────────────────────────────
  //
  // IMPORTANT: fileInputRef.current.click() must be called *synchronously*
  // inside the user gesture handler. Wrapping it in setTimeout — even 0 ms —
  // exits the gesture context on mobile Safari, which causes a brief dark
  // flash and silently prevents the file picker from opening.
  function triggerUpload(type: UploadType) {
    pendingTypeRef.current = type;   // store synchronously — reliable in handleFileChange
    setActiveType(type);             // drives spinner UI only
    fileInputRef.current?.click();   // must be synchronous — preserves Safari gesture context
  }

  // ── File input → intercept profile photos for cropping ───────────────
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Always reset the input so the same file can be re-selected if needed
    e.target.value = "";

    // Read type from ref — guaranteed to be the value set in triggerUpload
    // regardless of whether React has flushed the setActiveType update yet.
    const type = pendingTypeRef.current;

    if (!file || !type) {
      console.warn("[UploadsSection] handleFileChange: no file or type", {
        hasFile: !!file,
        type,
      });
      setActiveType(null);
      return;
    }

    console.log("[UploadsSection] File selected:", {
      name: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      uploadType: type,
    });

    if (type === "profile_photo") {
      // Route through crop modal; pendingTypeRef stays set so handleCropConfirm
      // can read it.
      setCropFile(file);
    } else {
      pendingTypeRef.current = null; // consume
      performUpload(file, type);
    }
  }

  // ── Called after crop modal confirms ─────────────────────────────────
  async function handleCropConfirm(blob: Blob) {
    const type = pendingTypeRef.current;
    setCropFile(null);
    pendingTypeRef.current = null;
    if (!type) return;

    const croppedFile = new File([blob], "profile_photo.jpg", { type: "image/jpeg" });
    await performUpload(croppedFile, type);
  }

  function handleCropCancel() {
    setCropFile(null);
    pendingTypeRef.current = null;
    setActiveType(null);
  }

  // ── Core upload logic ─────────────────────────────────────────────────
  async function performUpload(file: File, type: UploadType) {
    setUploading(true);
    console.log("[UploadsSection] Starting upload:", { type, fileName: file.name, size: file.size });

    try {
      // 1. Get signed upload URL + DB record ID
      console.log("[UploadsSection] Requesting signed URL...");
      const { signedUrl, publicUrl, uploadId } = await customFetch<{
        signedUrl: string;
        publicUrl: string;
        uploadId: number;
        storagePath: string;
      }>("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          fileName: file.name,
          contentType: file.type || "image/jpeg",
        }),
      });
      console.log("[UploadsSection] Got signed URL, uploadId:", uploadId, "publicUrl:", publicUrl);

      // 2. PUT file directly to Supabase Storage (signed URL — no auth header)
      console.log("[UploadsSection] Uploading to storage...");
      const uploadRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "image/jpeg" },
        body: file,
      });
      if (!uploadRes.ok) {
        throw new Error(`Storage upload failed: HTTP ${uploadRes.status}`);
      }
      console.log("[UploadsSection] Storage upload OK");

      // 3. If profile photo, set it as the athlete's avatar
      if (type === "profile_photo") {
        const { profilePhotoUrl: newPhotoUrl } = await customFetch<{
          success: boolean;
          profilePhotoUrl: string;
        }>(`/api/uploads/${uploadId}/set-profile-photo`, { method: "POST" });

        // Pre-load the CDN image before clearing the spinner so the browser
        // has it cached — prevents the blank-gap on slow CDN propagation.
        await Promise.race([
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = newPhotoUrl;
          }),
          new Promise<void>((resolve) => setTimeout(resolve, 3000)),
        ]);

        // Instant optimistic cache update — no re-fetch round-trip needed.
        queryClient.setQueryData(
          getGetAthleteQueryKey(),
          (prev: Record<string, unknown> | undefined) =>
            prev ? { ...prev, profilePhotoUrl: newPhotoUrl } : prev,
        );
        void queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
      }

      await queryClient.invalidateQueries({ queryKey: getGetUploadsQueryKey() });

      toast({
        title: type === "profile_photo" ? "Photo updated" : "Upload received",
        description:
          type === "profile_photo"
            ? "Your profile photo has been updated."
            : "Your evidence is under review. Verified badge awarded once approved.",
      });
    } catch (err) {
      console.error("[UploadsSection] Upload failed:", err);
      toast({ title: "Upload failed", description: "Please try again.", variant: "destructive" });
    } finally {
      setUploading(false);
      setActiveType(null);
    }
  }

  // ── Delete upload ─────────────────────────────────────────────────────
  async function handleDelete(id: number) {
    deleteUpload.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetUploadsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
          toast({ title: "Upload removed" });
        },
        onError: () =>
          toast({ title: "Error", description: "Could not delete upload.", variant: "destructive" }),
      },
    );
  }

  const byType = (type: UploadType) => uploads.filter((u) => u.type === type);
  const evidenceUploads = uploads.filter((u) => u.type !== "profile_photo");
  const hasVerifiedEvidence = evidenceUploads.some((u) => u.status === "verified");

  return (
    <>
      {/* Crop modal (renders on top of everything) */}
      {cropFile && (
        <PhotoCropModal
          file={cropFile}
          onConfirm={handleCropConfirm}
          onCancel={handleCropCancel}
        />
      )}

      <div className="space-y-4">
        {/*
         * Single hidden file input shared across all upload categories.
         * accept includes image/heif for iPhone HEIC photos.
         */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Verification status banner */}
        <div
          className={`rounded-xl border p-4 flex items-start gap-3 ${
            hasVerifiedEvidence
              ? "bg-primary/10 border-primary/30"
              : "bg-card border-border"
          }`}
        >
          <ShieldCheck
            size={22}
            className={
              hasVerifiedEvidence
                ? "text-primary flex-shrink-0 mt-0.5"
                : "text-muted-foreground flex-shrink-0 mt-0.5"
            }
          />
          <div>
            <p className="font-semibold text-sm text-foreground">
              {hasVerifiedEvidence ? "Verified Athlete" : "Unverified"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {hasVerifiedEvidence
                ? "At least one result has been independently verified. Your verified badge is active."
                : "Upload speed timing screenshots or camp results to earn your verified badge."}
            </p>
          </div>
        </div>

        {/* Upload categories */}
        {UPLOAD_CATEGORIES.map((cat) => {
          const catUploads = byType(cat.type);
          const isUploading = uploading && activeType === cat.type;

          return (
            <div
              key={cat.type}
              className="rounded-xl bg-card border border-border overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <span className="text-primary">{cat.icon}</span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{cat.label}</p>
                    <p className="text-[11px] text-muted-foreground">{cat.desc}</p>
                  </div>
                </div>
                <button
                  onClick={() => triggerUpload(cat.type)}
                  disabled={isUploading || uploading}
                  className="flex items-center gap-1.5 text-[11px] font-semibold font-mono uppercase tracking-wider px-3 py-1.5 rounded-lg bg-primary/10 text-primary border border-primary/30 hover:bg-primary/20 transition-colors disabled:opacity-50 flex-shrink-0"
                >
                  {isUploading ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Upload size={12} />
                  )}
                  {isUploading ? "Uploading…" : "Upload"}
                </button>
              </div>

              {isLoading ? (
                <div className="p-4 text-xs text-muted-foreground">Loading…</div>
              ) : catUploads.length === 0 ? (
                <div className="p-4 text-xs text-muted-foreground italic">No uploads yet.</div>
              ) : (
                <div className="divide-y divide-border">
                  {catUploads.map((u) => (
                    <div key={u.id} className="flex items-center gap-3 p-3">
                      {cat.type === "profile_photo" ? (
                        <div className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border">
                          <img
                            src={u.publicUrl}
                            alt={cat.label}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <img
                          src={u.publicUrl}
                          alt={cat.label}
                          className="w-12 h-12 rounded-lg object-cover bg-secondary flex-shrink-0"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold font-mono uppercase tracking-wider px-2 py-0.5 rounded-full border ${statusColor(u.status)}`}
                        >
                          {u.status === "verified" && <ShieldCheck size={10} />}
                          {statusLabel(u.status)}
                        </span>
                        <p className="text-[11px] text-muted-foreground mt-1 truncate">
                          {new Date(u.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDelete(u.id)}
                        className="text-muted-foreground hover:text-destructive transition-colors p-1"
                        title="Remove upload"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <p className="text-[10px] text-muted-foreground text-center px-2 pb-1">
          Max file size: 10MB · Accepted formats: JPG, PNG, WEBP, HEIC
        </p>
      </div>
    </>
  );
}
