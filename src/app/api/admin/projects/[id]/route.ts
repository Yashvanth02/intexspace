import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { normalizeProjectStatus, nowIso, type Project, updateAdminData } from "@/lib/admin-store";
import { uploadImageToStorage } from "@/lib/image-upload";
import { createSupabaseAdmin, getSupabaseStorageBucket } from "@/lib/supabase-server";
import { readContentData } from "@/lib/content-store";

type RouteParams = {
  params: Promise<{ id: string }>;
};

export async function PUT(request: Request, { params }: RouteParams) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const updatedAt = nowIso();
  const current = await readContentData();
  const existing = current.projects.find((project) => project.id === id);
  if (!existing) return NextResponse.json({ message: "Project not found." }, { status: 404 });
  const contentType = request.headers.get("content-type") || "";

  let patch: Partial<Project> = {};

  if (contentType.includes("multipart/form-data")) {
    try {
      const formData = await request.formData();
      const fileEntries = formData.getAll("images");
      const files = fileEntries.filter((file): file is File => file instanceof File && file.size > 0);
      const fallback = formData.get("image");
      const allFiles = files.length > 0
        ? files
        : fallback instanceof File && fallback.size > 0
          ? [fallback]
          : [];
      const title = String(formData.get("title") || "").trim();

      if (!title) {
        return NextResponse.json({ message: "Project title is required." }, { status: 400 });
      }

      patch = {
        title,
        status: normalizeProjectStatus(formData.get("status")),
        location: String(formData.get("location") || "").trim(),
        client: String(formData.get("client") || "").trim(),
        category: String(formData.get("category") || "").trim(),
        year: String(formData.get("year") || "").trim(),
        summary: String(formData.get("summary") || "").trim(),
        description: String(formData.get("description") || "").trim(),
      };

      if (formData.get("removeImage") === "true") {
        patch.imageUrl = "";
      }

      if (allFiles.length > 0) {
        const supabaseAdmin = createSupabaseAdmin();
        const { data: previousImages, error: previousImagesError } = await supabaseAdmin
          .from("gallery")
          .select("id, storage_path")
          .eq("alt", existing.title);

        if (previousImagesError) {
          return NextResponse.json({ message: previousImagesError.message || "Failed to load existing project images." }, { status: 500 });
        }

        const [featuredFile, ...extraFiles] = allFiles;
        const uploaded = await uploadImageToStorage(featuredFile, "projects", title);
        patch.imageUrl = uploaded.imageUrl;

        const galleryItems = await Promise.all(
          extraFiles.map(async (file, index) => {
            const uploadedGallery = await uploadImageToStorage(file, "gallery", `${title} ${index + 1}`);
            return {
              id: uploadedGallery.id,
              title: `${title} ${index + 1}`,
              imageUrl: uploadedGallery.imageUrl,
              alt: title,
              category: patch.category || "Completed Projects",
              uploadedAt: nowIso(),
              storagePath: uploadedGallery.storagePath,
            };
          }),
        );

        if (galleryItems.length > 0) {
          const { error: galleryError } = await supabaseAdmin.from("gallery").insert(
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

          if (galleryError) {
            return NextResponse.json({ message: galleryError.message || "Failed to save gallery metadata." }, { status: 500 });
          }
        }

        const previousIds = (previousImages ?? []).map((image) => image.id);
        const previousStoragePaths = (previousImages ?? [])
          .map((image) => image.storage_path)
          .filter((storagePath): storagePath is string => Boolean(storagePath));
        if (previousStoragePaths.length > 0) {
          const { error: storageError } = await supabaseAdmin.storage
            .from(getSupabaseStorageBucket())
            .remove(previousStoragePaths);
          if (storageError) {
            return NextResponse.json({ message: storageError.message || "Failed to remove replaced project images." }, { status: 500 });
          }
        }
        if (previousIds.length > 0) {
          const { error: deleteError } = await supabaseAdmin.from("gallery").delete().in("id", previousIds);
          if (deleteError) {
            return NextResponse.json({ message: deleteError.message || "Failed to remove replaced project image records." }, { status: 500 });
          }
        }

        const previousIdSet = new Set(previousIds);
        await updateAdminData((data) => ({
          ...data,
          gallery: [...galleryItems, ...data.gallery.filter((image) => !previousIdSet.has(image.id))],
        }));
      }
    } catch (error) {
      return NextResponse.json({ message: (error as Error).message }, { status: 400 });
    }
  } else {
    patch = (await request.json()) as Partial<Project>;
    if ("status" in patch) {
      patch.status = normalizeProjectStatus(patch.status);
    }
  }

  const project = { ...existing, ...patch, id: existing.id, updatedAt };
  const supabaseAdmin = createSupabaseAdmin();
  const { error: projectError } = await supabaseAdmin.from("projects").upsert(
    {
      id: project.id,
      title: project.title,
      status: project.status,
      location: project.location,
      client: project.client,
      category: project.category,
      year: project.year,
      summary: project.summary,
      description: project.description,
      image_url: project.imageUrl,
      updated_at: project.updatedAt,
    },
    { onConflict: "id" },
  );

  if (projectError) {
    return NextResponse.json({ message: projectError.message || "Failed to update project metadata." }, { status: 500 });
  }
  const data = await updateAdminData((current) => ({
    ...current,
    projects: current.projects.some((item) => item.id === id)
      ? current.projects.map((item) => item.id === id ? project : item)
      : [project, ...current.projects],
  }));
  return NextResponse.json(data);
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const supabaseAdmin = createSupabaseAdmin();
  const { error: projectError } = await supabaseAdmin.from("projects").delete().eq("id", id);

  if (projectError) {
    return NextResponse.json({ message: projectError.message || "Failed to delete project metadata." }, { status: 500 });
  }

  const data = await updateAdminData((current) => ({
    ...current,
    projects: current.projects.filter((project) => project.id !== id),
  }));

  return NextResponse.json(data);
}
