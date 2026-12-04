import { NextResponse } from "next/server";
import { requireRole } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  availabilityBlockSchema,
  isValidCalendarDate,
} from "@/lib/validators/listing";
import { getCalendarDateInTimeZone } from "@/lib/utils";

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
    .select("id, time_zone, destination:destinations(time_zone), vendor:vendors(owner_id)")
    .eq("id", listingId)
    .maybeSingle();

  const ownerId = (listing?.vendor as unknown as { owner_id?: string } | null)?.owner_id;
  if (!listing || (auth.context.profile.role !== "admin" && ownerId !== auth.context.userId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const destination = listing.destination as { time_zone?: string | null } | null;
  const timeZone = listing.time_zone || destination?.time_zone || "UTC";
  if (parsed.data.blocked_date < getCalendarDateInTimeZone(timeZone)) {
    return NextResponse.json({ error: "Past dates cannot be changed." }, { status: 400 });
  }

  const { data, error } = await admin
    .from("listing_availability")
    .upsert(
      {
        listing_id: listingId,
        blocked_date: parsed.data.blocked_date,
        reason: parsed.data.reason,
        availability_status: parsed.data.availability_status,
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
  if (!date || !isValidCalendarDate(date)) {
    return NextResponse.json({ error: "A valid YYYY-MM-DD date query param is required" }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: listing } = await admin
    .from("listings")
    .select("id, time_zone, destination:destinations(time_zone), vendor:vendors(owner_id)")
    .eq("id", listingId)
    .maybeSingle();

  const ownerId = (listing?.vendor as unknown as { owner_id?: string } | null)?.owner_id;
  if (!listing || (auth.context.profile.role !== "admin" && ownerId !== auth.context.userId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const destination = listing.destination as { time_zone?: string | null } | null;
  const timeZone = listing.time_zone || destination?.time_zone || "UTC";
  if (date < getCalendarDateInTimeZone(timeZone)) {
    return NextResponse.json({ error: "Past dates cannot be changed." }, { status: 400 });
  }

  const { error } = await admin
    .from("listing_availability")
    .delete()
    .eq("listing_id", listingId)
    .eq("blocked_date", date);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deleted: true });
}
