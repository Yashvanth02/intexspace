"use client";

import { useEffect, useRef, useState } from "react";
import { publishContentChange } from "@/lib/live-content";
import { imagePages, type SiteImage } from "@/lib/site-images";
import styles from "./AdminDashboard.module.css";

type Collection = "projects" | "gallery" | "team" | "vlogs";
const collections: Record<string, { tab: Collection; label: string }> = {
  projects: { tab: "projects", label: "Project Photos" }, ongoing: { tab: "projects", label: "Project Photos" },
  gallery: { tab: "gallery", label: "Gallery Photos" }, team: { tab: "team", label: "Team Photos" },
  vlog: { tab: "vlogs", label: "Video Thumbnails" },
};

export function SiteImagesPanel({ openCollection }: { openCollection: (tab: Collection) => void }) {
  const [page, setPage] = useState("index");
  const [images, setImages] = useState<SiteImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setImages([]);
    fetch(`/api/admin/site-images?page=${encodeURIComponent(page)}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.message || "Unable to load images."); if (!controller.signal.aborted) setImages(body.images); })
      .catch((err) => { if (err.name !== "AbortError") setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, refresh]);
  const sections = [...new Set(images.map((image) => image.section))];
  const collection = collections[page];
  return <div className={styles.imageManager}>
    <div className={styles.imageToolbar}>
      <label className={styles.field}>Page<select disabled={busy} value={page} onChange={(event) => setPage(event.target.value)}>{imagePages.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <div className={styles.imageToolbarActions}>{collection && <button className={styles.button} type="button" disabled={busy} onClick={() => openCollection(collection.tab)}>{collection.label}</button>}<a className={styles.secondaryButton} href={page === "index" ? "/" : page === "under-construction" ? "/under-construction" : `/${page}.html`} target="_blank" rel="noopener noreferrer">View Page</a></div>
    </div>
    {loading && <p role="status">Loading images...</p>}
    {error && <div role="alert"><p>{error}</p><button className={styles.button} type="button" onClick={() => setRefresh((value) => value + 1)}>Try Again</button></div>}
    {!loading && !error && !images.length && <p>No page images.</p>}
    {sections.map((section) => <section className={styles.imageSection} key={section}>
      <h2>{section}</h2><div className={styles.imageGrid}>{images.filter((image) => image.section === section).map((image) => <ImageEditor key={`${page}:${image.id}`} page={page} image={image} busy={busy} setBusy={setBusy} onSaved={(value, defaultValue) => setImages((current) => current.map((item) => item.id === image.id ? { ...item, value, defaultValue } : item))} />)}</div>
    </section>)}
  </div>;
}

function ImageEditor({ page, image, busy, setBusy, onSaved }: { page: string; image: SiteImage; busy: boolean; setBusy: (value: boolean) => void; onSaved: (value: string, defaultValue: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  async function save(reset = false) {
    if (!reset && !file) return;
    setBusy(true); setFailed(false); setMessage(reset ? "Restoring default..." : "Saving...");
    try {
      const body = new FormData(); body.set("page", page); body.set("id", image.id); body.set("expected", image.value);
      if (reset) body.set("reset", "true"); else if (file) body.set("image", file);
      const response = await fetch("/api/admin/site-images", { method: "PUT", body });
      const result = await response.json(); if (!response.ok) throw new Error(result.message || "Unable to save this image.");
      onSaved(result.value, result.defaultValue); setFile(null); if (input.current) input.current.value = "";
      setMessage(reset ? "Default image restored" : "Image saved"); publishContentChange();
    } catch (err) { setFailed(true); setMessage(err instanceof Error ? err.message : "Unable to save this image."); }
    finally { setBusy(false); }
  }
  return <article className={styles.imageCard}>
    <div className={styles.imageFrame}><img loading="lazy" src={preview || image.value} alt={image.label} /></div>
    <div className={styles.imageCardBody}><h3>{image.label}</h3>
      <input className={styles.imageFileInput} ref={input} disabled={busy} tabIndex={-1} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml" aria-label={`Choose ${image.label}`} onChange={(event) => {
        const selected = event.target.files?.[0] ?? null;
        if (selected && selected.size > 10 * 1024 * 1024) { setFailed(true); setMessage("Choose an image under 10 MB."); event.target.value = ""; return; }
        setFile(selected); setFailed(false); setMessage("");
      }} />
      {file && <span className={styles.imageFilename} title={file.name}>{file.name}</span>}
      <div className={styles.imageActions}>
        <button className={styles.button} disabled={busy} type="button" onClick={() => input.current?.click()}>{file ? "Choose Another" : "Change Image"}</button>
        {file && <button className={styles.button} disabled={busy} type="button" onClick={() => void save()}>Save Image</button>}
        {file && <button className={styles.imageReset} disabled={busy} type="button" onClick={() => { setFile(null); setMessage(""); if (input.current) input.current.value = ""; }}>Cancel</button>}
        <button className={styles.imageReset} disabled={busy || (!file && image.value === image.defaultValue)} type="button" aria-label={`Reset ${image.label} to Default`} onClick={() => void save(true)}>Reset to Default</button>
      </div>
      {message && <p className={failed ? styles.imageError : styles.imageStatus} role={failed ? "alert" : "status"}>{message}</p>}
    </div>
  </article>;
}
