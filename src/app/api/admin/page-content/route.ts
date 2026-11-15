import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getLegacyPage, legacySlugs } from "@/lib/legacy-pages";
import { editPageContent } from "@/lib/page-content";
import { readSiteSnapshot } from "@/lib/content-store";
import { updateAdminData } from "@/lib/admin-store";
import { uploadImageToStorage, prepareContentImage } from "@/lib/image-upload";
import { maintenanceContent } from "@/lib/maintenance-content";
import { maintenanceStyles } from "@/lib/maintenance-styles";
import { validContentValue } from "@/lib/content-validation";
import { createSupabaseAdmin, getSupabaseStorageBucket } from "@/lib/supabase-server";

const pages = new Set(["index", "under-construction", ...legacySlugs.map((slug) => slug.replace(/\.html$/, ""))]);
const types = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/svg+xml"]);

async function fieldsFor(page: string) {
  if (!pages.has(page)) return null;
  const { data } = await readSiteSnapshot();
  if (page === "under-construction") return [...maintenanceContent(data.pageContent?.[page]).fields, ...maintenanceStyles(data.pageContent?.[page]).fields];
  const legacy = await getLegacyPage(`${page}.html`, true);
  if (!legacy) return null;
  return [...editPageContent(legacy.body, data.pageContent?.[page] ?? {}).fields,
    ...(["title", "description"] as const).map((name) => ({ id: `meta:${name}`, kind: "text" as const, label: name === "title" ? "Page title" : "Search description", original: legacy[name], value: data.pageContent?.[page]?.[`meta:${name}`] ?? legacy[name], section: "Search metadata" })),
  ];
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const page = new URL(request.url).searchParams.get("page") || "index";
  const fields = await fieldsFor(page);
  return fields ? NextResponse.json({ fields }, { headers: { "Cache-Control": "no-store" } }) : NextResponse.json({ message: "Page not found" }, { status: 404 });
}

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const uploadedPaths: string[] = [];
  try {
    const form = await request.formData();
    const page = String(form.get("page") || "");
    const id = String(form.get("id") || "");
    const field = (await fieldsFor(page))?.find((item) => item.id === id);
    if (!field) return NextResponse.json({ message: "Content field no longer exists. Refresh and try again." }, { status: 400 });
    const reset = form.get("reset") === "true";
    let value = String(form.get("value") ?? "");
    const file = form.get("image");
    if (!reset && file instanceof File && file.size) {
      if ((field.kind !== "image" && field.kind !== "background") || !types.has(file.type) || file.size > 10 * 1024 * 1024) return NextResponse.json({ message: "Choose a JPG, PNG, WebP, GIF or AVIF image under 10 MB." }, { status: 400 });
      let prepared: File;
      try { prepared = await prepareContentImage(file); }
      catch (error) { return NextResponse.json({ message: (error as Error).message }, { status: 400 }); }
      const uploaded = await uploadImageToStorage(prepared, "site-content", file.name, true);
      uploadedPaths.push(uploaded.storagePath);
      value = uploaded.imageUrl;
    }
    if (!reset && !validContentValue(field.kind, value)) return NextResponse.json({ message: "Enter a valid value for this content field." }, { status: 400 });
    await updateAdminData((data) => {
      const expected = form.get("expected");
      if (typeof expected === "string" && expected !== (data.pageContent?.[page]?.[id] ?? field.original)) throw new Error("This field changed in another session. Reload the content before saving.");
      const pageValues = { ...data.pageContent?.[page] };
      if (reset) delete pageValues[id]; else pageValues[id] = value;
      return { ...data, pageContent: { ...data.pageContent, [page]: pageValues } };
    });
    return NextResponse.json({ ok: true, value: reset ? field.original : value });
  } catch (error) {
    if (uploadedPaths.length) await createSupabaseAdmin().storage.from(getSupabaseStorageBucket()).remove(uploadedPaths).catch(() => undefined);
    const message = error instanceof Error ? error.message : "Could not save content.";
    return NextResponse.json({ message }, { status: message.startsWith("This field changed") ? 409 : 500 });
  }
}
