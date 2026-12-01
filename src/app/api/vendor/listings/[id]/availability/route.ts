import { NextResponse } from "next/server";
import { requireRole } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { availabilityBlockSchema } from "@/lib/validators/listing";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["vendor", "admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: listingId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = availabilityBlockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid date" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: listing } = await admin
    .from("listings")
    .select("id, vendor:vendors(owner_id)")
    .eq("id", listingId)
    .maybeSingle();

  const ownerId = (listing?.vendor as unknown as { owner_id?: string } | null)?.owner_id;
  if (!listing || (auth.context.profile.role !== "admin" && ownerId !== auth.context.userId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data, error } = await admin
    .from("listing_availability")
    .upsert(
      {
        listing_id: listingId,
        blocked_date: parsed.data.blocked_date,
        reason: parsed.data.reason,
      },
      { onConflict: "listing_id,blocked_date" }
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ block: data }, { status: 201 });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["vendor", "admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: listingId } = await context.params;
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date");
  if (!date) return NextResponse.json({ error: "date query param required" }, { status: 400 });

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: listing } = await admin
    .from("listings")
    .select("id, vendor:vendors(owner_id)")
    .eq("id", listingId)
    .maybeSingle();

  const ownerId = (listing?.vendor as unknown as { owner_id?: string } | null)?.owner_id;
  if (!listing || (auth.context.profile.role !== "admin" && ownerId !== auth.context.userId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await admin
    .from("listing_availability")
    .delete()
    .eq("listing_id", listingId)
    .eq("blocked_date", date);

  return NextResponse.json({ deleted: true });
}
