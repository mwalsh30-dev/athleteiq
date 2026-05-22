import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useGetAthlete, useUpdateAthlete, getGetAthleteQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { POSITIONS, GRAD_CLASSES } from "@/lib/metrics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle, Circle } from "lucide-react";

const profileSchema = z.object({
  name: z.string().min(1, "Name is required"),
  school: z.string().optional(),
  position: z.string().optional(),
  gradClass: z.string().optional(),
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
    defaultValues: {
      name: "",
      school: "",
      position: "",
      gradClass: "",
      age: "",
    },
  });

  useEffect(() => {
    if (athlete) {
      form.reset({
        name: athlete.name ?? "",
        school: athlete.school ?? "",
        position: athlete.position ?? "",
        gradClass: athlete.gradClass ?? "",
        age: athlete.age != null ? String(athlete.age) : "",
      });
    }
  }, [athlete, form]);

  function onSubmit(values: ProfileFormValues) {
    updateAthlete.mutate(
      {
        data: {
          name: values.name,
          school: values.school || null,
          position: values.position || null,
          gradClass: values.gradClass || null,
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
      }
    );
  }

  if (isLoading) {
    return (
      <div className="px-4 py-5 space-y-4">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="px-4 py-5 space-y-5" data-testid="profile-page">
      {/* Verification status */}
      <div className={`rounded-xl border p-4 flex items-center gap-3 ${athlete?.verified ? "bg-primary/10 border-primary/30" : "bg-card border-border"}`}>
        {athlete?.verified
          ? <CheckCircle size={24} className="text-primary flex-shrink-0" />
          : <Circle size={24} className="text-muted-foreground flex-shrink-0" />
        }
        <div>
          <p className="font-semibold text-sm text-foreground">
            {athlete?.verified ? "Verified Athlete" : "Unverified"}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {athlete?.verified
              ? "Your results have been independently verified."
              : "Upload proof of your testing results to get verified status."}
          </p>
        </div>
      </div>

      {/* Profile Form */}
      <div className="rounded-xl bg-card border border-border p-4">
        <div className="mb-4">
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Athlete</p>
          <h2 className="text-xl font-bold text-foreground mt-0.5">Edit Profile</h2>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Full Name</FormLabel>
                  <FormControl>
                    <Input
                      data-testid="input-name"
                      placeholder="Your name"
                      {...field}
                      className="bg-background"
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
                  <FormLabel className="text-xs font-mono uppercase tracking-wider text-muted-foreground">School</FormLabel>
                  <FormControl>
                    <Input
                      data-testid="input-school"
                      placeholder="Your high school or program"
                      {...field}
                      className="bg-background"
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
                    <FormLabel className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Position</FormLabel>
                    <Select
                      value={field.value || ""}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="select-position" className="bg-background border-border">
                          <SelectValue placeholder="Select" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {POSITIONS.map((p) => (
                          <SelectItem key={p} value={p}>{p}</SelectItem>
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
                    <FormLabel className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Grad Class</FormLabel>
                    <Select
                      value={field.value || ""}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="select-grad-class" className="bg-background border-border">
                          <SelectValue placeholder="Select" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {GRAD_CLASSES.map((c) => (
                          <SelectItem key={c} value={c}>{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="age"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Age</FormLabel>
                  <FormControl>
                    <Input
                      data-testid="input-age"
                      inputMode="numeric"
                      placeholder="Your age"
                      {...field}
                      className="bg-background"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button
              type="submit"
              data-testid="button-save-profile"
              className="w-full bg-primary text-primary-foreground font-bold hover:bg-primary/90"
              disabled={updateAthlete.isPending}
            >
              {updateAthlete.isPending ? "Saving..." : "Save Profile"}
            </Button>
          </form>
        </Form>
      </div>
    </div>
  );
}
