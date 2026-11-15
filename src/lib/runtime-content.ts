export const runtimeDefaults: Record<string, string> = {
  projectTitle: "Intexspace Project",
  projectStatus: "Featured Project",
  projectDescription: "Comprehensive architectural design, turnkey interior execution, and MEP coordination delivered for {title}.",
  projectScope: "Turnkey interior fit-out, architectural detailing, MEP coordination, and site execution.",
  scopeFormat: "Sector: {sector} • Details: {details}",
  projectDelivery: "Delivered on schedule with complete quality control, safety compliance, and operational handover support.",
  projectFacts: "Pan-India Delivery | Turnkey Execution | Quality Assured",
  projectImage: "images/project-overview-image.jpg",
  carouselImage1: "images/project-workplace-fabric.jpg",
  carouselImage2: "images/project-nbcc-vizag.jpg",
  carouselImage3: "images/project-venkateshwara.jpg",
  carouselImage4: "images/project-bungalow-chennai.jpg",
  carouselImage5: "images/project-overview-image.jpg",
  carouselImage6: "images/project-cruise-terminal.jpg",
  carouselImage7: "images/project-seafarers-club.jpg",
  viewDetails: "View details",
  previousItems: "Show previous items",
  nextItems: "Show more items",
  contactSuccess: "Thank you. Your message has been sent.",
  contactError: "Please check the form and try again.",
};
export function runtimeText(key: string, fallback = "") {
  const template = document.getElementById("runtime-copy") as HTMLTemplateElement | null;
  const item = Array.from(template?.content.querySelectorAll<HTMLElement>("[data-runtime-key]") || []).find((element) => element.dataset.runtimeKey === key);
  return item?.querySelector("img")?.getAttribute("src") ?? item?.textContent ?? runtimeDefaults[key] ?? fallback;
}
export const projectModalMarkup = "\n          <div class=\"project-modal-backdrop\" data-project-close></div>\n          <div class=\"project-modal-dialog\">\n            <button class=\"project-modal-close\" type=\"button\" aria-label=\"Close project details\" data-project-close>&times;</button>\n            <div class=\"project-modal-grid\">\n              <div class=\"project-modal-media\"><div class=\"project-modal-image-stack\" id=\"projectModalImages\"></div></div>\n              <div class=\"project-modal-content\">\n                <span class=\"project-modal-status\" id=\"projectModalStatus\"></span>\n                <h2 id=\"projectModalTitle\"></h2>\n                <p id=\"projectModalDescription\"></p>\n                <div class=\"project-modal-facts\" id=\"projectModalFacts\"></div>\n                <div class=\"project-modal-section\"><h3>Project Scope</h3><p id=\"projectModalScope\"></p></div>\n                <div class=\"project-modal-section\"><h3>Delivery Focus</h3><p id=\"projectModalDelivery\"></p></div>\n                <a class=\"btn-default\" href=\"contact.html\">Discuss Similar Work</a>\n              </div>\n            </div>\n          </div>";
export const projectDetails: Record<string, { description?: string; scope?: string; delivery?: string }> = {
      "Bank of Baroda ATM Maintenance": {
        description: "A continuing facility management engagement supporting a large ATM network with responsive maintenance, reporting and issue closure across Tamil Nadu.",
        scope: "Plumbing, electrical, carpentry, civil repairs, periodic support calls and multi-location maintenance coordination.",
        delivery: "Fast response, consistent documentation, minimal operational disruption and dependable service coverage across 500+ ATM sites.",
      },
      "Reserve Bank of India Maintenance": {
        description: "A long-term institutional maintenance relationship covering core building service needs and upkeep coordination over multiple years.",
        scope: "Plumbing, electrical, carpentry and civil maintenance support with recurring inspections and service follow-up.",
        delivery: "Stable service continuity, disciplined execution teams and clear coordination for a high-trust institutional environment.",
      },
      "LIC and PNB Maintenance Support": {
        description: "Institutional maintenance support for banking and insurance facilities with service continuity across active office environments.",
        scope: "General maintenance, civil finishing, electrical and plumbing assistance, carpentry and branch-level support.",
        delivery: "Reliable planned and reactive support shaped around client operations, uptime and neat closure of maintenance requirements.",
      },
      "Dena Bank | Gujarat | 2017-18": {
        description: "Turnkey branch interior fit-out, MEP setup, and architectural execution delivered with strict adherence to public banking standards.",
        scope: "Civil finishing, false ceiling, modular banking counters, electrical wiring, and networking setup.",
        delivery: "Delivered on schedule with complete quality inspection, regulatory compliance, and seamless operational handover.",
      },
      "Canara Bank | Teynampet | 2020-21": {
        description: "Complete modern branch renovation and interior MEP execution optimized for customer workflow and staff security.",
        scope: "Turnkey interior fit-out, acoustic partitioning, safety grills, lighting design, and HVAC integration.",
        delivery: "Zero downtime handover ensuring uninterrupted banking services and premium finish.",
      },
      "NBCC - Visakhapatnam Port Authority": {
        description: "Institutional infrastructure and interior development for major government port facilities with maritime-grade specifications.",
        scope: "Structural planning, corrosion-resistant finishes, office layout fit-out, and MEP coordination.",
        delivery: "Precision engineering, strict adherence to PSU norms, and high durability handover.",
      },
    };

