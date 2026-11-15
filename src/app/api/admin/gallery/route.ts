import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { nowIso, updateAdminData } from "@/lib/admin-store";
import { createSupabaseAdmin } from "@/lib/supabase-server";
import { uploadImageToStorage, prepareContentImage } from "@/lib/image-upload";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/svg+xml"]);


export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const files = formData
    .getAll("images")
    .filter((file): file is File => file instanceof File && file.size > 0);
  const legacyFile = formData.get("image");
  const uploads = files.length > 0
    ? files
    : legacyFile instanceof File && legacyFile.size > 0
      ? [legacyFile]
      : [];

  if (uploads.length === 0 || uploads.some((file) => !allowedTypes.has(file.type))) {
    return NextResponse.json({ message: "Please upload a JPG, PNG, WEBP or GIF image." }, { status: 400 });
  }

  const supabaseAdmin = createSupabaseAdmin();
  let preparedFiles: File[];
  try { preparedFiles = await Promise.all(uploads.map(prepareContentImage)); }
  catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400 }); }
  const galleryItems = await Promise.all(uploads.map(async (file, index) => {
    const { id, storagePath, imageUrl } = await uploadImageToStorage(preparedFiles[index], "gallery", file.name, true);

    return {
      id,
      title: file.name,
      imageUrl,
      storagePath,
      alt: file.name,
      category: "Gallery",
      uploadedAt: nowIso(),
    };
  }));

  const { error: insertError } = await supabaseAdmin.from("gallery").insert(
    galleryItems.map((item) => ({
      id: item.id,
      title: item.title,
      image_url: item.imageUrl,
      storage_path: item.storagePath,
      alt: item.alt,
      category: item.category,
      uploaded_at: item.uploadedAt,
    })),
  );

  if (insertError) {
    return NextResponse.json({ message: insertError.message || "Failed to save gallery images." }, { status: 500 });
  }

  const adminData = await updateAdminData((current) => ({
    ...current,
    gallery: [...galleryItems, ...current.gallery],
  }));

  return NextResponse.json(adminData);
}
