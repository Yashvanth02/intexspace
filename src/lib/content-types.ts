export type ContentKind = "text" | "image" | "background" | "link" | "attribute" | "media" | "background-style";
export type ContentField = {
  id: string;
  kind: ContentKind;
  label: string;
  original: string;
  value: string;
  section: string;
};

export const contentPages = ["index", "about", "projects", "ongoing", "careers", "gallery", "vlog", "team", "contact", "under-construction", "services", "service-single", "project-single", "faqs", "testimonials", "pricing", "blog", "blog-single", "team-single", "image-gallery", "video-gallery", "index-2", "index-3", "index-4", "404"];
