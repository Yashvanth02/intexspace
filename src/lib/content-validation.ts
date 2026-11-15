import type { ContentKind } from "./content-types";

export function validContentValue(kind: ContentKind, value: string) {
  if (value.length > 10000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) return false;
  if (kind === "text" || kind === "attribute") return true;
  if (kind === "background" && value === "") return true;
  if (kind === "media" && /["'`]/.test(value)) return false;
  if (kind === "background-style") return !/[;{}<>\\]/.test(value) && !/url\s*\(|expression\s*\(|!important/i.test(value) && value.length <= 1000;
  if (kind === "link" && /^(mailto:|tel:|#)/i.test(value)) return !/[\x00-\x1f<>\\]/.test(value);
  if (/[\x00-\x20<>\\]/.test(value)) return false;
  if (/^https?:\/\//i.test(value)) {
    try { const url = new URL(value); return Boolean(url.hostname) && !url.username && !url.password; } catch { return false; }
  }
  return /^(\/(?!\/)|[a-z0-9][a-z0-9._/-]*(?:[?#]|$))/i.test(value) && !/^[^/?#]*:/.test(value);
}
