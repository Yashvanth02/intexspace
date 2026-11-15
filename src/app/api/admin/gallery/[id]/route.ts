import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { updateAdminData } from "@/lib/admin-store";
import { createSupabaseAdmin, getSupabaseStorageBucket } from "@/lib/supabase-server";
import { prepareContentImage, uploadImageToStorage } from "@/lib/image-upload";
import { readContentData } from "@/lib/content-store";
import { validContentValue } from "@/lib/content-validation";


type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, { params }: RouteParams) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const supabaseAdmin = createSupabaseAdmin();
  // An item can exist in the admin store without a matching Supabase row (for
  // example, content created before Supabase syncing was enabled).  Do not
  // make those items impossible to delete from the dashboard.
  const { data: galleryItem, error: fetchError } = await supabaseAdmin
    .from("gallery")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ message: fetchError.message || "Failed to load gallery item." }, { status: 500 });
  }

  if (galleryItem?.storage_path) {
    const bucket = getSupabaseStorageBucket();
    await supabaseAdmin.storage.from(bucket).remove([galleryItem.storage_path]);
  }

  const { error: deleteError } = await supabaseAdmin.from("gallery").delete().eq("id", id);

  if (deleteError) {
    return NextResponse.json({ message: deleteError.message || "Failed to delete gallery item." }, { status: 500 });
  }

  const adminData = await updateAdminData((current) => ({
    ...current,
    gallery: current.gallery.filter((galleryItem) => galleryItem.id !== id),
  }));

  return NextResponse.json(adminData);
}

export async function PUT(request: Request, { params }: RouteParams) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const existing = (await readContentData()).gallery.find((item) => item.id === id);
  if (!existing) return NextResponse.json({ message: "Image not found." }, { status: 404 });
  const multipart = request.headers.get("content-type")?.includes("multipart/form-data");
  const form = multipart ? await request.formData() : null;
  const body = form ? Object.fromEntries(form.entries()) : await request.json();
  const title = String(body.title ?? existing.title).trim();
  const category = String(body.category ?? existing.category).trim();
  const alt = String(body.alt ?? existing.alt).trim();

  const supabaseAdmin = createSupabaseAdmin();
  let imageUrl = String(body.imageUrl ?? existing.imageUrl);
  let storagePath: string | undefined;
  const file = form?.get("image");
  if (file instanceof File && file.size) {
    let prepared: File;
    try { prepared = await prepareContentImage(file); } catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400 }); }
    try { const upload = await uploadImageToStorage(prepared, "gallery", title, true); imageUrl = upload.imageUrl; storagePath = upload.storagePath; }
    catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 500 }); }
  }
  if (!validContentValue("image", imageUrl)) return NextResponse.json({ message: "Enter a valid image URL." }, { status: 400 });
  const { error: updateError } = await supabaseAdmin
    .from("gallery")
    .update({ title, category, alt, image_url: imageUrl, ...(storagePath ? { storage_path: storagePath } : {}) })
    .eq("id", id);

  if (updateError) {
    return NextResponse.json({ message: updateError.message || "Failed to update gallery metadata." }, { status: 500 });
  }

  const adminData = await updateAdminData((current) => ({
    ...current,
    gallery: current.gallery.map((galleryItem) =>
      galleryItem.id === id ? { ...galleryItem, title, category, alt, imageUrl, ...(storagePath ? { storagePath } : {}) } : galleryItem,
    ),
  }));

  return NextResponse.json(adminData);
}
