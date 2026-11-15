export type ContentKind = "text" | "image" | "background" | "link" | "attribute" | "media" | "background-style";
export type ContentField = {
  id: string;
  kind: ContentKind;
  label: string;
  original: string;
  value: string;
  section: string;
};
