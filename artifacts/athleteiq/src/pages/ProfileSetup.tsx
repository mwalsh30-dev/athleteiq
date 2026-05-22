import { FormEvent, useState } from "react";
import { useUpdateAthlete, getGetAthleteQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const POSITIONS = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "K", "P", "ATH"];
const GRAD_CLASSES = ["2025", "2026", "2027", "2028", "2029", "2030", "2031"];

export default function ProfileSetup() {
  const queryClient = useQueryClient();
  const { mutateAsync: updateAthlete } = useUpdateAthlete();

  const [name, setName] = useState("");
  const [school, setSchool] = useState("");
  const [position, setPosition] = useState("");
  const [gradClass, setGradClass] = useState("");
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
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-5 py-10">
      {/* Branding */}
      <div className="mb-8 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground font-mono mb-1">
          Verified athlete development
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Athlete<span className="text-primary">IQ</span>
        </h1>
      </div>

      {/* Card */}
      <div className="w-full max-w-sm bg-card border border-border rounded-2xl p-7 shadow-lg">
        {/* Header */}
        <div className="mb-6">
          <div className="w-10 h-10 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center mb-3">
            <span className="text-lg">🏈</span>
          </div>
          <h2 className="text-xl font-bold text-foreground leading-tight">
            Welcome — let's build your profile
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            This takes 30 seconds and unlocks your AthleteIQ score and rankings.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Name */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Full Name <span className="text-primary">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Nate Walsh"
              className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition"
            />
          </div>

          {/* School */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              High School
            </label>
            <input
              type="text"
              value={school}
              onChange={(e) => setSchool(e.target.value)}
              placeholder="e.g. Wyoming Seminary Prep"
              className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition"
            />
          </div>

          {/* Position + Grad Class — side by side */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                Position <span className="text-primary">*</span>
              </label>
              <select
                required
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition appearance-none"
              >
                <option value="">Select…</option>
                {POSITIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                Class <span className="text-primary">*</span>
              </label>
              <select
                required
                value={gradClass}
                onChange={(e) => setGradClass(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition appearance-none"
              >
                <option value="">Year…</option>
                {GRAD_CLASSES.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Age */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Age <span className="text-muted-foreground/50 normal-case font-normal">(optional)</span>
            </label>
            <input
              type="number"
              min={13}
              max={19}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="e.g. 16"
              className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition"
            />
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary text-background font-bold py-3 rounded-xl text-sm mt-1 hover:bg-primary/90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Saving…" : "Build my profile →"}
          </button>
        </form>
      </div>
    </div>
  );
}
