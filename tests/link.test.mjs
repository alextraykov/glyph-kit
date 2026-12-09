// A link that carries its page (0.4.0): spec → link → spec gives the same spec byte for byte; a
// link page escapes every field and loads nothing a spec names; too long a link is refused in plain words.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { LINK_BASE, LINK_LIMIT, decodeSpec, encodeSpec, linkFor } from "../skills/glyph-kit/scripts/link.mjs";
import { pointOf, viewPage } from "../skills/glyph-kit/scripts/render/view.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cli = join(root, "skills/glyph-kit/scripts/glyph-kit.mjs");
const run = (args) => spawnSync("node", [cli, ...args], { encoding: "utf8" });
const examplesDir = join(root, "tools/examples");
const EXAMPLES = readdirSync(examplesDir).flatMap((f) => JSON.parse(readFileSync(join(examplesDir, f), "utf8")));
const LAYOUTS = JSON.parse(readFileSync(join(examplesDir, "layouts.json"), "utf8"));
const funnel = EXAMPLES.find((s) => s.kind === "funnel");

test("every shipped example comes back from its link byte for byte", async () => {
  assert.ok(EXAMPLES.length > 50);
  for (const spec of EXAMPLES) {
    const { link, ok } = await linkFor(spec);
    assert.ok(ok, `${spec.kind}: ${link.length} characters`);
    assert.ok(link.startsWith(`${LINK_BASE}#g1.`));
    assert.match(link.split("#")[1], /^g1\.[A-Za-z0-9_-]+$/, "only characters that survive chat apps and mail");
    assert.equal(JSON.stringify(await decodeSpec(link)), JSON.stringify(spec), spec.kind);
  }
});

test("a list of specs, words in any script and the part after # alone all round-trip", async () => {
  const doc = [funnel, { ...funnel, title: "Inscription → payant, 30 jours · 注册到付费 · ✓" }];
  const hash = await encodeSpec(doc);
  assert.equal(JSON.stringify(await decodeSpec(hash)), JSON.stringify(doc));
  assert.equal(JSON.stringify(await decodeSpec(`#${hash}`)), JSON.stringify(doc));
});

test("the kit's own pages fit in a short link", async () => {
  for (const spec of LAYOUTS) assert.ok((await linkFor(spec)).length < 700, spec.kind);
});

test("a changed, cut or foreign link is refused in plain words", async () => {
  const hash = await encodeSpec(funnel);
  await assert.rejects(decodeSpec(`${LINK_BASE}#${hash.slice(0, -12)}`), /changed or cut short/);
  await assert.rejects(decodeSpec(`${LINK_BASE}#${hash.slice(0, 20)}!${hash.slice(21)}`), /changed or cut short/);
  await assert.rejects(decodeSpec(LINK_BASE), /no page in it/);
  await assert.rejects(decodeSpec(`${LINK_BASE}#g9.abc`), /different version of Glyph kit/);
  await assert.rejects(encodeSpec("funnel"), /carries a spec/);
});

// A table big enough that its link passes the limit, even compressed.
const bigTable = {
  kind: "table",
  title: "Every account",
  source: "Accounts export, 1 Dec",
  data: { columns: ["id", "owner", "plan"], rows: Array.from({ length: 900 }, (_, i) => [((i + 1) * 2654435761 % 4294967296).toString(36), ((i + 7) * 40503 * 2246822519 % 4294967296).toString(36), ["free", "team", "business"][(i * 31) % 3]]) }
};

test("links over the limit are refused in plain words, with the PDF offered", async () => {
  const result = await linkFor(bigTable);
  assert.equal(result.ok, false);
  assert.ok(result.length > LINK_LIMIT);
  const dir = mkdtempSync(join(tmpdir(), "gk-link-"));
  writeFileSync(join(dir, "big.json"), JSON.stringify(bigTable));
  const r = run(["link", join(dir, "big.json")]);
  assert.equal(r.status, 1);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /links over 8,000 get cut by chat apps and mail\. Send it as a PDF instead/);
  assert.match(r.stderr, /export .*big\.json --to pdf/);
});

test("glyph-kit link prints a link that carries the spec, data files read in", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gk-link-"));
  writeFileSync(join(dir, "steps.json"), JSON.stringify(funnel.data));
  writeFileSync(join(dir, "spec.json"), JSON.stringify({ ...funnel, data: "@steps.json" }));
  const r = run(["link", join(dir, "spec.json")]);
  assert.equal(r.status, 0, r.stderr);
  const link = r.stdout.trim();
  assert.ok(link.startsWith(`${LINK_BASE}#g1.`));
  assert.deepEqual(await decodeSpec(link), funnel);
  const other = run(["link", join(dir, "spec.json"), "--base", "http://localhost:8080/view"]);
  assert.ok(other.stdout.startsWith("http://localhost:8080/view#g1."));
});

test("every shipped example draws as a link page", () => {
  for (const spec of EXAMPLES) {
    const page = viewPage(spec, { hash: "g1.x" });
    assert.match(page.html, /<main class="p"/, spec.kind);
    assert.match(page.html, /Made with <a href="\/">Glyph kit<\/a>/);
  }
});

test("a figure's page puts its point above the figure; layouts and lists don't offer Make a copy", () => {
  const spec = { ...funnel, focus: { on: ["paid"], say: "Only 5% reach paid." } };
  assert.equal(pointOf(spec), "Only 5% reach paid.");
  assert.equal(pointOf({ ...funnel, intent: "Where people stop." }), "Where people stop.");
  const { html } = viewPage(spec, { hash: "g1.abc" });
  assert.ok(html.indexOf("Only 5% reach paid.") < html.indexOf("<svg"), "point first");
  assert.match(html, /href="\/#copy:g1\.abc">Make a copy/);
  assert.doesNotMatch(viewPage(LAYOUTS[0], { hash: "g1.abc" }).html, /Make a copy/);
  assert.doesNotMatch(viewPage([funnel, funnel], { hash: "g1.abc" }).html, /Make a copy/);
});

const HOSTILE = `"><script>alert(1)</script><img src=x onerror=alert(2)>'`;

test("a link page escapes every field", () => {
  const spec = {
    ...funnel,
    title: HOSTILE,
    intent: HOSTILE,
    source: HOSTILE,
    lang: HOSTILE,
    data: funnel.data.map((step, i) => (i === 0 ? { ...step, step: HOSTILE.slice(0, 12) } : step))
  };
  const layout = { ...LAYOUTS[0], title: HOSTILE, intent: HOSTILE, source: HOSTILE };
  for (const doc of [spec, layout, [spec, layout]]) {
    const { html, title } = viewPage(doc, { hash: "g1.abc" });
    assert.doesNotMatch(html, /<script|<img|onerror=alert\(2\)>/i);
    assert.match(html, /&lt;script&gt;/);
    assert.equal(typeof title, "string");
  }
});

test("a link page loads nothing a spec names: no map, no stylesheet, no links but the kit's own", () => {
  const spec = {
    ...LAYOUTS[0],
    map: { stylesheet: "https://evil.example/x.css", roles: { data: "brand" }, tokens: { brand: "var(--x, #ff0000)" } },
    stylesheet: "https://evil.example/y.css",
    href: "https://evil.example/",
    theme: { base: "paper", data: "red;}body{display:none" }
  };
  const { html, css } = viewPage(spec, { hash: "g1.abc" });
  assert.doesNotMatch(html + css, /evil\.example|<link|@import|url\((?!#)/);
  assert.doesNotMatch(css, /red;|body\{display:none/);
  const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(hrefs.every((h) => h === "/" || h === "/#try" || h.startsWith("/#copy:g1.")), hrefs.join(" "));
  // A theme in plain hex is kept.
  assert.match(viewPage({ ...funnel, theme: "ink" }).css, /--bg:#/);
});

test("the site's link page lets in only the site's own scripts and has no analytics", () => {
  const build = readFileSync(join(root, "site/build.mjs"), "utf8");
  const page = build.slice(build.indexOf("const viewPage = `"), build.indexOf("// ── Write"));
  assert.match(page, /Content-Security-Policy" content="default-src 'none'; script-src 'self';/);
  assert.match(page, /<meta name="referrer" content="no-referrer">/);
  assert.doesNotMatch(page, /_vercel|insights|turnstile|<script>/);
});
