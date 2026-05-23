import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useGetAthlete, useUpdateAthlete, getGetAthleteQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { POSITIONS, GRAD_CLASSES, US_STATES } from "@/lib/metrics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import UploadsSection from "@/components/UploadsSection";
import { UserCircle, Save } from "lucide-react";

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

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: "", school: "", position: "", gradClass: "", state: "", age: "" },
  });

  // Destructure reset so the effect dependency is the stable method reference,
  // not the whole `form` object (which changes every render in some RHF versions).
  const { reset } = form;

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

    console.log("[Profile] fetched athlete:", athlete);
    reset(values);
    console.log("[Profile] form state after hydration:", values);
  }, [athlete, reset]);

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
    <div className="px-4 py-5 space-y-5 animate-fade-up" data-testid="profile-page">
      {/* Identity card */}
      <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="absolute inset-0 bg-gradient-to-br from-card to-primary/5 pointer-events-none" />
        <div className="relative p-5 flex items-center gap-4">
          {/* Avatar */}
          <div className="w-20 h-20 rounded-2xl overflow-hidden flex-shrink-0 ring-2 ring-border bg-surface">
            {athlete?.profilePhotoUrl ? (
              <img src={athlete.profilePhotoUrl} alt={athlete.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <UserCircle size={36} className="text-muted-foreground" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-display font-bold text-2xl text-foreground tracking-wide truncate leading-tight">
                {athlete?.name ?? "—"}
              </p>
              {athlete?.verificationTier && athlete.verificationTier !== "self_reported" && athlete.verificationTier !== "photo_verified" && (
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

      {/* Verification Status */}
      {athlete && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-50">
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

      {/* Uploads & Verification */}
      <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-75">
        <div className="px-5 py-4 border-b border-border">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Evidence</p>
          <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Verified Uploads</h2>
        </div>
        <div className="p-5">
          <UploadsSection />
        </div>
      </div>

      {/* Edit Profile Form */}
      <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-100">
        <div className="px-5 py-4 border-b border-border">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Account</p>
          <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Edit Profile</h2>
        </div>

        <div className="p-5">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Full Name</FormLabel>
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
                    <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">School</FormLabel>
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
                  )}
                />

                <FormField
                  control={form.control}
                  name="gradClass"
                  render={({ field }) => (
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
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="state"
                  render={({ field }) => (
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
                  )}
                />

                <FormField
                  control={form.control}
                  name="age"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Age</FormLabel>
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
  );
}
