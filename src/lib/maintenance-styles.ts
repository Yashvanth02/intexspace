import "server-only";
import { readFileSync } from "fs";
import path from "path";
import postcss from "postcss";
import type { ContentField } from "./content-types";

const sheet = postcss.parse(readFileSync(path.join(process.cwd(), "src/components/UnderConstruction.module.css"), "utf8"));
export type MaintenanceStyle = { selector: string; property: string; value: string; conditions: Array<{ name: string; params: string }> };
export function maintenanceStyles(overrides: Record<string, string> = {}) {
  const fields: ContentField[] = [], rules: MaintenanceStyle[] = [];
  sheet.walkRules((rule) => {
    const conditions: MaintenanceStyle["conditions"] = [];
    for (let parent = rule.parent; parent && parent.type !== "root"; parent = parent.parent) if (parent.type === "atrule") conditions.unshift({ name: parent.name, params: parent.params });
    if (conditions.some((condition) => /keyframes$/i.test(condition.name))) return;
    rule.walkDecls(/^background(?:-image|-color)?$/, (declaration) => {
      // The main backdrop has a dedicated field alongside the slideshow.
      if (rule.selector === ".root" && declaration.prop === "background") return;
      const id = `maintenance-css:${rule.selector}:${declaration.prop}:${conditions.map((condition) => condition.params).join(":")}`;
      const value = overrides[id] ?? declaration.value;
      fields.push({ id, kind: "background-style", label: `Background: ${rule.selector}`, section: "Maintenance background layers", original: declaration.value, value });
      if (value !== declaration.value) rules.push({ selector: rule.selector, property: declaration.prop, value, conditions });
    });
  });
  return { fields, rules };
}
