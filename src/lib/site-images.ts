import type { ContentField } from "./content-types";

export const imagePages = [
  { id: "index", label: "Home" }, { id: "about", label: "About Us" },
  { id: "projects", label: "Projects" }, { id: "ongoing", label: "Ongoing Projects" },
  { id: "gallery", label: "Gallery" }, { id: "team", label: "Team" },
  { id: "careers", label: "Careers" }, { id: "vlog", label: "Videos" },
  { id: "contact", label: "Contact" }, { id: "under-construction", label: "Maintenance Page" },
];
export type SiteImage = { id: string; label: string; section: string; original: string; value: string; defaultValue: string };
export type ImageSlot = SiteImage & { keys: string[] };

// Keep the old field IDs so previously saved photos continue to render.
export function siteImages(page: string, fields: ContentField[], defaults: Record<string, string> = {}): ImageSlot[] {
  const groups = new Map<string, ImageSlot>();
  for (const field of fields) {
    if (!["image", "background"].includes(field.kind) || !field.original) continue;
    if (/^Inline background: hero/.test(field.label)) continue;
    const source = field.original.split(/[?#]/)[0].toLowerCase();
    const file = source.split("/").pop() || "";
    if (/icon-|arrow|asterisk|shape|image-bg|images-bg|quote|circle/.test(file)) continue;
    if (file.endsWith(".svg") && !file.includes("logo")) continue;
    if (/carouselImage|projectImage/.test(field.label) && !["projects", "ongoing"].includes(page)) continue;
    let section = "Page Photos";
    let label = file.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
    if (/logo|intex-symbol/.test(file)) { section = "Branding"; label = file.includes("symbol") ? "Brand Symbol" : "Company Logo"; }
    else if (/hero/.test(field.label.toLowerCase()) || /hero-bg/.test(file)) { section = "Hero & Banners"; label = "Hero Background"; }
    else if (/page-header/.test(file)) { section = "Hero & Banners"; label = "Page Banner"; }
    else if (/cta-bg|sidebar-cta/.test(file)) { section = "Hero & Banners"; label = "Contact Banner"; }
    else if (/about/.test(file)) { section = "About"; label = `About Photo${file.match(/\d+/) ? ` ${file.match(/\d+/)![0]}` : ""}`; }
    else if (/service/.test(file)) { section = "Services"; label = "Services Photo"; }
    else if (/author|testimonial/.test(file)) { section = "Clients"; label = file.includes("author") ? `Client Portrait ${file.match(/\d+/)?.[0] || ""}`.trim() : "Client Section Photo"; }
    if (/^carouselImage\d/.test(field.label)) { section = "Project Slideshow"; label = `Slideshow Photo ${field.label.match(/\d+/)?.[0]}`; }
    if (field.label === "projectImage") { section = "Project Slideshow"; label = "Default Project Photo"; }
    if (page === "under-construction") { section = "Background Slideshow"; label = `Background Photo ${field.id.match(/\d+/)?.[0] || ""}`.trim(); }
    const defaultValue = defaults[field.id] ?? field.value;
    const key = `${field.kind}:${source.replace(/^\//, "")}:${field.value.replace(/^\//, "")}:${defaultValue.replace(/^\//, "")}`;
    const existing = groups.get(key);
    if (existing) existing.keys.push(field.id);
    else groups.set(key, { id: field.id, original: field.original, value: field.value, defaultValue, label, section, keys: [field.id] });
  }
  const order = ["Hero & Banners", "About", "Services", "Clients", "Page Photos", "Project Slideshow", "Background Slideshow", "Branding"];
  return [...groups.values()].sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section));
}
