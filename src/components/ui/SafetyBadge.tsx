import { ShieldCheck, ShieldAlert, ShieldX, HelpCircle } from "lucide-react";
import { cn, getSafetyBadgeMeta } from "@/lib/utils";
import type { SafetyGrade } from "@/types/database";

interface SafetyBadgeProps {
  status: SafetyGrade;
  isLiveVerified?: boolean;
  compact?: boolean;
  className?: string;
}

export function SafetyBadge({
  status,
  isLiveVerified,
  compact = false,
  className,
}: SafetyBadgeProps) {
  const meta = getSafetyBadgeMeta(status);

  const Icon =
    status === "GO"
      ? ShieldCheck
      : status === "CAUTION"
        ? ShieldAlert
        : status === "NO-GO"
          ? ShieldX
          : HelpCircle;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-wide",
        compact ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-xs sm:text-sm",
        meta.bg,
        className
      )}
    >
      <span className={cn("h-2 w-2 rounded-full", meta.dot)} aria-hidden="true" />
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
      {!compact && isLiveVerified === false && status !== "UNAVAILABLE" && (
        <span className="opacity-75 font-normal">· Unverified</span>
      )}
    </span>
  );
}
