import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getLegacyPage } from "@/lib/legacy-pages";
import { editPageContent } from "@/lib/page-content";
import { readSiteSnapshot } from "@/lib/content-store";
import { updateAdminData } from "@/lib/admin-store";
import { uploadImageToStorage, prepareContentImage } from "@/lib/image-upload";
import { maintenanceContent } from "@/lib/maintenance-content";
import { imagePages, siteImages } from "@/lib/site-images";
import { createSupabaseAdmin, getSupabaseStorageBucket } from "@/lib/supabase-server";

const pages = new Set(imagePages.map((page) => page.id));
const types = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/svg+xml"]);

async function fieldsFor(page: string) {
  if (!pages.has(page)) return null;
  const { data } = await readSiteSnapshot();
  const defaults = data.pageImageDefaults?.[page];
  if (page === "under-construction") return siteImages(page, maintenanceContent(data.pageContent?.[page]).fields, defaults);
  const legacy = await getLegacyPage(`${page}.html`, true);
  if (!legacy) return null;
  return siteImages(page, editPageContent(legacy.body, data.pageContent?.[page] ?? {}).fields, defaults);
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const page = new URL(request.url).searchParams.get("page") || "index";
  const fields = await fieldsFor(page);
  return fields ? NextResponse.json({ images: fields.map(({ keys: _keys, ...image }) => image) }, { headers: { "Cache-Control": "no-store" } }) : NextResponse.json({ message: "Page not found" }, { status: 404 });
}

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const uploadedPaths: string[] = [];
  try {
    const form = await request.formData();
    const page = String(form.get("page") || "");
    const id = String(form.get("id") || "");
    const field = (await fieldsFor(page))?.find((item) => item.id === id);
    if (!field) return NextResponse.json({ message: "This image is no longer available. Reload and try again." }, { status: 400 });
    const reset = form.get("reset") === "true";
    let value = field.value;
    let defaultValue = field.defaultValue;
    const file = form.get("image");
    if (!reset && file instanceof File && file.size) {
      if (!types.has(file.type) || file.size > 10 * 1024 * 1024) return NextResponse.json({ message: "Choose an image under 10 MB." }, { status: 400 });
      let prepared: File;
      try { prepared = await prepareContentImage(file); }
      catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400 }); }
      const uploaded = await uploadImageToStorage(prepared, "site-content", file.name, true);
      uploadedPaths.push(uploaded.storagePath);
      value = uploaded.imageUrl;
    }
    else if (!reset) return NextResponse.json({ message: "Choose an image to upload." }, { status: 400 });
    await updateAdminData((data) => {
      const expected = form.get("expected");
      if (typeof expected === "string" && expected !== (data.pageContent?.[page]?.[id] ?? field.original)) throw new Error("This image changed in another session. Reload the page before saving.");
      const pageValues = { ...data.pageContent?.[page] };
      const defaults = { ...data.pageImageDefaults?.[page] };
      // Capture the currently published photo once, before its first replacement.
      for (const key of field.keys) defaults[key] ??= pageValues[key] ?? field.original;
      defaultValue = defaults[id];
      if (reset) value = defaultValue;
      for (const key of field.keys) {
        if (reset && defaults[key] === field.original) delete pageValues[key];
        else pageValues[key] = reset ? defaults[key] : value;
      }
      return { ...data, pageContent: { ...data.pageContent, [page]: pageValues }, pageImageDefaults: { ...data.pageImageDefaults, [page]: defaults } };
    });
    return NextResponse.json({ ok: true, value, defaultValue });
  } catch (error) {
    if (uploadedPaths.length) await createSupabaseAdmin().storage.from(getSupabaseStorageBucket()).remove(uploadedPaths).catch(() => undefined);
    const message = error instanceof Error ? error.message : "Could not save content.";
    return NextResponse.json({ message }, { status: message.startsWith("This image changed") ? 409 : 500 });
  }
}
