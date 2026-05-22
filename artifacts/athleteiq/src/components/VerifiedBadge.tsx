import { ShieldCheck } from "lucide-react";

interface Props {
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}

const sizeMap = {
  sm: { icon: 12, text: "text-[9px]", px: "px-1.5 py-0.5", gap: "gap-0.5" },
  md: { icon: 14, text: "text-[10px]", px: "px-2 py-1", gap: "gap-1" },
  lg: { icon: 16, text: "text-xs", px: "px-2.5 py-1", gap: "gap-1.5" },
};

export default function VerifiedBadge({ size = "md", showLabel = true }: Props) {
  const s = sizeMap[size];
  return (
    <span
      className={`inline-flex items-center ${s.gap} ${s.px} rounded-full bg-primary/15 border border-primary/40 text-primary font-semibold font-mono uppercase tracking-wider`}
    >
      <ShieldCheck size={s.icon} strokeWidth={2.5} />
      {showLabel && <span className={s.text}>Verified</span>}
    </span>
  );
}
