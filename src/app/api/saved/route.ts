import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";
import { searchListings } from "@/lib/services/matching.service";

const toggleSavedSchema = z.object({
  listing_id: z.string().uuid(),
});

export async function GET(request: Request) {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ items: [] });

  const { data, error } = await supabase
    .from("saved_items")
    .select("id, listing_id, created_at")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Could not load saved trips." }, { status: 503 });
  const localArea = getCustomerSearchArea(request.headers);
  if (!localArea) {
    return NextResponse.json({ error: "Set your current local area to view saved listings." }, { status: 428 });
  }
  const results = await Promise.all(
    (data ?? []).map(async (saved) => {
      const local = await searchListings({
        localArea,
        listingId: saved.listing_id,
        pageSize: 1,
      });
      return local.items[0] ? { ...saved, listing: local.items[0] } : null;
    })
  );
  return NextResponse.json({ items: results.filter((item) => item !== null) });
}

export async function POST(request: Request) {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Sign in to save trips" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = toggleSavedSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid listing ID" }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { data: existing, error: existingError } = await supabase
    .from("saved_items")
    .select("id")
    .eq("user_id", auth.userId)
    .eq("listing_id", parsed.data.listing_id)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json({ error: "Could not verify the saved-trip state." }, { status: 503 });
  }
  if (existing) {
    const { error } = await supabase.from("saved_items").delete().eq("id", existing.id);
    if (error) return NextResponse.json({ error: "Could not remove saved trip." }, { status: 500 });
    return NextResponse.json({ saved: false });
  }

  const localArea = getCustomerSearchArea(request.headers);
  if (!localArea) {
    return NextResponse.json({ error: "Set your current local area before saving a listing." }, { status: 428 });
  }
  const local = await searchListings({
    localArea,
    listingId: parsed.data.listing_id,
    pageSize: 1,
  });
  if (local.error || !local.configured) {
    return NextResponse.json({ error: local.error ?? "Marketplace search is unavailable." }, { status: 503 });
  }
  if (!local.items.length) {
    return NextResponse.json({ error: "Listing is outside your local marketplace area." }, { status: 404 });
  }

  const { error } = await supabase.from("saved_items").insert({
    user_id: auth.userId,
    listing_id: parsed.data.listing_id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ saved: true });
}
