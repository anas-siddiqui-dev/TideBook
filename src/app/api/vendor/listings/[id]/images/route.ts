import { NextResponse } from "next/server";
import { requireRole } from "@/lib/services/auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_BYTES } from "@/lib/validators/listing";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["vendor", "admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: listingId } = await context.params;
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: listing } = await admin
    .from("listings")
    .select("id, title, vendor:vendors(owner_id)")
    .eq("id", listingId)
    .maybeSingle();

  if (!listing) {
    return NextResponse.json({ error: "Listing not found" }, { status: 404 });
  }

  const ownerId = (listing.vendor as unknown as { owner_id?: string } | null)?.owner_id;
  if (auth.context.profile.role !== "admin" && ownerId !== auth.context.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const altText = String(formData.get("altText") ?? listing.title).slice(0, 140);

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Image file is required" }, { status: 400 });
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return NextResponse.json(
      { error: "Only JPEG, PNG, and WebP images are permitted." },
      { status: 400 }
    );
  }

  if (file.size > MAX_IMAGE_BYTES || file.size === 0) {
    return NextResponse.json(
      { error: "Image must be between 1 byte and 5 MB." },
      { status: 400 }
    );
  }

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const storagePath = `${auth.context.userId}/${listingId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: uploadError } = await admin.storage
    .from("listing-images")
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const { data: publicUrlData } = admin.storage
    .from("listing-images")
    .getPublicUrl(storagePath);

  const { count } = await admin
    .from("listing_images")
    .select("*", { count: "exact", head: true })
    .eq("listing_id", listingId);

  const { data: imageRecord, error: dbError } = await admin
    .from("listing_images")
    .insert({
      listing_id: listingId,
      storage_path: storagePath,
      public_url: publicUrlData.publicUrl,
      alt_text: altText,
      sort_order: count ?? 0,
      is_cover: (count ?? 0) === 0,
    })
    .select("*")
    .single();

  if (dbError) {
    return NextResponse.json({ error: dbError.message }, { status: 400 });
  }

  return NextResponse.json({ image: imageRecord }, { status: 201 });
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
  const imageId = searchParams.get("imageId");
  if (!imageId) {
    return NextResponse.json({ error: "imageId is required" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const { data: image } = await admin
    .from("listing_images")
    .select("*, listing:listings(vendor:vendors(owner_id))")
    .eq("id", imageId)
    .eq("listing_id", listingId)
    .maybeSingle();

  if (!image) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  const ownerId = (
    image.listing as unknown as { vendor?: { owner_id?: string } } | null
  )?.vendor?.owner_id;
  if (auth.context.profile.role !== "admin" && ownerId !== auth.context.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await admin.storage.from("listing-images").remove([image.storage_path]);
  await admin.from("listing_images").delete().eq("id", imageId);

  return NextResponse.json({ deleted: true });
}
