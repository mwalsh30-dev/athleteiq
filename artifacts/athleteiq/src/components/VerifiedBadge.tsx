import { User, Camera, Clock, ShieldCheck, Award, ChevronRight } from "lucide-react";

export type VerificationTier =
  | "self_reported"
  | "photo_verified"
  | "performance_pending"
  | "verified_athlete"
  | "elite_verified";

export const TIER_ORDER: VerificationTier[] = [
  "self_reported",
  "photo_verified",
  "performance_pending",
  "verified_athlete",
  "elite_verified",
];

type TierConfig = {
  label: string;
  description: string;
  nextStep: string | null;
  Icon: React.ElementType;
  badge: string;
  barFill: string;
};

const TIER_CONFIG: Record<VerificationTier, TierConfig> = {
  self_reported: {
    label: "Self Reported",
    description: "Athlete-entered data with no third-party verification.",
    nextStep: "Submit a timing screenshot or camp result to start the verification process.",
    Icon: User,
    badge: "bg-zinc-800/60 border-zinc-700/50 text-zinc-500",
    barFill: "bg-zinc-600",
  },
  photo_verified: {
    label: "Photo Verified",
    description: "Profile photo confirmed. Performance data is self-reported.",
    nextStep: "Submit a timing screenshot or camp result to start the verification process.",
    Icon: Camera,
    badge: "bg-sky-500/10 border-sky-500/30 text-sky-400",
    barFill: "bg-sky-500",
  },
  performance_pending: {
    label: "Performance Pending",
    description: "Performance evidence submitted and under review by the AthleteIQ team.",
    nextStep: "Hang tight — verification typically completes within 24–48 hours.",
    Icon: Clock,
    badge: "bg-amber-500/10 border-amber-500/30 text-amber-400",
    barFill: "bg-amber-500",
  },
  verified_athlete: {
    label: "Verified Athlete",
    description: "Performance independently verified. Trusted by college coaches.",
    nextStep: "Submit a second evidence type (timing + camp result) to reach Elite Verified.",
    Icon: ShieldCheck,
    badge: "bg-primary/15 border-primary/35 text-primary",
    barFill: "bg-primary",
  },
  elite_verified: {
    label: "Elite Verified",
    description: "Multi-discipline verification across speed and performance events. Top-tier recruiting profile.",
    nextStep: null,
    Icon: Award,
    badge: "bg-purple-500/10 border-purple-400/35 text-purple-400",
    barFill: "bg-purple-500",
  },
};

const SIZE_MAP = {
  sm: { icon: 11, text: "text-[9px]", px: "px-1.5 py-0.5", gap: "gap-1" },
  md: { icon: 13, text: "text-[10px]", px: "px-2 py-0.5", gap: "gap-1.5" },
  lg: { icon: 15, text: "text-[11px]", px: "px-2.5 py-1", gap: "gap-1.5" },
};

interface Props {
  tier: VerificationTier;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  showDescription?: boolean;
}

export default function VerifiedBadge({
  tier,
  size = "md",
  showLabel = true,
  showDescription = false,
}: Props) {
  const config = TIER_CONFIG[tier];
  const s = SIZE_MAP[size];
  const { Icon } = config;
  const currentIdx = TIER_ORDER.indexOf(tier);

  return (
    <div>
      <span
        className={`inline-flex items-center ${s.gap} ${s.px} rounded-full border font-semibold font-mono uppercase tracking-wider ${config.badge}`}
      >
        <Icon size={s.icon} strokeWidth={2} />
        {showLabel && <span className={s.text}>{config.label}</span>}
      </span>

      {showDescription && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground leading-relaxed">
            {config.description}
          </p>

          {config.nextStep && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-surface/60 border border-border/60">
              <ChevronRight
                size={12}
                className="text-muted-foreground/60 mt-0.5 flex-shrink-0"
              />
              <p className="text-xs text-muted-foreground/80 leading-relaxed">
                {config.nextStep}
              </p>
            </div>
          )}

          {/* Tier progress ladder */}
          <div className="space-y-1.5 pt-1">
            <div className="flex gap-1.5">
              {TIER_ORDER.map((t, i) => (
                <div
                  key={t}
                  className={`flex-1 h-1.5 rounded-full transition-all ${
                    i < currentIdx
                      ? "bg-primary/50"
                      : i === currentIdx
                        ? config.barFill
                        : "bg-border"
                  }`}
                />
              ))}
            </div>
            <div className="flex justify-between px-0.5">
              <span className="text-[8px] font-mono text-muted-foreground/40 uppercase tracking-wide">
                Self Reported
              </span>
              <span className="text-[8px] font-mono text-muted-foreground/40 uppercase tracking-wide">
                Elite Verified
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
