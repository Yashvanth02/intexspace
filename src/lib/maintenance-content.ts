import type { ContentField } from "./content-types";

export const maintenanceDefaults: Record<string, string> = {
  pageTitle: "Intexspace Solutions — Back shortly", pageDescription: "Intexspace Solutions Pvt Ltd. Design, interiors, MEP and turnkey project delivery across India. Our site is being rebuilt — call 044 4280 0562 or email admin@intexspace.com.",
  brand: "INTEXSPACE", heading: "We’re redrawing our space. Back shortly.",
  stampTop: "Under", stampBottom: "Construction", stampNote: "Site relaunching soon",
  clientLabel: "Client", client: "Intexspace Solutions Pvt Ltd", scopeLabel: "Scope", scope: "Design · Interiors · MEP · Delivery",
  studioLabel: "Studio", address: "#888 Munusamy Salai, K.K. Nagar West\nChennai 600078",
  callLabel: "Call", phone: "044 4280 0562", phoneLink: "tel:+914442800562", mobile: "93601 26623", mobileLink: "tel:+919360126623",
  emailLabel: "Email", email: "admin@intexspace.com", emailLink: "mailto:admin@intexspace.com",
  background: "radial-gradient(ellipse at 50% 42%, rgba(97, 83, 40, 0.16), transparent 62%), #0b0b0b",
  photo1: "/images/project-cruise-terminal.jpg", caption1: "Cruise Terminal",
  photo2: "/images/project-nbcc-vizag.jpg", caption2: "NBCC Vizag",
  photo3: "/images/project-seafarers-club.jpg", caption3: "Seafarers Club",
  photo4: "/images/project-bungalow-chennai.jpg", caption4: "Bungalow, Chennai",
};
export function maintenanceContent(overrides: Record<string, string> = {}) {
  const values = { ...maintenanceDefaults };
  const fields: ContentField[] = Object.entries(maintenanceDefaults).map(([key, original]) => {
    const id = `maintenance:${key}`;
    const kind = key.startsWith("photo") ? "image" : key.endsWith("Link") ? "link" : key === "background" ? "background-style" : "text";
    values[key] = overrides[id] ?? original;
    return { id, kind, label: key.replace(/([A-Z])/g, " $1"), original, value: values[key], section: key.startsWith("photo") || key.startsWith("caption") ? "Background slideshow" : "Maintenance page" };
  });
  return { values, fields };
}
