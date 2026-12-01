"use client";

import { Globe2 } from "lucide-react";
import { LANGUAGE_OPTIONS, useI18n } from "@/lib/i18n";

export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useI18n();

  return (
    <label className="relative inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-slate-700">
      <Globe2 className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
      {!compact && <span className="sr-only">Language</span>}
      <select
        aria-label="Language"
        value={language}
        onChange={(event) => setLanguage(event.target.value as typeof language)}
        className="min-w-0 cursor-pointer bg-transparent text-xs font-semibold outline-none"
      >
        {LANGUAGE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
