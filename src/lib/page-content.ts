import "server-only";
import { createHash } from "crypto";
import { load } from "cheerio";
import { readFileSync } from "fs";
import path from "path";
import postcss, { type Rule } from "postcss";
import type { ContentField } from "./content-types";

export type { ContentField } from "./content-types";

const stylesheet = postcss.parse(readFileSync(path.join(process.cwd(), "public/css/custom.css"), "utf8"));
const globalStyles = postcss.parse(readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8"));

export function editPageContent(html: string, overrides: Record<string, string> = {}) {
  const $ = load(html, null, false);
  const fields: ContentField[] = [];
  const seen = new Map<string, number>();
  function field(kind: ContentField["kind"], label: string, original: string, section = "Page") {
    const fingerprint = createHash("sha256").update(`${kind}\0${label}\0${original}`).digest("hex").slice(0, 20);
    const occurrence = seen.get(fingerprint) ?? 0;
    seen.set(fingerprint, occurrence + 1);
    const id = `${fingerprint}-${occurrence}`;
    const value = Object.hasOwn(overrides, id) ? overrides[id] : original;
    fields.push({ id, kind, label, original, value, section });
    return value;
  }
  $(".hero").first().each((_i, element) => {
    const original = "/images/hero-bg.jpg";
    const value = field("background", "Hero background", original, "Hero");
    if (value !== original) $(element).attr("style", `${$(element).attr("style") || ""};background-image:url(${JSON.stringify(value)})`);
  });
  const cssOverrides: string[] = [];
  const cssUrl = (value: string) => `url(${JSON.stringify(value).replace(/</g, "\\3c ")})`;
  function background(value: string, label: string, section: string, cssFile: boolean) {
    let changed = false, layer = 0;
    const result = value.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi, (_match, quoted, single, bare) => {
      const url = quoted || single || bare;
      const original = cssFile && !/^(?:[a-z]+:|\/|#)/i.test(url) ? new URL(url, "https://content.local/css/custom.css").pathname : url;
      const next = field("background", `${label}${layer++ ? ` (layer ${layer})` : ""}`, original, section);
      if (next !== original) changed = true;
      return cssUrl(next);
    });
    if (!layer) {
      const next = field("background-style", label, value, section);
      return next !== value ? next : null;
    }
    return changed ? result : null;
  }
  function scanStyles(root: postcss.Root, cssFile: boolean) {
    root.walkRules((rule: Rule) => {
      if (cssFile && rule.selector === ".hero" && rule.parent?.type === "root") return;
      const selector = rule.selector;
      const probe = selector.replace(/::[\w-]+(?:\([^)]*\))?|:(?:before|after|hover|active|focus(?:-visible|-within)?|visited|link)\b/g, "");
      try { if (!probe.trim() || (!$(probe).length && !/(^|,)\s*(html|body|:root)\s*(,|$)/.test(selector))) return; } catch { return; }
      const conditions: postcss.AtRule[] = [];
      for (let parent = rule.parent; parent && parent.type !== "root"; parent = parent.parent) {
        if (parent.type === "atrule") conditions.unshift(parent);
      }
      if (conditions.some((condition) => /keyframes$/i.test(condition.name))) return;
      rule.walkDecls(/^background(?:-image|-color)?$/, (declaration) => {
        const context = conditions.map((condition) => `@${condition.name} ${condition.params}`).join(" / ");
        const label = `Background: ${selector}${context ? ` (${context})` : ""}`;
        const value = background(declaration.value, label, "Backgrounds", cssFile);
        if (value === null) return;
        let replacement: postcss.Rule | postcss.AtRule = postcss.rule({ selector });
        replacement.append({ prop: declaration.prop, value, important: true });
        for (const condition of [...conditions].reverse()) {
          const wrapper = postcss.atRule({ name: condition.name, params: condition.params });
          wrapper.append(replacement); replacement = wrapper;
        }
        cssOverrides.push(replacement.toString());
      });
    });
  }
  scanStyles(stylesheet, true);
  scanStyles(globalStyles, false);
  $("style").each((_i, element) => { try { scanStyles(postcss.parse($(element).html() || ""), false); } catch { /* Retain legacy CSS fragments. */ } });
  $("section, .hero, .page-header, [class^='our-'], .about-us").each((_i, element) => {
    const item = $(element);
    if (item.is(".hero")) return;
    const label = item.attr("id") || item.attr("class") || "Section";
    const value = field("background", `Section background image: ${label}`, "", "Section backgrounds");
    if (value) item.attr("style", `${item.attr("style") || ""};background-image:${cssUrl(value)} !important`);
  });
  $("*").each((_i, element) => {
    if (element.type !== "tag") return;
    const item = $(element);
    if (item.closest("script, style, noscript, svg, .admin-live-gallery-card, .admin-completed-project, .admin-ongoing-project, .project-item, .team-item, .career-job-title, .career-job-meta, .career-job-summary, .career-detail-header h2, .career-detail-header p, .career-detail-grid strong, .career-role-detail > p, .admin-live-vlog-card").length) return;
    const container = item.closest("section, header, footer, .hero, .page-header, template, [class^='our-'], .about-us");
    const section = container.is("template") ? "Project details dialog" : container.is("header") ? "Header" : container.is("footer") ? "Footer" : container.find("h1,h2,h3").first().text().trim().slice(0, 60) || "Page";
    if (item.attr("style") && /background/i.test(item.attr("style")!)) {
      try {
        const root = postcss.parse(`x{${item.attr("style")}}`);
        root.walkDecls(/^background(?:-image|-color)?$/, (declaration) => {
          const value = background(declaration.value, `Inline background: ${item.attr("id") || item.attr("class") || element.tagName}`, section, false);
          if (value !== null) declaration.value = value;
        });
        if (root.first?.type === "rule") item.attr("style", root.first.nodes.map((node) => node.toString()).join(";"));
      } catch { /* Retain malformed legacy inline styles. */ }
    }
    if (element.tagName === "a" && item.attr("href") && !item.is("[data-project-trigger], [data-bs-toggle], [data-toggle]") && !item.closest(".career-role-detail").length) {
      const original = item.attr("href")!;
      if (!/^javascript:/i.test(original)) {
        const value = field("link", `Link: ${item.text().trim().slice(0, 70) || item.attr("aria-label") || "Image"}`, original, section);
        if (value !== original) item.attr("href", value);
      }
    }
    if (element.tagName === "img") {
      const original = item.attr("src");
      if (original) {
        const value = field("image", item.attr("alt") || "Image", original, section);
        if (value !== original) {
          item.attr("src", value).removeAttr("srcset");
        }
      }
    }
    for (const attribute of ["alt", "placeholder", "title", "aria-label"]) {
      if (!item.attr(attribute)) continue;
      const original = item.attr(attribute)!;
      item.attr(attribute, field("attribute", `${attribute}: ${original.slice(0, 70)}`, original, section));
    }
    for (const attribute of element.tagName === "video" ? ["src", "poster"] : ["iframe", "source", "audio"].includes(element.tagName) ? ["src"] : []) {
      if (!item.attr(attribute)) continue;
      const original = item.attr(attribute)!;
      item.attr(attribute, field(attribute === "poster" ? "image" : "media", `${element.tagName} ${attribute}`, original, section));
    }
    const player = item.attr("data-property");
    if (player) {
      const match = player.match(/videoURL\s*:\s*['"]([^'"]+)['"]/);
      if (match) {
        const value = field("media", "Background video URL", match[1], section);
        if (value !== match[1]) item.attr("data-property", player.replace(match[1], value));
      }
    }
    item.contents().each((_j, node) => {
      if (node.type !== "text" || !node.data.trim() || !/[\p{L}\p{N}]/u.test(node.data)) return;
      const original = node.data.trim();
      const label = `${element.tagName.toUpperCase()}${item.attr("class") ? ` - ${item.attr("class")!.split(/\s+/).slice(0, 2).join(" ")}` : ""}`;
      const value = field("text", label, original, section);
      if (value !== original) node.data = node.data.replace(original, value);
    });
  });
  if (cssOverrides.length) $.root().prepend(`<style>${cssOverrides.join("\n")}</style>`);
  return { html: Object.keys(overrides).length ? $.html() : html, fields };
}
