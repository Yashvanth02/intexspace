import { load } from "cheerio";

export const sampleTestimonials = [
  {
    company: "Northline Workspaces",
    project: "Workplace fit-out",
    quote: "From the first layout to the final handover, everything felt clear and well coordinated. Our new office is welcoming, practical and built around how we work.",
  },
  {
    company: "Cedarwell Healthcare",
    project: "Clinic interiors",
    quote: "Thoughtful planning and attention to the small details made all the difference. The finished space feels calm and comfortable for both our team and our visitors.",
  },
  {
    company: "Bluehaven Ventures",
    project: "Commercial interiors",
    quote: "We wanted a refined space that worked just as well day to day. The design, materials and finishing came together beautifully, with clear updates throughout.",
  },
];

export function applySampleTestimonials(html: string) {
  return html.replace(/(<!-- Our Testimonials Section Start -->)([\s\S]*?)(<!-- Our Testimonials Section End -->)/, (_match, start, content, end) => {
    const $ = load(content, null, false);
    const section = $(".our-testimonials");
    if (!section.length) return `${start}${content}${end}`;
    section.find(".section-title h3").text("Sample Reviews");
    section.find(".section-title h2").text("Spaces That Work Better");
    section.find(".testimonial-sample-note").remove();
    section.find(".section-title").append('<p class="testimonial-sample-note">Illustrative reviews from fictional companies, not verified client testimonials.</p>');
    section.find(".testimonial-item").each((index, element) => {
      const review = sampleTestimonials[index % sampleTestimonials.length];
      const card = $(element);
      card.find(".testimonial-item-content p").text(`"${review.quote}"`);
      card.find(".testimonial-author-content h3").text(review.company);
      card.find(".testimonial-author-content p").text(`Fictional sample | ${review.project}`);
    });
    section.find(".testimonial-client-box-content h3").text("Illustrative project experiences");
    section.find(".testimonial-client-box .add-more h3").text(String(sampleTestimonials.length));
    section.find(".section-footer-text ul").remove();
    return `${start}${$.html()}${end}`;
  });
}
