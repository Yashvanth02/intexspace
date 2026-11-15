"use client";

import { useEffect, useRef, useState } from "react";
import { publishContentChange, useContentUpdates } from "@/lib/live-content";
import { contentPages, type ContentField } from "@/lib/content-types";
import { validContentValue } from "@/lib/content-validation";
import styles from "./AdminDashboard.module.css";

type Draft = { value: string; file: File | null; base: string };

export function PageContentPanel() {
  const [page, setPage] = useState("index");
  const [fields, setFields] = useState<ContentField[]>([]);
  const [filter, setFilter] = useState("");
  const [kind, setKind] = useState("all");
  const [section, setSection] = useState("all");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [drafts, setDrafts] = useState<Partial<Record<string, Draft>>>({});
  const [saving, setSaving] = useState("");
  const [messages, setMessages] = useState<Record<string, string>>({});
  const request = useRef(0);
  useContentUpdates({ scope: "admin", onChange: () => setRefresh((value) => value + 1) });
  useEffect(() => {
    const controller = new AbortController();
    const id = ++request.current;
    setLoading(true); setError("");
    fetch(`/api/admin/page-content?page=${encodeURIComponent(page)}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message);
        if (id === request.current) setFields(body.fields);
      })
      .catch((err) => { if (err.name !== "AbortError" && id === request.current) setError(err.message); })
      .finally(() => { if (id === request.current && !controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, refresh]);
  useEffect(() => {
    if (!Object.keys(drafts).length) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [drafts]);

  async function save(field: ContentField, reset = false) {
    const key = `${page}:${field.id}`;
    const draft = drafts[key] ?? { value: field.value, base: field.value, file: null };
    if (!reset && !draft.file && (!validContentValue(field.kind, draft.value) || (field.kind === "background-style" && !CSS.supports("background", draft.value)))) {
      setMessages((current) => ({ ...current, [key]: "Enter a valid value before saving." })); return;
    }
    setSaving(key); setMessages((current) => ({ ...current, [key]: "Saving..." }));
    try {
      const body = new FormData(); body.set("page", page); body.set("id", field.id); body.set("value", draft.value); body.set("expected", draft.base);
      if (reset) body.set("reset", "true"); else if (draft.file) body.set("image", draft.file);
      const response = await fetch("/api/admin/page-content", { method: "PUT", body });
      const result = await response.json(); if (!response.ok) throw new Error(result.message || "Unable to save content.");
      setFields((current) => current.map((item) => item.id === field.id ? { ...item, value: result.value } : item));
      setDrafts((current) => { const next = { ...current }; delete next[key]; return next; });
      setMessages((current) => ({ ...current, [key]: "Saved" })); publishContentChange();
    } catch (err) { setMessages((current) => ({ ...current, [key]: err instanceof Error ? err.message : "Could not save." })); }
    finally { setSaving(""); }
  }
  const visible = (field: ContentField) => (kind === "all" || field.kind === kind) && (section === "all" || section === field.section) && `${field.label} ${field.value} ${field.kind} ${field.section}`.toLowerCase().includes(filter.toLowerCase());
  const change = (field: ContentField, patch: Partial<Draft>) => {
    const key = `${page}:${field.id}`;
    setDrafts((current) => ({ ...current, [key]: { value: field.value, file: null, base: field.value, ...current[key], ...patch } }));
    setMessages((current) => ({ ...current, [key]: "Unsaved" }));
  };
  return <section className={styles.panel}>
    <div className={styles.contentToolbar}>
      <label className={styles.field}>Page<select disabled={!!saving} value={page} onChange={(event) => { setFields([]); setPage(event.target.value); setSection("all"); setFilter(""); }}>{contentPages.map((item) => <option key={item} value={item}>{item === "index" ? "Home" : item[0].toUpperCase() + item.slice(1).replace(/-/g, " ")}</option>)}</select></label>
      <label className={styles.field}>Search<input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Find content" /></label>
      <label className={styles.field}>Content type<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="all">All content</option><option value="text">Text</option><option value="image">Images</option><option value="background">Background images</option><option value="background-style">Background colors and gradients</option><option value="link">Links</option><option value="attribute">Alt text and labels</option><option value="media">Embedded media</option></select></label>
      <label className={styles.field}>Section<select value={section} onChange={(event) => setSection(event.target.value)}><option value="all">All sections</option>{Array.from(new Set(fields.map((field) => field.section))).sort().map((name) => <option value={name} key={name}>{name}</option>)}</select></label>
    </div>
    {loading && <p role="status">Loading content...</p>}{error && <p role="alert">{error}</p>}
    {!loading && !error && <p className={styles.contentCount}>{fields.filter(visible).length} {fields.filter(visible).length === 1 ? "field" : "fields"}{Object.keys(drafts).length ? ` · ${Object.keys(drafts).length} unsaved` : ""}</p>}
    <div className={styles.contentList}>{fields.map((field) => {
      const key = `${page}:${field.id}`, draft = drafts[key];
      const image = field.kind === "image" || field.kind === "background";
      return <details hidden={!visible(field)} className={styles.contentField} key={key} open={field.label === "Hero background"}>
        <summary><strong>{field.label.replace(/^H[1-6](?: - .*)?$/, "Heading").replace(/^(P|SPAN|DIV)(?: - .*)?$/, "Text").replace(/^A(?: - .*)?$/, "Link label")}</strong><span>{field.section}</span><small>{field.value.slice(0, 100) || "No image"}</small></summary>
        <label className={styles.field}>{field.label}{field.kind === "text" || field.kind === "background-style" ? <textarea disabled={saving === key} value={draft?.value ?? field.value} onChange={(event) => change(field, { value: event.target.value })} rows={3} /> : <input disabled={saving === key} value={draft?.value ?? field.value} onChange={(event) => change(field, { value: event.target.value })} />}</label>
        {image && <>{field.value && <img loading="lazy" className={styles.contentPreview} src={field.value} alt="Saved image" />}<label className={styles.field}>Upload image<input key={`${key}:${messages[key] === "Saved"}`} disabled={!!saving} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml" onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          if (file && file.size > 10 * 1024 * 1024) { setMessages((current) => ({ ...current, [key]: "Choose an image under 10 MB." })); event.target.value = ""; return; }
          change(field, { file });
        }} /></label>{draft?.file && <span>{draft.file.name}</span>}</>}
        <div className={styles.contentActions}><button className={styles.button} type="button" disabled={!!saving} onClick={() => void save(field)}>Save</button><button className={styles.button} type="button" disabled={!!saving} onClick={() => void save(field, true)}>Restore Default</button>{draft && <button className={styles.button} disabled={!!saving} type="button" onClick={() => { setDrafts((current) => { const next = { ...current }; delete next[key]; return next; }); setMessages((current) => ({ ...current, [key]: "" })); }}>Discard Draft</button>}<span role="status">{messages[key]}</span></div>
      </details>;
    })}</div>
  </section>;
}
