import { NextResponse } from "next/server";
import { getIntegrationStatus } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const status = getIntegrationStatus();
  let dbReachable = false;

  if (status.supabaseConfigured) {
    try {
      const supabase = await createSupabaseServerClient();
      if (supabase) {
        const { error } = await supabase.from("destinations").select("id").limit(1);
        dbReachable = !error;
      }
    } catch {
      dbReachable = false;
    }
  }

  return NextResponse.json({
    ok: status.supabaseConfigured && dbReachable,
    dbReachable,
    integrations: {
      supabaseConfigured: status.supabaseConfigured,
      serviceRoleConfigured: status.serviceRoleConfigured,
      geminiConfigured: status.geminiConfigured,
      openrouterConfigured: status.openrouterConfigured,
      stripeConfigured: status.stripeConfigured,
      resendConfigured: status.resendConfigured,
    },
    missingRequired: status.missingRequired,
    missingOptional: status.missingOptional,
  });
}
