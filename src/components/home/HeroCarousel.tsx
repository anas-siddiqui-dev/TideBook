"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { SmartMatchWidget } from "@/components/search/SmartMatchWidget";
import { formatCurrency } from "@/lib/utils";
import type { Destination, Listing, SafetyStatus } from "@/types/database";

interface HeroCarouselProps {
  destinations: Destination[];
  statuses: SafetyStatus[];
  featuredAsset: Listing | null;
}

const slides = [
  {
    number: "01",
    image: "/images/hero-yacht-1.jpg",
    eyebrow: "Next Step Destination",
    title: "Discover Your Coastal Journey",
    subtitle: "Verified coastal stays, private charters and marine adventures, matched to live sea conditions.",
    previewTitle: "Turquoise Cove Yacht",
  },
  {
    number: "02",
    image: "/images/hero-yacht-2.jpg",
    eyebrow: "Private Yacht Charter",
    title: "Set Sail Beyond the Shore",
    subtitle: "Cruise crystal-clear water on a fully equipped luxury superyacht.",
    previewTitle: "Aerial Superyacht",
  },
  {
    number: "03",
    image: "/images/hero-yacht-3.jpg",
    eyebrow: "Golden Hour Charter",
    title: "Where the Ocean Meets Evening",
    subtitle: "Private coastal charters timed for calm seas and unforgettable sunsets.",
    previewTitle: "Golden Hour Cruiser",
  },
  {
    number: "04",
    image: "/images/hero-yacht-4.jpg",
    eyebrow: "Modern Marina Escape",
    title: "Depart in Unmatched Style",
    subtitle: "Explore scenic marinas and open-sea routes with verified local operators.",
    previewTitle: "Harbor Sport Yacht",
  },
] as const;

export function HeroCarousel({ destinations, statuses, featuredAsset }: HeroCarouselProps) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % slides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [paused]);

  const destination =
    destinations.find((item) => item.id === featuredAsset?.destination_id) ??
    destinations.find((item) => item.is_featured) ??
    destinations[0] ??
    null;
  const status =
    statuses.find(
      (item) => item.destination_id === destination?.id && item.category === "boat"
    ) ?? statuses.find((item) => item.destination_id === destination?.id);
  const slide = slides[activeSlide] ?? slides[0];

  return (
    <div
      className="group/hero relative mx-auto min-h-[620px] max-w-[1320px] overflow-hidden rounded-3xl text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
    >
      <div className="absolute inset-0">
        {slides.map((item, index) => (
          <div
            key={item.number}
            aria-hidden={index !== activeSlide}
            className={`absolute inset-0 bg-cover bg-center transition-all duration-[1200ms] ease-in-out ${
              index === activeSlide
                ? "scale-[1.035] opacity-100"
                : "scale-100 opacity-0"
            }`}
            style={{
              backgroundImage: `linear-gradient(90deg, rgba(2,17,35,0.72) 0%, rgba(2,17,35,0.38) 52%, rgba(2,17,35,0.12) 100%), url('${item.image}')`,
              transformOrigin: "center",
              transform: `translateX(${(index - activeSlide) * 100}%) scale(${index === activeSlide ? 1.035 : 1})`,
            }}
          />
        ))}
      </div>

      <div className="absolute left-4 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-3 sm:flex lg:left-8">
        {slides.map((item, index) => (
          <button
            key={item.number}
            type="button"
            onClick={() => setActiveSlide(index)}
            aria-label={`Show slide ${item.number}: ${item.previewTitle}`}
            aria-current={index === activeSlide ? "true" : undefined}
            className={`flex h-11 w-11 items-center justify-center rounded-full border text-xs font-bold backdrop-blur-md transition-all ${
              index === activeSlide
                ? "border-white bg-white text-slate-950"
                : "border-white/40 bg-white/10 text-white/80 hover:border-white/75"
            }`}
          >
            {item.number}
          </button>
        ))}
      </div>

      <div className="relative z-10 flex min-h-[620px] flex-col justify-between px-6 pb-36 pt-12 sm:px-16 sm:pb-40 sm:pt-16 lg:px-24">
        <div className="max-w-[660px] pr-0 sm:pr-32 lg:pr-0">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.24em] text-white/75">
            {slide.eyebrow}
          </p>
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
            {slide.title}
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-white/88 sm:text-base">
            {slide.subtitle}
          </p>
        </div>

        <aside className="absolute right-4 top-10 hidden w-[260px] rounded-2xl bg-white p-4 text-slate-950 sm:right-8 sm:block">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
              Live Sea Gate
            </span>
            <SafetyBadge
              status={status?.status ?? "UNAVAILABLE"}
              isLiveVerified={status?.is_live_verified}
              compact
            />
          </div>
          <p className="mt-3 line-clamp-1 text-sm font-bold">
            {slide.previewTitle}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {destination?.name ?? "Coastal destination"}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Wind {status?.wind_knots != null ? `${status.wind_knots} kt` : "N/A"} ·
            {" "}Wave {status?.wave_meters != null ? `${status.wave_meters} m` : "N/A"}
          </p>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
            <div className="flex -space-x-2">
              {slides.map((item, index) => (
                <button
                  key={item.number}
                  type="button"
                  onClick={() => setActiveSlide(index)}
                  aria-label={`Preview slide ${item.number}`}
                  className={`h-9 w-9 overflow-hidden rounded-full border-2 ${
                    index === activeSlide ? "border-[#3B66F5]" : "border-white"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.image}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
            {featuredAsset ? (
              <p className="text-right text-sm font-bold">
                {formatCurrency(Number(featuredAsset.price_amount), featuredAsset.currency)}
              </p>
            ) : (
              <p className="text-xs font-semibold text-slate-400">Availability pending</p>
            )}
          </div>

          <Link
            href={
              featuredAsset
                ? `/listings/${featuredAsset.slug || featuredAsset.id}`
                : destination
                  ? `/destinations/${destination.slug}`
                  : "/explore"
            }
            className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#3B66F5] text-sm font-bold text-white"
          >
            View Details →
          </Link>
        </aside>

        <div className="absolute bottom-7 left-6 right-6 sm:left-16 sm:right-16 lg:left-24 lg:right-24">
          <SmartMatchWidget />
          <div className="mt-3 flex items-center gap-2">
            {slides.map((item, index) => (
              <button
                key={item.number}
                type="button"
                onClick={() => setActiveSlide(index)}
                aria-label={`Go to slide ${item.number}`}
                className={`h-1.5 rounded-full transition-all ${
                  index === activeSlide ? "w-10 bg-white" : "w-5 bg-white/45"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
