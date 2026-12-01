import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const availabilitySchema = z.object({ is_available: z.boolean() });

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["vendor", "admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = availabilitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "is_available must be a boolean." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured." }, { status: 503 });
  }

  const { id } = await context.params;
  const { data: existing, error: lookupError } = await admin
    .from("listings")
    .select("id, vendor:vendors(owner_id)")
    .eq("id", id)
    .maybeSingle();

  if (lookupError) {
    return NextResponse.json({ error: "Could not verify listing ownership." }, { status: 500 });
  }
  if (!existing) {
    return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  }

  const isAdmin = auth.context.profile.role === "admin";
  if (!isAdmin && existing.vendor?.[0]?.owner_id !== auth.context.userId) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { data: listing, error: updateError } = await admin
    .from("listings")
    .update({ is_available: parsed.data.is_available })
    .eq("id", id)
    .select("id, is_available")
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  return NextResponse.json({ listing });
}
