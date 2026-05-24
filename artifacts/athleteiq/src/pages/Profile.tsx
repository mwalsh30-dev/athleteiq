import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useGetAthlete,
  useUpdateAthlete,
  getGetAthleteQueryKey,
  customFetch,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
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
import { UserCircle, Save, Camera } from "lucide-react";

const profileSchema = z.object({
  name: z.string().min(1, "Name is required"),
  school: z.string().optional(),
  position: z.string().optional(),
  gradClass: z.string().optional(),
  state: z.string().optional(),
  age: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export default function Profile() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: athlete, isLoading } = useGetAthlete();
  const updateAthlete = useUpdateAthlete();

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
            <label
              htmlFor="avatar-file-input"
              className="relative w-20 h-20 rounded-2xl overflow-hidden flex-shrink-0 ring-2 ring-border bg-surface cursor-pointer group block"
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
                  className="w-full h-full object-cover"
                  onError={() => setAvatarImgError(true)}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <UserCircle size={36} className="text-muted-foreground" />
                </div>
              )}
              {/* Camera overlay — visible on hover/active */}
              {!avatarUploading && (
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera size={20} className="text-white" />
                </div>
              )}
            </label>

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
              {/* Tap-hint — only shown when no photo is set */}
              {!athlete?.profilePhotoUrl && !avatarUploading && (
                <p className="text-[10px] text-muted-foreground/50 mt-2 font-mono">
                  Tap photo to upload
                </p>
              )}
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
