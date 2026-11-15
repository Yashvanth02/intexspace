const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function sourceModule(file) {
  const source = fs.readFileSync(file, "utf8").replace('import "server-only";', "");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const output = {};
  new Function("exports", "require", compiled)(output, require);
  return output;
}
const { editPageContent } = sourceModule("src/lib/page-content.ts");
const { validContentValue } = sourceModule("src/lib/content-validation.ts");
const { maintenanceStyles } = sourceModule("src/lib/maintenance-styles.ts");
const { siteImages } = sourceModule("src/lib/site-images.ts");
const imageFields = editPageContent('<h1>Text</h1><img src="images/service-1.jpg"><img src="images/service-1.jpg"><img src="images/icon-phone.svg"><a href="contact.html">Contact</a>').fields;
const catalog = siteImages("index", imageFields);
assert.equal(catalog.length, 1, "only user-facing photos appear");
assert.equal(catalog[0].keys.length, 2, "repeated photos share one control");
assert.equal(catalog[0].label, "Services Photo");
const maintenance = maintenanceStyles();
assert.ok(maintenance.fields.length > 0);
assert.equal(maintenanceStyles({ [maintenance.fields[0].id]: "#123abc" }).rules[0].value, "#123abc");
const html = `<style>@media(max-width:600px){.test{background:linear-gradient(red,blue)}}.test::before{background-image:url('/images/a.jpg'),url('/images/b.jpg')}</style><div class="hero"><h1>Hello</h1></div><div class="test" style="background-image:url('/images/c.jpg')"><a href="contact.html">Contact</a><img src="/images/x.jpg" alt="Portrait"><input placeholder="Your name"><iframe src="https://example.com/embed"></iframe></div><template><span data-runtime-key="message">Runtime text</span></template>`;
const original = editPageContent(html);
assert.equal(original.html, html, "unedited markup is untouched");
const replacements = {};
for (const field of original.fields) {
  if (field.kind === "background") replacements[field.id] = "/images/new.jpg";
  if (field.kind === "background-style") replacements[field.id] = "#112233";
  if (field.kind === "link") replacements[field.id] = "https://example.com/contact";
  if (field.kind === "text" && field.value === "Runtime text") replacements[field.id] = "Edited runtime";
  if (field.kind === "attribute" && field.original === "Your name") replacements[field.id] = "Full name";
  if (field.kind === "media") replacements[field.id] = "https://example.com/new-embed";
}
const result = editPageContent(html, replacements).html;
for (const value of ["@media", "#112233", "/images/new.jpg", "https://example.com/contact", "Full name", "https://example.com/new-embed", "Edited runtime"]) assert.ok(result.includes(value), value);
assert.ok(original.fields.some((field) => field.label.includes("layer 2")), "all background layers are exposed");
assert.equal(validContentValue("link", "javascript:alert(1)"), false);
assert.equal(validContentValue("link", "//example.com"), false);
assert.equal(validContentValue("link", "/\\example.com"), false);
assert.equal(validContentValue("link", "mailto:hello@example.com"), true);
assert.equal(validContentValue("background-style", "red;}body{display:none"), false);
assert.equal(validContentValue("background-style", "linear-gradient(red, blue)"), true);
console.log("PASS: responsive, inline, layered backgrounds; links; labels; embeds; runtime text; URL and CSS validation.");
