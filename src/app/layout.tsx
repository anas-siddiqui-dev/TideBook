import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Outfit } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LanguageProvider } from "@/lib/i18n";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "TideBook — Coastal Trip Planning & Sea-Condition Safety",
    template: "%s | TideBook",
  },
  description:
    "AI-powered coastal trip planning with real sea-condition gating (GO / CAUTION / NO-GO), smart matching for beach huts, boats, and jet skis, and operator-approved booking.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TideBook",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A2540",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const auth = await getCurrentAuthContext();
  let unreadCount = 0;

  if (auth) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { count } = await supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("recipient_id", auth.userId)
        .eq("is_read", false);
      unreadCount = count ?? 0;
    }
  }

  return (
    <html lang="en" className={`${plusJakarta.variable} ${outfit.variable}`}>
      <body className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-900 antialiased">
        <LanguageProvider>
        <ToastProvider>
          <PwaRegistrar />
          <SiteHeader auth={auth} unreadNotifications={unreadCount} />
          <main className="flex-1">{children}</main>
          <SiteFooter />
          <MobileBottomNav />
        </ToastProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
