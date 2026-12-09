// The link page: reads the page a link carries from the part after "#" and draws it with the kit's
// own code. The browser never sends that part to a server, so the page is never stored anywhere.
// Every word goes in escaped (scripts/render/view.mjs); problems are shown as plain text.
import { decodeSpec } from "./kit/link.mjs";
import { viewPage } from "./kit/render/view.mjs";

const root = document.querySelector("[data-view]");
const style = document.querySelector("[data-view-style]");

function problem(text) {
  const main = document.createElement("main");
  main.className = "p";
  const p = document.createElement("p");
  p.className = "p-line v-problem";
  p.textContent = text;
  const make = document.createElement("p");
  make.className = "p-line";
  const a = document.createElement("a");
  a.href = "/#try";
  a.textContent = "Make your own with Glyph kit";
  make.append(a);
  main.append(p, make);
  style.textContent = "";
  document.title = "Glyph kit";
  root.replaceChildren(main);
}

async function draw() {
  const hash = location.hash.slice(1);
  try {
    const page = viewPage(await decodeSpec(hash), { hash });
    style.textContent = page.css;
    document.documentElement.lang = page.lang;
    document.title = `${page.title} · Glyph kit`;
    root.innerHTML = page.html;
  } catch (error) {
    problem(error instanceof Error ? error.message : "This link's page can't be drawn.");
  }
}

addEventListener("hashchange", draw);
draw();
