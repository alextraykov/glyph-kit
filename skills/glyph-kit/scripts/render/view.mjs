// The page a link opens (/view on the site): the spec a link carries, drawn read-only in the browser.
// A document layout draws as it does in the PDF (layout-html.mjs). A single figure, or a list of
// them, draws as a short page: its title, its point, the figure, its source.
//
// What a link page never does, because whoever sent the link chose the spec, not the reader:
// - it takes no design-system map, so no stylesheet address in a spec is ever loaded;
// - it links to nothing a spec names: the only links are the kit's own;
// - every word is escaped, and colours are kept only when they are plain hex values.
// Nothing here reads files or the network, so the browser loads it as it is.
import { CSS, esc, figureHtml, layoutHtml } from "./layout-html.mjs";
import { resolveTheme } from "./themes.mjs";
import { isSample } from "../guard.mjs";
import { resolve } from "../registry.mjs";
import { isLayout } from "../areas/layouts.mjs";
import { body as textBody } from "./text.mjs";

const SAFE_COLOUR = /^#[0-9a-f]{3,8}$/i;

/** The spec's theme, if every colour in it is a plain hex value; otherwise the kit's paper palette. */
function safeTheme(theme) {
  try {
    const t = resolveTheme(typeof theme === "string" || (theme && typeof theme === "object" && !Array.isArray(theme)) ? theme : undefined);
    const values = [...Object.values(t.css), ...(t.ramp ?? [])];
    if (values.every((v) => SAFE_COLOUR.test(String(v)))) return t;
  } catch {}
  return resolveTheme("paper");
}

// A language tag the browser can use (en, pt-BR); anything else reads as English.
const LANG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const cleanLang = (spec) => (spec.lang === undefined || (typeof spec.lang === "string" && LANG.test(spec.lang)) ? spec : { ...spec, lang: "en" });

/** The one line a reader should take from a figure: the focus's words, else the intent. */
export const pointOf = (spec) => (typeof spec?.focus?.say === "string" && spec.focus.say) || (typeof spec?.intent === "string" && spec.intent) || "";

/** One figure as a page section, in the same classes as a layout so it shares the stylesheet. */
function figurePage(spec, t) {
  const def = resolve(spec);
  const lang = typeof spec.lang === "string" ? spec.lang : "en";
  const lines = textBody(spec).split("\n");
  const ctx = { lang, source: spec.source, colors: t.colors, ramp: t.ramp };
  const point = pointOf(spec);
  const sources = [spec.source].filter((s) => typeof s === "string" && s);
  return `<main class="p" lang="${esc(lang)}">
<header class="p-head"><p class="p-kicker">${esc(def.label)}</p><h1>${esc(spec.title ?? def.label)}</h1>${isSample(spec.source) ? `<span class="p-chip">Sample data</span>` : ""}${point ? `<p class="p-lead">${esc(point)}</p>` : ""}</header>
<div class="p-row"><figure class="p-fig">${figureHtml({ lines, spec }, ctx)}</figure></div>
<footer class="p-foot"><span>${sources.length ? `Source: ${esc(sources[0])}` : "No source given"}</span><details><summary>As text</summary><pre lang="${esc(lang)}">${esc(lines.join("\n"))}</pre></details></footer>
</main>`;
}

const VIEW_CSS = `
.v-bar{max-width:${80 * 9 + 112}px;margin:0 auto;padding:0 56px 56px;display:flex;flex-wrap:wrap;gap:8px 24px;justify-content:space-between;color:var(--muted);font-size:12px}
.v-bar a{color:var(--ink)}
.v-copy{padding:4px 12px;border:1px solid var(--frame);border-radius:999px;text-decoration:none}
.v-copy:hover,.v-copy:focus-visible{border-color:var(--ink)}
@media (max-width:700px){.v-bar{padding:0 16px 40px}}
@media print{.v-bar{display:none}}
`;

/** A link page's parts, for the browser to put in place: { title, css, html, lang }.
 *  doc: one spec, a list of specs, or a document layout. hash: the link's part after "#", for
 *  Make a copy (left out for a list, which the builder can't open as one figure). */
export function viewPage(doc, { hash } = {}) {
  const list = [doc].flat().filter((s) => s && typeof s === "object").map(cleanLang);
  if (!list.length) throw new Error("This link doesn't carry a page.");
  const t = safeTheme(list[0].theme);
  const html = list.map((spec) => (isLayout(spec) ? layoutHtml(spec, t) : figurePage(spec, t))).join("\n");
  const copy = hash && !Array.isArray(doc) && !isLayout(doc) ? `<a class="v-copy" href="/#copy:${esc(hash)}">Make a copy</a>` : "";
  const bar = `<nav class="v-bar" aria-label="Glyph kit"><span>Made with <a href="/">Glyph kit</a>. <a href="/#try">Make your own</a>.</span>${copy}</nav>`;
  const first = list[0];
  return {
    title: String(first.title ?? resolve(first).label ?? "Glyph kit"),
    lang: typeof first.lang === "string" ? first.lang : "en",
    css: CSS(t) + VIEW_CSS,
    html: html + "\n" + bar
  };
}
