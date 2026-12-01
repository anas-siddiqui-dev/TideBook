import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const toggleSavedSchema = z.object({
  listing_id: z.string().uuid(),
});

export async function GET() {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ items: [] });

  const { data } = await supabase
    .from("saved_items")
    .select("id, listing_id, created_at, listing:listings(*, destination:destinations(*), images:listing_images(*))")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false });

  return NextResponse.json({ items: data ?? [] });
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

  const { data: existing } = await supabase
    .from("saved_items")
    .select("id")
    .eq("user_id", auth.userId)
    .eq("listing_id", parsed.data.listing_id)
    .maybeSingle();

  if (existing) {
    await supabase.from("saved_items").delete().eq("id", existing.id);
    return NextResponse.json({ saved: false });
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
