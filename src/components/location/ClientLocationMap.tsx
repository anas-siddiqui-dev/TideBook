"use client";

import dynamic from "next/dynamic";

export const ClientLocationMap = dynamic(
  () =>
    import("@/components/location/LocationMapPicker").then(
      (module) => module.LocationMapPicker
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[260px] animate-pulse rounded-xl bg-slate-100" aria-label="Loading map" />
    ),
  }
);
