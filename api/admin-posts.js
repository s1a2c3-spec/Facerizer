// Journal admin API. Only people listed in the "admins" table can use it.
// POST { action: "list" | "get" | "save" | "delete" | "upload", ... } with "Authorization: Bearer <login token>".
// Uses the service key on the server, so the browser never gets write access to the posts table.
// Reads helpers from _lib.js (it does not change anything in it).
const crypto = require("crypto");
const lib = require("./_lib.js");

const BUCKET = "blog-images";
const SLUG = /^[a-z0-9-]{1,100}$/;
const UUID = /^[0-9a-f-]{36}$/i;
const MAX_IMG = 1500000; // bytes after decoding
const TYPES = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const looksLike = (buf, type) =>
  (type === "image/webp" && buf.length > 12 && buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP") ||
  (type === "image/jpeg" && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ||
  (type === "image/png" && buf.length > 8 && buf.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])));

function clean(b) {
  const { SB } = lib.env();
  const o = {
    title: clip(b.title, 120), slug: clip(b.slug, 100), description: clip(b.description, 200),
    body_md: String(b.body_md == null ? "" : b.body_md).slice(0, 60000), author: clip(b.author, 80) || "Facerizer Editorial Team",
    cover_url: clip(b.cover_url, 500), cover_alt: clip(b.cover_alt, 200), cover_caption: clip(b.cover_caption, 200),
    status: b.status === "published" ? "published" : "draft",
  };
  if (!o.title) return { error: "Please add a title.", field: "title" };
  if (!SLUG.test(o.slug)) return { error: "The link name can only use small letters, numbers and dashes.", field: "slug" };
  if (!o.description) return { error: "Please add a short summary (it shows in Google).", field: "description" };
  if (!o.body_md.trim()) return { error: "The article is empty.", field: "body_md" };
  if (o.cover_url && !o.cover_url.startsWith(SB + "/storage/v1/object/public/" + BUCKET + "/")) return { error: "The cover photo must be uploaded here.", field: "cover_url" };
  if (o.status === "published" && o.cover_url && !o.cover_alt) return { error: "Please describe the cover photo (alt text) before publishing.", field: "cover_alt" };
  return { value: o };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    const user = await lib.getUser(req);
    if (!user) return res.status(401).json({ error: "Please log in." });
    const ar = await lib.rest("admins?user_id=eq." + encodeURIComponent(user.id) + "&select=user_id");
    const admin = ar.ok ? await ar.json() : [];
    if (!Array.isArray(admin) || !admin.length) return res.status(403).json({ error: "This account is not an admin." });

    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { SB, KEY } = lib.env();

    if (b.action === "list") {
      const r = await lib.rest("posts?select=id,slug,title,status,published_at,updated_at&order=updated_at.desc&limit=500");
      if (!r.ok) throw new Error("list " + r.status);
      return res.status(200).json({ posts: await r.json() });
    }

    if (b.action === "stats") {
      const slug = b.slug ? String(b.slug) : null;
      if (slug && !SLUG.test(slug)) return res.status(400).json({ error: "Bad link name." });
      const r = await lib.rest("rpc/journal_stats", { method: "POST", body: JSON.stringify({ p_slug: slug }) });
      if (!r.ok) throw new Error("stats " + r.status);
      return res.status(200).json({ stats: await r.json() });
    }

    if (b.action === "get") {
      if (!UUID.test(String(b.id || ""))) return res.status(400).json({ error: "Bad id." });
      const r = await lib.rest("posts?id=eq." + b.id + "&select=*&limit=1");
      const rows = r.ok ? await r.json() : [];
      if (!rows.length) return res.status(404).json({ error: "Post not found." });
      return res.status(200).json({ post: rows[0] });
    }

    if (b.action === "save") {
      const c = clean(b);
      if (c.error) return res.status(400).json({ error: c.error, field: c.field });
      const row = c.value, now = new Date().toISOString();
      let existing = null;
      if (b.id) {
        if (!UUID.test(String(b.id))) return res.status(400).json({ error: "Bad id." });
        const er = await lib.rest("posts?id=eq." + b.id + "&select=id,slug,published_at&limit=1");
        const rows = er.ok ? await er.json() : [];
        if (!rows.length) return res.status(404).json({ error: "Post not found." });
        existing = rows[0];
        if (existing.published_at && existing.slug !== row.slug) return res.status(400).json({ error: "The link name of a post that was published cannot change, because the old link would break.", field: "slug" });
      }
      row.updated_at = now;
      row.published_at = existing && existing.published_at ? existing.published_at : (row.status === "published" ? now : null);
      const r = existing
        ? await lib.rest("posts?id=eq." + b.id, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) })
        : await lib.rest("posts", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
      if (r.status === 409) return res.status(409).json({ error: "This link name is already used by another post.", field: "slug" });
      if (!r.ok) throw new Error("save " + r.status);
      const out = await r.json();
      return res.status(200).json({ post: Array.isArray(out) ? out[0] : out });
    }

    if (b.action === "delete") {
      if (!UUID.test(String(b.id || ""))) return res.status(400).json({ error: "Bad id." });
      const r = await lib.rest("posts?id=eq." + b.id, { method: "DELETE" });
      if (!r.ok) throw new Error("delete " + r.status);
      return res.status(200).json({ ok: true });
    }

    if (b.action === "upload") {
      const type = String(b.type || "");
      if (!TYPES[type]) return res.status(400).json({ error: "Please use a JPG, PNG or WebP photo." });
      const buf = Buffer.from(String(b.data || ""), "base64");
      if (!buf.length || buf.length > MAX_IMG) return res.status(400).json({ error: "The photo is too big. Try a smaller one." });
      if (!looksLike(buf, type)) return res.status(400).json({ error: "That file is not a real photo." });
      const base = String(b.name || "photo").toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "photo";
      const path = base + "-" + crypto.randomBytes(3).toString("hex") + "." + TYPES[type];
      const r = await fetch(SB + "/storage/v1/object/" + BUCKET + "/" + path, { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": type, "x-upsert": "false" }, body: buf });
      if (!r.ok) throw new Error("upload " + r.status);
      return res.status(200).json({ url: SB + "/storage/v1/object/public/" + BUCKET + "/" + path });
    }

    return res.status(400).json({ error: "Unknown action." });
  } catch (e) {
    console.error("admin-posts error", e && e.message);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
