export interface IntegrationStatus {
  supabaseConfigured: boolean;
  serviceRoleConfigured: boolean;
  geminiConfigured: boolean;
  openrouterConfigured: boolean;
  stripeConfigured: boolean;
  resendConfigured: boolean;
  missingRequired: string[];
  missingOptional: string[];
}

export function getPublicSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (
    !url ||
    !anonKey ||
    url.includes("your-project-ref") ||
    anonKey.includes("your-supabase-anon-key")
  ) {
    return null;
  }

  return { url, anonKey };
}

export function getServiceRoleKey(): string | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key || key.includes("your-supabase-service-role-key")) {
    return null;
  }
  return key;
}

export function getIntegrationStatus(): IntegrationStatus {
  const publicEnv = getPublicSupabaseEnv();
  const serviceRole = getServiceRoleKey();
  const gemini = process.env.GEMINI_API_KEY?.trim();
  const openrouter = process.env.OPENROUTER_API_KEY?.trim();
  const stripe = process.env.STRIPE_SECRET_KEY?.trim();
  const resend = process.env.RESEND_API_KEY?.trim();

  const missingRequired: string[] = [];
  if (!publicEnv) {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
      missingRequired.push("NEXT_PUBLIC_SUPABASE_URL");
    }
    if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) {
      missingRequired.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
    }
    if (missingRequired.length === 0) {
      missingRequired.push("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY (placeholder detected)");
    }
  }
  if (!serviceRole) {
    missingRequired.push("SUPABASE_SERVICE_ROLE_KEY");
  }

  const missingOptional: string[] = [];
  if (!gemini) missingOptional.push("GEMINI_API_KEY");
  if (!openrouter || openrouter.includes("your-openrouter-api-key")) {
    missingOptional.push("OPENROUTER_API_KEY");
  }
  if (!stripe) missingOptional.push("STRIPE_SECRET_KEY");
  if (!resend) missingOptional.push("RESEND_API_KEY");

  return {
    supabaseConfigured: Boolean(publicEnv),
    serviceRoleConfigured: Boolean(serviceRole),
    geminiConfigured: Boolean(gemini),
    openrouterConfigured: Boolean(
      openrouter && !openrouter.includes("your-openrouter-api-key")
    ),
    stripeConfigured: Boolean(stripe),
    resendConfigured: Boolean(resend),
    missingRequired,
    missingOptional,
  };
}
