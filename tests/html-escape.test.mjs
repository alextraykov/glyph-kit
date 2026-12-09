// Issue #4: spec text in `--to html` must never leave the <style> block or the attribute it is written into.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { fragment } from "../skills/glyph-kit/scripts/render/html.mjs";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../skills/glyph-kit/scripts/glyph-kit.mjs");
const BREAKOUT = "}</style><script>alert(1)</script><style>{";
const styleBlocks = (html) => [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]);

function cli(spec) {
  const dir = mkdtempSync(join(tmpdir(), "gk-esc-"));
  try {
    const file = join(dir, "spec.json");
    writeFileSync(file, JSON.stringify(spec));
    return execFileSync(process.execPath, [CLI, "render", file, "--to", "html"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The two specs from the issue, through the command it names.
test("issue #4: a motion value cannot close the stage's <style>", () => {
  const page = cli({ kind: "transitionSpec", title: "Card lifts", source: "Illustrative", data: [{ property: "opacity", from: `0${BREAKOUT}`, to: "1", start: 0, end: 150 }] });
  assert.doesNotMatch(page, /<script>alert/);
  for (const css of styleBlocks(page)) assert.doesNotMatch(css, /</);
  assert.match(page, /\.gk-actor\{opacity:1\}/);
});

test("issue #4: a screen's width cannot add attributes", () => {
  const page = cli({ kind: "screen", title: "S", data: { title: "Settings", width: '46" onmouseover="alert(2)', rows: [{ type: "space" }] } });
  assert.doesNotMatch(page, /onmouseover/);
  assert.match(page, /style="--w:46"/);
});

// The renderer itself, as the builder and decks call it: every spec value that lands in CSS.
test("every transition field stays inside its declaration", () => {
  const tag = "</style><script>";
  const base = { property: "opacity", from: "0", to: "1", start: 0, end: 150 };
  for (const t of [{ property: `o${tag}` }, { from: `0${tag}` }, { to: "1;}body{x:y" }, { start: `0${tag}` }, { end: `150${tag}` }, { easing: `ease${tag}` }]) {
    const html = fragment({ kind: "transitionSpec", title: "Card lifts", source: "Illustrative", data: [{ ...base, ...t }] });
    const field = Object.keys(t)[0];
    assert.doesNotMatch(html, /<script/, field);
    for (const css of styleBlocks(html)) {
      assert.doesNotMatch(css, /[<>]|body\{/, field);
      assert.equal((css.match(/\{/g) ?? []).length, 3, field);
      assert.equal((css.match(/\}/g) ?? []).length, 3, field);
    }
  }
});

test("image height cannot add attributes; real numbers still come through", () => {
  const bad = fragment({ kind: "screen", source: "Illustrative", data: { title: "S", width: 60, rows: [{ type: "image", label: "Hero", height: '3" onclick="alert(3)' }] } });
  assert.doesNotMatch(bad, /onclick/);
  assert.match(bad, /style="--rows:3"/);
  assert.match(bad, /style="--w:60"/);
  assert.match(fragment({ kind: "screen", source: "Illustrative", data: { title: "S", width: "52", rows: [{ type: "image", height: 5 }] } }), /style="--w:52"[\s\S]*style="--rows:5"/);
});
