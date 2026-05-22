import { FormEvent, useState } from "react";
import { useUpdateAthlete, getGetAthleteQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

import { POSITIONS, GRAD_CLASSES, US_STATES } from "@/lib/metrics";

const STEPS = ["Who are you?", "Your position", "Done"];

export default function ProfileSetup() {
  const queryClient = useQueryClient();
  const { mutateAsync: updateAthlete } = useUpdateAthlete();

  const [name, setName] = useState("");
  const [school, setSchool] = useState("");
  const [position, setPosition] = useState("");
  const [gradClass, setGradClass] = useState("");
  const [state, setState] = useState("");
  const [age, setAge] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setError("Please enter your name."); return; }
    if (!position) { setError("Please select your position."); return; }
    if (!gradClass) { setError("Please select your graduation class."); return; }
    setError(null);
    setLoading(true);
    try {
      await updateAthlete({
        data: {
          name: name.trim(),
          school: school.trim() || null,
          position,
          gradClass,
          state: state || null,
          age: age ? Number(age) : null,
        },
      });
      await queryClient.invalidateQueries({ queryKey: getGetAthleteQueryKey() });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-5 py-10 relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />

      {/* Logo */}
      <div className="mb-8 text-center animate-fade-up">
        <div className="inline-flex items-center gap-2.5 mb-5">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
            <span className="font-display font-bold text-lg text-primary-foreground leading-none">IQ</span>
          </div>
          <h1 className="font-display font-bold text-3xl tracking-wide text-foreground">
            Athlete<span className="text-primary">IQ</span>
          </h1>
        </div>
        <h2 className="text-xl font-bold text-foreground">Build your profile</h2>
        <p className="text-sm text-muted-foreground mt-1">30 seconds · unlocks your AthleteIQ score and rankings</p>
      </div>

      {/* Progress dots */}
      <div className="flex items-center gap-2 mb-6 animate-fade-up delay-50">
        {STEPS.map((_, i) => (
          <div
            key={i}
            className={`h-1 rounded-full transition-all duration-300 ${
              i === 0 ? "w-8 bg-primary" : "w-4 bg-border"
            }`}
          />
        ))}
      </div>

      {/* Card */}
      <div className="w-full max-w-sm animate-fade-up delay-100">
        <div className="bg-card border border-border rounded-2xl p-7 card-glow">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {/* Name */}
            <div>
              <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Full Name <span className="text-primary">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Nate Walsh"
                className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
              />
            </div>

            {/* School */}
            <div>
              <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                High School
              </label>
              <input
                type="text"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="e.g. Wyoming Seminary Prep"
                className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
              />
            </div>

            {/* Position + Class */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Position <span className="text-primary">*</span>
                </label>
                <select
                  required
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all appearance-none"
                >
                  <option value="">Select…</option>
                  {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Class <span className="text-primary">*</span>
                </label>
                <select
                  required
                  value={gradClass}
                  onChange={(e) => setGradClass(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all appearance-none"
                >
                  <option value="">Year…</option>
                  {GRAD_CLASSES.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>

            {/* State + Age */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  State
                </label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all appearance-none"
                >
                  <option value="">State…</option>
                  {US_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Age <span className="text-muted-foreground/40 normal-case font-normal text-[10px]">(optional)</span>
                </label>
                <input
                  type="number"
                  min={13}
                  max={19}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g. 16"
                  className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                />
              </div>
            </div>

            {error && (
              <div className="text-xs text-red-400 bg-red-500/8 border border-red-500/20 rounded-xl px-4 py-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 flex-shrink-0" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary text-primary-foreground font-bold py-3.5 rounded-xl text-sm mt-1 hover:bg-primary/90 active:scale-[0.98] transition-all duration-150 disabled:opacity-50 shadow-lg shadow-primary/20"
            >
              {loading ? "Saving…" : "Let's go →"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
