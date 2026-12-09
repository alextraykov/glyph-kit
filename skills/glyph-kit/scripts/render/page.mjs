// A document layout as one page of HTML (and PDF through export.mjs). It draws the same blocks as
// the text form (areas/layouts.mjs compose()), in the same order and the same rows, in the kit's own
// type (Departure Mono) and palette (themes.mjs). Figures are drawn as inline SVG on the text's grid
// (render/svg.mjs), so bars stop short of the next row as they do in every other picture of a figure.
// Several layouts make one document, one layout to a page.
import { FONT_CSS } from "./font.mjs";
import { CSS, esc, layoutHtml } from "./layout-html.mjs";
import { resolveTheme } from "./themes.mjs";

/** Document layouts as one self-contained HTML document, one layout to a page when printed.
 *  theme: a palette name or theme object (themes.mjs); map: a design-system map with a roles block;
 *  title names the document (default: the first layout's). */
export function renderLayoutPages(specs, { theme, title, map } = {}) {
  const list = [specs].flat();
  const t = resolveTheme(theme ?? list[0]?.theme, { map });
  return `<!doctype html>
<html lang="${esc(list[0]?.lang ?? "en")}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title ?? list[0]?.title ?? "Glyph kit")}</title>
<style>${FONT_CSS()}${CSS(t)}</style>
</head>
<body>
${list.map((spec) => layoutHtml(spec, t)).join("\n")}
</body>
</html>
`;
}

/** One document layout spec as a self-contained page. */
export const renderLayoutPage = (spec, options = {}) => renderLayoutPages([spec], options);
