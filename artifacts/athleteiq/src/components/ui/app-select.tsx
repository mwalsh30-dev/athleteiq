/**
 * AppSelect — always renders a native <select> element.
 *
 * On iOS and Android this triggers the platform's native picker UI
 * (scroll wheel on iOS, spinner on Android), giving a consistent,
 * app-like experience across all devices.
 *
 * Accepts options as plain strings or {value, label} objects.
 */

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

interface AppSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[] | readonly string[];
  placeholder?: string;
  className?: string;
  compact?: boolean;
  "data-testid"?: string;
}

function toOptions(options: SelectOption[] | readonly string[]): SelectOption[] {
  return (options as (SelectOption | string)[]).map((o) =>
    typeof o === "string" ? { value: o, label: o } : o,
  );
}

export function AppSelect({
  value,
  onChange,
  options,
  placeholder,
  className,
  compact = false,
  "data-testid": testId,
}: AppSelectProps) {
  const normalized = toOptions(options);

  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className={cn(
          "w-full appearance-none bg-background border border-border rounded-xl px-3 pr-8 text-sm text-foreground",
          "focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all",
          compact ? "py-2" : "py-2.5",
          !value && "text-muted-foreground/40",
          className,
        )}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {normalized.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={13}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/50 pointer-events-none flex-shrink-0"
      />
    </div>
  );
}
