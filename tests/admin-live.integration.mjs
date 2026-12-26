import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { load } from "cheerio";

const validPng = await sharp({ create: { width: 2, height: 2, channels: 4, background: "#478f68" } }).png().toBuffer();

const timestamp = "2026-10-03T00:00:00.000Z";
const heroId = `${createHash("sha256").update("background\0Hero background\0/images/hero-bg.jpg").digest("hex").slice(0, 20)}-0`;
const currentHero = "/images/project-cruise-terminal.jpg";
const project = { id: "live-project", title: "Live Test Project", status: "completed", location: "Chennai", client: "Live Test", category: "airports", year: "2026", summary: "Initial scope", description: "Initial details", imageUrl: "/images/project-cruise-terminal.jpg", updatedAt: timestamp };
const gallery = { id: "live-gallery", title: "Live gallery", imageUrl: "/images/gallery-1.jpg", alt: "Live gallery", category: "Gallery", uploadedAt: timestamp };
const vlog = { id: "live-vlog", title: "Live vlog", details: "Initial vlog", youtubeUrl: "https://www.youtube.com/watch?v=Y-x0efG1seA", thumbnailUrl: "/images/gallery-1.jpg", createdAt: timestamp };
const seed = {
  projects: [project, { ...project, id: "imported-project", title: "Dena Bank | Gujarat | 2017-18", client: "Dena Bank", category: "Banking & Financial Services", location: "Gujarat", year: "2017-18" }],
  gallery: [gallery, { ...gallery, id: "imported-gallery", title: "Imported gallery" }],
  vlogs: [vlog],
  careers: [],
  team: [{ id: "live-team", name: "Live Team Member", designation: "Architect", photoUrl: "/images/team-1.jpg", updatedAt: timestamp }],
  inquiries: [],
  menu: { about: true, projects: true, ongoing: true, careers: true, gallery: true, vlog: true, team: true, contact: true },
  tableRecordIds: { projects: [project.id], gallery: [gallery.id], vlogs: [vlog.id] },
  pageContent: { index: { [heroId]: currentHero } },
};
const projectRow = (p) => ({ id: p.id, title: p.title, status: p.status, location: p.location, client: p.client, category: p.category, year: p.year, summary: p.summary, description: p.description, image_url: p.imageUrl, updated_at: p.updatedAt });
let objects;
let tables;
let failWrites = false;
function reset() {
  objects = new Map([
    ["settings/admin-data.json", structuredClone(seed)],
    ["settings/menu.json", structuredClone(seed.menu)],
    ["settings/site-settings.json", { maintenanceEnabled: false, updatedAt: null }],
  ]);
  tables = { projects: [projectRow(project)], gallery: [{ id: gallery.id, title: gallery.title, image_url: gallery.imageUrl, alt: gallery.alt, category: gallery.category, uploaded_at: gallery.uploadedAt }], vlogs: [{ id: vlog.id, title: vlog.title, details: vlog.details, youtube_url: vlog.youtubeUrl, thumbnail_url: vlog.thumbnailUrl, created_at: vlog.createdAt }] };
  failWrites = false;
}
reset();
const fixture = createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  const raw = bytes.toString();
  const body = raw && request.headers["content-type"]?.includes("application/json") ? JSON.parse(raw) : null;
  const json = (status, value) => { response.writeHead(status, { "Content-Type": "application/json" }); response.end(JSON.stringify(value)); };
  if (url.pathname === "/__test/reset") { reset(); return json(200, { ok: true }); }
  if (url.pathname === "/__test/table") {
    const { table, action, id, patch } = body;
    if (action === "delete") tables[table] = tables[table].filter((row) => row.id !== id);
    else tables[table] = tables[table].map((row) => row.id === id ? { ...row, ...patch } : row);
    return json(200, { ok: true });
  }
  if (url.pathname.startsWith("/storage/v1/object/")) {
    const segments = url.pathname.split("/").slice(5);
    const objectPath = segments.join("/");
    if (request.method === "GET") {
      if (url.pathname.includes("/public/")) {
        const stored = objects.get(url.pathname.split("/").slice(6).join("/"));
        if (stored?.bytes) { response.writeHead(200, { "Content-Type": stored.mime }); response.end(stored.bytes); return; }
        response.writeHead(302, { Location: `${site}/images/team-1.jpg` }); response.end(); return;
      }
      return objects.has(objectPath) ? json(200, objects.get(objectPath)) : json(404, { statusCode: "404", error: "not_found", message: "Object not found" });
    }
    if (request.method === "POST" || request.method === "PUT") {
      if (failWrites && objectPath.startsWith("settings/")) return json(503, { statusCode: "503", error: "unavailable", message: "Fixture write failure" });
      if (body) objects.set(objectPath, body);
      else objects.set(objectPath, { bytes, mime: request.headers["content-type"] });
      return json(200, { Key: `Gallery/${objectPath}`, Id: "fixture-object" });
    }
    if (request.method === "DELETE" && body?.prefixes) body.prefixes.forEach((key) => objects.delete(key));
    return json(200, []);
  }
  if (url.pathname.startsWith("/rest/v1/")) {
    const table = url.pathname.split("/").at(-1);
    if (!tables[table]) return json(404, { message: "Table not found" });
    const filters = [...url.searchParams.entries()].filter(([, value]) => value.startsWith("eq."));
    const id = url.searchParams.get("id")?.replace(/^eq\./, "");
    if (request.method === "GET") {
      const rows = tables[table].filter((row) => filters.every(([key, value]) => String(row[key] ?? "") === value.slice(3)));
      return json(200, request.headers.accept?.includes("vnd.pgrst.object") ? rows[0] ?? null : rows);
    }
    if (request.method === "DELETE") {
      const ids = url.searchParams.get("id")?.match(/^in\.\((.*)\)$/)?.[1].split(",") ?? (id ? [id] : []);
      tables[table] = tables[table].filter((row) => !ids.includes(row.id));
    }
    else if (request.method === "PATCH") tables[table] = tables[table].map((row) => row.id === id ? { ...row, ...body } : row);
    else if (request.method === "POST") {
      for (const row of Array.isArray(body) ? body : [body]) {
        const index = tables[table].findIndex((existing) => existing.id === row.id);
        if (index < 0) tables[table].push(row); else tables[table][index] = row;
      }
    }
    return json(200, []);
  }
  json(404, { message: "Unknown fixture endpoint" });
});
await new Promise((resolve) => fixture.listen(0, "127.0.0.1", resolve));
const backend = `http://127.0.0.1:${fixture.address().port}`;
const port = Number(process.env.INTEGRATION_PORT || 3100);
const site = `http://localhost:${port}`;
const temp = await mkdtemp(path.join(tmpdir(), "intex-live-test-"));
const production = process.argv.includes("--production");
let serverLogs = "";
function startSite() {
  serverLogs = "";
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", production ? "start" : "dev", "-p", String(port)], {
    env: { ...process.env, SUPABASE_URL: backend, SUPABASE_SERVICE_ROLE_KEY: "fixture-service-key", SUPABASE_STORAGE_BUCKET: "Gallery", ADMIN_PASSWORD: "integration-admin", ADMIN_SESSION_SECRET: "fixture-secret", ADMIN_DATA_FILE: path.join(temp, "admin-data.json"), SITE_UNDER_CONSTRUCTION: "true" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (chunk) => { serverLogs += chunk; });
  server.stderr.on("data", (chunk) => { serverLogs += chunk; });
  return server;
}
let child = startSite();
async function stopSite() {
  child.kill("SIGTERM");
  await new Promise((resolve) => child.exitCode !== null ? resolve() : child.once("exit", resolve));
}
async function cleanup() {
  await stopSite();
  fixture.closeAllConnections();
  await new Promise((resolve) => fixture.close(resolve));
  await rm(temp, { recursive: true, force: true });
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let cookie = "";
async function request(url, options = {}, authenticated = true) {
  const response = await fetch(`${site}${url}`, { ...options, headers: { ...(authenticated && cookie ? { Cookie: cookie } : {}), ...options.headers }, signal: AbortSignal.timeout(20000) });
  return response;
}
const mutation = (method, body) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
async function state() {
  const response = await request("/api/admin/state");
  assert.equal(response.status, 200);
  return response.json();
}
const streams = [];
async function watch(scope) {
  const abort = new AbortController();
  const response = await fetch(`${site}/api/site/events?scope=${scope}`, { headers: scope === "admin" ? { Cookie: cookie } : {}, signal: abort.signal });
  assert.equal(response.status, 200);
  const events = [];
  let pending = "";
  const reader = response.body.getReader();
  const task = (async () => {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += new TextDecoder().decode(value);
      let boundary;
      while ((boundary = pending.indexOf("\n\n")) !== -1) {
        const frame = pending.slice(0, boundary);
        pending = pending.slice(boundary + 2);
        const line = frame.split("\n").find((entry) => entry.startsWith("data: "));
        if (line) events.push(JSON.parse(line.slice(6)));
      }
    }
  })().catch((error) => { if (error.name !== "AbortError") throw error; });
  const stream = { events, close: async () => { abort.abort(); await task; } };
  streams.push(stream);
  await until(() => events.length > 0, "initial stream event");
  return stream;
}
async function until(check, description) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) { if (await check()) return; await sleep(100); }
  throw new Error(`Timed out waiting for ${description}`);
}
try {
  await until(() => serverLogs.includes("Ready in"), "Next dev startup");
  assert.equal((await request("/api/admin/settings", {}, false)).status, 401);
  assert.equal((await request("/api/admin/settings", mutation("PUT", { maintenanceEnabled: true, confirmed: true }), false)).status, 401);
  assert.equal((await request("/api/site/events?scope=admin", {}, false)).status, 401);
  const login = await request("/api/admin/login", mutation("POST", { password: "integration-admin" }), false);
  assert.equal(login.status, 200);
  cookie = login.headers.get("set-cookie").split(";")[0];
  let initial = await state();
  assert.equal(initial.projects.length, 2);
  assert.equal(initial.gallery.length, 2);
  assert.equal(initial.vlogs.length, 1);
  assert.equal(initial.settings.maintenanceEnabled, false, "saved false overrides environment true");
  assert.equal((await request("/api/admin/settings", mutation("PUT", { maintenanceEnabled: true }))).status, 400);
  assert.equal((await request("/api/admin/settings", mutation("PUT", { maintenanceEnabled: "true", confirmed: true }))).status, 400);
  assert.equal((await request("/api/admin/site-images?page=index", {}, false)).status, 401);
  const homeImages = (await (await request("/api/admin/site-images?page=index")).json()).images;
  const heroField = homeImages.find((image) => image.label === "Hero Background");
  const serviceImage = homeImages.find((image) => image.label === "Services Photo");
  assert.ok(heroField && serviceImage);
  assert.equal(heroField.value, currentHero);
  assert.equal(heroField.defaultValue, currentHero, "an existing customized photo is the default, not the template photo");
  assert.equal(homeImages.filter((image) => image.label === "Services Photo").length, 1, "shared service photos are grouped");
  assert.ok(homeImages.every((image) => !("kind" in image) && !("keys" in image)));
  const imageRequest = (id, reset = false, page = "index", expected) => {
    const body = new FormData(); body.set("page", page); body.set("id", id);
    if (reset) body.set("reset", "true"); else body.set("image", new File([validPng], "photo.png", { type: "image/png" }));
    if (expected !== undefined) body.set("expected", expected);
    return { method: "PUT", body };
  };
  const textAttempt = new FormData(); textAttempt.set("page", "index"); textAttempt.set("id", "meta:title"); textAttempt.set("value", "Unwanted text change");
  assert.equal((await request("/api/admin/site-images", { method: "PUT", body: textAttempt })).status, 400, "non-image content cannot be edited");
  const heroUpload = await request("/api/admin/site-images", imageRequest(heroField.id));
  assert.equal(heroUpload.status, 200);
  const heroResult = await heroUpload.json();
  const uploadedHeroUrl = heroResult.value;
  assert.equal(heroResult.defaultValue, currentHero);
  const uploadedBytes = await fetch(uploadedHeroUrl);
  assert.equal(uploadedBytes.headers.get("content-type"), "image/webp");
  assert.equal((await sharp(Buffer.from(await uploadedBytes.arrayBuffer())).metadata()).width, 2);
  assert.ok((await (await request("/")).text()).includes(uploadedHeroUrl));
  const conflict = await request("/api/admin/site-images", imageRequest(heroField.id, false, "index", "Stale image"));
  assert.equal(conflict.status, 409);
  const invalidUpload = new FormData(); invalidUpload.set("page", "index"); invalidUpload.set("id", heroField.id);
  invalidUpload.set("image", new File(["not an image"], "bad.png", { type: "image/png" }));
  assert.equal((await request("/api/admin/site-images", { method: "PUT", body: invalidUpload })).status, 400);
  failWrites = true;
  assert.equal((await request("/api/admin/site-images", imageRequest(heroField.id))).status, 500);
  failWrites = false;
  assert.equal((await (await request("/api/admin/site-images?page=index")).json()).images.find((image) => image.id === heroField.id).value, uploadedHeroUrl);
  const servicesUpload = await request("/api/admin/site-images", imageRequest(serviceImage.id));
  assert.equal(servicesUpload.status, 200);
  const servicesUrl = (await servicesUpload.json()).value;
  const renderedHome = load(await (await request("/")).text());
  assert.ok(renderedHome("img").filter((_index, image) => renderedHome(image).attr("src") === servicesUrl).length >= 2, "shared image changes update every copy");
  const reviewSection = renderedHome(".our-testimonials");
  assert.ok(reviewSection.find(".testimonial-sample-note").text().includes("not verified client testimonials"));
  assert.equal(reviewSection.find(".testimonial-author-content p").filter((_index, element) => renderedHome(element).text().includes("Fictional sample")).length, 3);
  assert.ok(reviewSection.text().includes("Northline Workspaces") && !reviewSection.text().includes("4.9"));
  assert.equal((await request("/api/admin/site-images", imageRequest(heroField.id, true, "index", "Stale photo"))).status, 409, "stale resets cannot overwrite newer images");
  failWrites = true;
  assert.equal((await request("/api/admin/site-images", imageRequest(heroField.id, true))).status, 500);
  failWrites = false;
  assert.equal((await (await request("/api/admin/site-images?page=index")).json()).images.find((image) => image.id === heroField.id).value, uploadedHeroUrl, "a failed reset leaves the published image unchanged");
  const secondHero = await (await request("/api/admin/site-images", imageRequest(heroField.id))).json();
  assert.equal(secondHero.defaultValue, currentHero, "repeated uploads cannot replace the default");
  await stopSite();
  child = startSite();
  await until(() => serverLogs.includes("Ready in"), "restart for saved defaults");
  const restartedHero = (await (await request("/api/admin/site-images?page=index")).json()).images.find((image) => image.id === heroField.id);
  assert.equal(restartedHero.defaultValue, currentHero, "the default survives a server restart");
  const servicesReset = await request("/api/admin/site-images", imageRequest(serviceImage.id, true));
  assert.equal(servicesReset.status, 200);
  assert.equal((await servicesReset.json()).value, serviceImage.value);
  const heroReset = await request("/api/admin/site-images", imageRequest(heroField.id, true));
  assert.equal(heroReset.status, 200);
  assert.equal((await heroReset.json()).value, currentHero);
  const resetHome = load(await (await request("/")).text());
  assert.ok(resetHome(".hero").attr("style").includes(currentHero), "the client returns to the previously published image");
  assert.ok(resetHome("img").filter((_index, image) => resetHome(image).attr("src") === serviceImage.value).length >= 2, "reset restores every copy of a shared image");
  const maintenanceImages = (await (await request("/api/admin/site-images?page=under-construction")).json()).images;
  assert.equal(maintenanceImages.length, 4, "maintenance exposes only slideshow photos");
  assert.equal((await request("/api/admin/site-images", imageRequest(maintenanceImages[0].id, false, "under-construction"))).status, 200);
  assert.ok((await (await request("/under-construction")).text()).includes("site-content/"));
  assert.equal((await request("/api/admin/site-images", imageRequest(maintenanceImages[0].id, true, "under-construction"))).status, 200);
  const publicStream = await watch("public");
  const adminStream = await watch("admin");
  const publicRevision = publicStream.events.at(-1).revision;
  const adminCount = adminStream.events.length;
  assert.equal((await request("/api/inquiries", mutation("POST", { name: "Fixture visitor", email: "private@example.test", phone: "1234567890", message: "Private message" }), false)).status, 200);
  await until(() => adminStream.events.length > adminCount, "admin inquiry notification");
  assert.equal(publicStream.events.at(-1).revision, publicRevision, "private inquiries do not refresh public pages");
  assert.deepEqual(Object.keys(publicStream.events.at(-1)).sort(), ["maintenanceEnabled", "revision"]);
  const updates = publicStream.events.length;
  assert.equal((await request("/api/admin/projects/live-project", mutation("PUT", { title: "Updated Live Project", summary: "Updated scope", status: "ongoing" }))).status, 200);
  await until(() => publicStream.events.length > updates, "public project notification");
  const projectsPage = await (await request("/projects.html")).text();
  assert.ok(projectsPage.includes("Updated Live Project"), "ongoing projects remain visible on Projects");
  const projectsDom = load(projectsPage);
  assert.equal(
    projectsDom(".project-item h2").filter((_index, heading) => projectsDom(heading).text().trim() === "Updated Live Project").length,
    1,
    "categorized projects render once",
  );
  const ongoingPage = await (await request("/ongoing.html")).text();
  const pageHeaderEnd = ongoingPage.indexOf("<!-- Page Header Section End -->");
  const tickerStart = ongoingPage.indexOf("<!-- Scrolling Ticker Section Start -->");
  assert.ok(pageHeaderEnd >= 0 && tickerStart > pageHeaderEnd, "Ongoing includes the shared ticker below its page header");
  assert.ok(ongoingPage.includes("Updated Live Project"), "Ongoing shows current ongoing project data");
  assert.equal((ongoingPage.match(/class="[^"]*intex-project-section/g) || []).length, 1, "Ongoing replaces the template project list");
  assert.equal((await state()).projects.find((row) => row.id === "live-project").summary, "Updated scope");
  assert.equal((await request("/api/admin/gallery/live-gallery", mutation("PUT", { title: "Updated gallery", alt: "Updated image", category: "Gallery" }))).status, 200);
  assert.ok((await (await request("/gallery.html")).text()).includes('alt="Updated image"'));
  const replacement = new FormData(); replacement.set("title", "Replaced gallery"); replacement.set("alt", "Replacement image"); replacement.set("category", "Gallery"); replacement.set("image", new File([validPng], "replacement.png", { type: "image/png" }));
  const replaced = await request("/api/admin/gallery/live-gallery", { method: "PUT", body: replacement });
  assert.equal(replaced.status, 200);
  assert.notEqual((await replaced.json()).gallery.find((item) => item.id === "live-gallery").imageUrl, gallery.imageUrl);
  assert.ok((await (await request("/gallery.html")).text()).includes('alt="Replacement image"'));
  const form = new FormData();
  form.set("title", "Updated vlog"); form.set("details", "Updated video details"); form.set("youtubeUrl", vlog.youtubeUrl);
  assert.equal((await request("/api/admin/vlogs/live-vlog", { method: "PUT", body: form })).status, 200);
  assert.ok((await (await request("/vlog.html")).text()).includes("Updated vlog"));
  const created = await request("/api/admin/projects", mutation("POST", { ...project, title: "Created project" }));
  assert.equal(created.status, 200);
  const createdData = await created.json();
  assert.equal(createdData.projects.length, 3, "SQL insert and shared store must not duplicate a new project");
  const createdId = createdData.projects.find((row) => row.title === "Created project").id;
  assert.equal((await request(`/api/admin/projects/${createdId}`, { method: "DELETE" })).status, 200);
  const imageFile = () => new File([validPng], "fixture.png", { type: "image/png" });
  const upload = new FormData(); upload.set("images", imageFile());
  const galleryUpload = await request("/api/admin/gallery", { method: "POST", body: upload });
  assert.equal(galleryUpload.status, 200);
  const uploadedData = await galleryUpload.json();
  assert.equal(uploadedData.gallery.length, 3, "upload response retains imports without duplicate SQL records");
  const uploadId = uploadedData.gallery.find((row) => row.title === "fixture.png").id;
  assert.equal((await request(`/api/admin/gallery/${uploadId}`, { method: "DELETE" })).status, 200);
  const projectImages = () => {
    const form = new FormData();
    form.set("title", "Updated Live Project");
    form.set("status", "ongoing");
    form.set("category", "Airports");
    form.append("images", imageFile());
    form.append("images", imageFile());
    form.append("images", imageFile());
    return form;
  };
  assert.equal((await request("/api/admin/projects/live-project", { method: "PUT", body: projectImages() })).status, 200);
  const projectGalleryCount = (await state()).gallery.length;
  assert.equal(projectGalleryCount, 4, "project extras are added to the gallery");
  assert.equal((await request("/api/admin/projects/live-project", { method: "PUT", body: projectImages() })).status, 200);
  assert.equal((await state()).gallery.length, projectGalleryCount, "replacing project images removes the prior gallery set");
  assert.equal(tables.gallery.filter((image) => image.alt === "Updated Live Project").length, 2);
  const member = new FormData(); member.set("name", "Edited Team Member"); member.set("designation", "Architect"); member.set("photo", imageFile());
  assert.equal((await request("/api/admin/team/live-team", { method: "PUT", body: member })).status, 200);
  assert.ok((await (await request("/team.html")).text()).includes("Edited Team Member"));
  const firstPhoto = (await state()).team[0].photoUrl;
  assert.equal((await request("/api/admin/team/live-team", { method: "PUT", body: member })).status, 200);
  assert.notEqual((await state()).team[0].photoUrl, firstPhoto, "replaced photos use a fresh URL instead of cached bytes");
  const careerResponse = await request("/api/admin/careers", mutation("POST", { title: "Live hiring role", isOpen: true, description: "Initial role" }));
  assert.equal(careerResponse.status, 200);
  const careerId = (await careerResponse.json()).careers.find((row) => row.title === "Live hiring role").id;
  assert.ok((await (await request("/careers.html")).text()).includes("Live hiring role"));
  assert.equal((await request(`/api/admin/careers/${careerId}`, mutation("PUT", { title: "Edited hiring role", description: "Edited role", applicationUrl: "https://example.com/apply" }))).status, 200);
  assert.ok((await (await request("/careers.html")).text()).includes("Edited hiring role"));
  assert.ok((await (await request("/careers.html")).text()).includes('href="https://example.com/apply"'));
  assert.equal((await request(`/api/admin/careers/${careerId}`, { method: "DELETE" })).status, 200);
  assert.ok(!(await (await request("/careers.html")).text()).includes("Edited hiring role"));
  await Promise.all(["Concurrent A", "Concurrent B"].map((title) => request("/api/admin/careers", mutation("POST", { title, isOpen: true }))));
  assert.equal((await state()).careers.length, 2, "concurrent saves retain both roles");
  failWrites = true;
  const failure = await request("/api/admin/careers", mutation("POST", { title: "Must not save" }));
  assert.notEqual(failure.status, 200, "failed remote persistence cannot report success");
  failWrites = false;
  assert.ok(!(await state()).careers.some((role) => role.title === "Must not save"));
  assert.equal((await request("/api/admin/menu", mutation("PUT", { slug: "gallery", enabled: false }))).status, 200);
  assert.equal((await request("/gallery.html")).status, 404);
  assert.equal((await request("/api/admin/menu", mutation("PUT", { slug: "gallery", enabled: true }))).status, 200);
  const beforeMaintenance = publicStream.events.length;
  assert.equal((await request("/api/admin/settings", mutation("PUT", { maintenanceEnabled: true, confirmed: true }))).status, 200);
  await until(() => publicStream.events.length > beforeMaintenance && publicStream.events.at(-1).maintenanceEnabled, "maintenance notification");
  const maintenanceHtml = await (await request("/about.html")).text();
  assert.ok(maintenanceHtml.includes("redrawing our space"));
  assert.ok(!maintenanceHtml.includes('href="/css/custom.css"'), "maintenance omits the legacy theme");
  assert.equal((await request("/admin")).status, 200);
  assert.equal((await request("/js/function.js")).status, 200);
  assert.equal((await request("/css/custom.css")).status, 200);
  assert.equal((await state()).settings.maintenanceEnabled, true);
  assert.equal((await request("/api/admin/settings", mutation("PUT", { maintenanceEnabled: false, confirmed: true }))).status, 200);
  assert.ok((await (await request("/about.html")).text()).includes('href="/css/custom.css"'));
  await until(() => publicStream.events.at(-1).maintenanceEnabled === false, "maintenance disabled notification");
  // Database changes bypassing the admin are still observed by the stream.
  const directCount = publicStream.events.length;
  tables.vlogs[0].title = "Database vlog change";
  await until(async () => publicStream.events.length > directCount && (await state()).vlogs[0]?.title === "Database vlog change", "direct database notification");
  assert.ok((await (await request("/vlog.html")).text()).includes("Database vlog change"));
  tables.vlogs = [];
  await until(async () => (await state()).vlogs.length === 0, "database deletion");
  assert.ok(!(await (await request("/vlog.html")).text()).includes("Database vlog change"));
  assert.equal((await request("/api/admin/team/live-team", { method: "DELETE" })).status, 200);
  const teamHtml = await (await request("/team.html")).text();
  assert.ok(!teamHtml.includes("Edited Team Member") && !teamHtml.includes('src="images/team-1.jpg"'), "removing the final team member cannot restore template members");
  assert.equal((await request("/api/admin/projects/live-project", { method: "DELETE" })).status, 200);
  assert.equal((await state()).projects.length, 1, "imported records survive database-backed deletions");
  assert.ok(!(await (await request("/projects.html")).text()).includes("Updated Live Project"));
  assert.equal((await request("/api/admin/projects/imported-project", mutation("PUT", { title: "Edited imported bank" }))).status, 200);
  const importedHtml = await (await request("/projects.html")).text();
  assert.ok(importedHtml.includes("Edited imported bank") && !importedHtml.includes("Dena Bank | Gujarat | 2017-18"), "category cards use edited admin records, not template copies");
  assert.equal((await request("/api/admin/projects/imported-project", { method: "DELETE" })).status, 200);
  const emptyProjectsHtml = await (await request("/projects.html")).text();
  assert.ok(!emptyProjectsHtml.includes("Edited imported bank") && !emptyProjectsHtml.includes("Dena Bank | Gujarat | 2017-18"), "deleted imported projects cannot return from the template");
  assert.equal((await request("/api/admin/gallery/live-gallery", { method: "DELETE" })).status, 200);
  assert.equal((await state()).gallery.length, 3, "project gallery images remain independently published after project deletion");
  for (const stream of streams) await stream.close();
  console.log("PASS: auth, validation, maintenance gating, all content modules, live events, direct database edits/deletes, concurrent saves, failure handling, private inquiries, and imported content preservation.");
  if (process.argv.includes("--serve")) {
    await stopSite();
    reset();
    await rm(path.join(temp, "admin-data.json"), { force: true });
    child = startSite();
    await until(() => serverLogs.includes("Ready in"), "fresh browser fixture startup");
    console.log(`Browser fixture ready: ${site}/admin | password: integration-admin | backend: ${backend}`);
    await new Promise((resolve) => { process.once("SIGINT", resolve); process.once("SIGTERM", resolve); });
  }
} catch (error) {
  console.error(error);
  console.error(serverLogs.slice(-7000));
  process.exitCode = 1;
} finally {
  for (const stream of streams) await stream.close().catch(() => {});
  await cleanup();
}
