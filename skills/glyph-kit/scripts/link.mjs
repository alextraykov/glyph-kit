// A link that carries its page: the spec, compressed into the part of the address after "#".
// Browsers never send that part to a server, so nothing is stored and the numbers stay with
// whoever has the link. Opening it draws the page in the browser with the kit's own code.
//
// The same module runs in Node (the `link` command) and in the browser (the builder and /view),
// using the platform's own CompressionStream. No dependencies.
//
//   https://glyph-kit.traykov.cc/view#g1.<deflate-raw, base64url>
//
// "g1." names the format, so a later format can be told apart from this one.

export const LINK_BASE = "https://glyph-kit.traykov.cc/view";
export const LINK_PREFIX = "g1.";
/** The longest link the kit hands out. Past it, chat apps and mail clients start to cut links. */
export const LINK_LIMIT = 8000;

const toBase64Url = (bytes) => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = (text) => {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error("This link has been changed or cut short, so its page can't be read.");
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/** The part after "#" for a spec, a list of specs, or a document layout. */
export async function encodeSpec(spec) {
  if (spec == null || typeof spec !== "object") throw new Error("A link carries a spec: an object with a kind, or a list of them.");
  const json = new TextEncoder().encode(JSON.stringify(spec));
  return LINK_PREFIX + toBase64Url(await through(json, new CompressionStream("deflate-raw")));
}

/** The spec a link carries. Takes a whole link, a "#…" hash, or the part after "#". */
export async function decodeSpec(link) {
  const text = String(link ?? "");
  const hash = text.includes("#") ? text.slice(text.indexOf("#") + 1) : /^[a-z]+:/i.test(text) ? "" : text;
  if (!hash) throw new Error("This link has no page in it. Ask whoever sent it for the whole link.");
  if (!hash.startsWith(LINK_PREFIX)) throw new Error("This link was made by a different version of Glyph kit, or isn't a Glyph kit link.");
  let spec;
  try {
    spec = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await through(fromBase64Url(hash.slice(LINK_PREFIX.length)), new DecompressionStream("deflate-raw"))));
  } catch {
    throw new Error("This link has been changed or cut short, so its page can't be read.");
  }
  if (spec == null || typeof spec !== "object") throw new Error("This link doesn't carry a page.");
  return spec;
}

/** The whole link for a spec, and whether it is short enough to send.
 *  Returns { link, length, ok }. A link over LINK_LIMIT is still returned, with ok false. */
export async function linkFor(spec, { base = LINK_BASE } = {}) {
  const link = `${base}#${await encodeSpec(spec)}`;
  return { link, length: link.length, ok: link.length <= LINK_LIMIT };
}

/** The plain-words refusal for a link that's too long. */
export const tooLong = (length) =>
  `This page needs a link of ${length.toLocaleString("en")} characters, and links over ${LINK_LIMIT.toLocaleString("en")} get cut by chat apps and mail. Send it as a PDF instead, or split it into smaller pages.`;
