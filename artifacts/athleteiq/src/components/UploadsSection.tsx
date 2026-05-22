import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetUploads,
  useDeleteUpload,
  getGetUploadsQueryKey,
  getGetAthleteQueryKey,
} from "@workspace/api-client-react";
import { supabase } from "@/lib/supabase";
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
  const pendingUploadTypeRef = useRef<UploadType | null>(null);

  // ── File input → intercept profile photos for cropping ───────────
  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !activeType) return;
    e.target.value = "";

    if (activeType === "profile_photo") {
      // Show crop modal instead of uploading directly
      pendingUploadTypeRef.current = activeType;
      setCropFile(file);
      // Keep activeType so the upload button shows spinner during crop
    } else {
      await performUpload(file, activeType);
    }
  }

  // ── Called after crop modal confirms ─────────────────────────────
  async function handleCropConfirm(blob: Blob) {
    const type = pendingUploadTypeRef.current;
    setCropFile(null);
    pendingUploadTypeRef.current = null;
    if (!type) return;

    // Wrap blob as a File so the upload function works
    const croppedFile = new File([blob], "profile_photo.jpg", { type: "image/jpeg" });
    await performUpload(croppedFile, type);
  }

  function handleCropCancel() {
    setCropFile(null);
    pendingUploadTypeRef.current = null;
    setActiveType(null);
  }

  // ── Core upload logic ─────────────────────────────────────────────
  async function performUpload(file: File, type: UploadType) {
    setUploading(true);
    try {
      const session = (await supabase.auth.getSession()).data.session;

      // 1. Get signed upload URL + DB record ID
      const res = await fetch("/api/uploads", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({
          type,
          fileName: file.name,
          contentType: file.type || "image/jpeg",
        }),
      });
      if (!res.ok) throw new Error("Failed to get upload URL");
      const { signedUrl, publicUrl, uploadId } = await res.json();

      // 2. PUT file directly to Supabase Storage
      const uploadRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "image/jpeg" },
        body: file,
      });
      if (!uploadRes.ok) throw new Error("Storage upload failed");

      // 3. If profile photo, set it as the athlete's avatar
      if (type === "profile_photo") {
        await fetch(`/api/uploads/${uploadId}/set-profile-photo`, {
          method: "POST",
          headers: { Authorization: `Bearer ${session?.access_token}` },
        });
        await queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
      }

      await queryClient.invalidateQueries({ queryKey: getGetUploadsQueryKey() });

      toast({
        title: type === "profile_photo" ? "Photo updated" : "Upload received",
        description:
          type === "profile_photo"
            ? "Your profile photo has been updated."
            : "Your evidence is under review. Verified badge awarded once approved.",
      });
    } catch {
      toast({ title: "Upload failed", description: "Please try again.", variant: "destructive" });
    } finally {
      setUploading(false);
      setActiveType(null);
    }
  }

  // ── Trigger file picker ───────────────────────────────────────────
  function triggerUpload(type: UploadType) {
    setActiveType(type);
    setTimeout(() => fileInputRef.current?.click(), 50);
  }

  // ── Delete upload ─────────────────────────────────────────────────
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
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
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
                  disabled={isUploading}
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
