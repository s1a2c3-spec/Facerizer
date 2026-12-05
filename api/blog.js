// The Facerizer Journal: renders /blog, /blog/<slug> and /sitemap-blog.xml on the server, so Google reads the full text.
// Posts live in the Supabase table "posts". This file only READS published posts (service key stays on the server).
// vercel.json sends /blog, /blog/:slug and /sitemap-blog.xml here.
const SITE = "https://www.facerizer.com";
const NAME = "The Facerizer Journal";
const TAGLINE = "Grooming and style guides for men";
const HEADER = "<header class=\"legal-top\">\n  <a href=\"/\" class=\"logo\" aria-label=\"Facerizer home\"><svg width=\"28\" height=\"28\" viewBox=\"0 0 64 64\" aria-hidden=\"true\"><rect width=\"64\" height=\"64\" rx=\"16\" fill=\"#12303A\"/><ellipse cx=\"32\" cy=\"32\" rx=\"14\" ry=\"19\" fill=\"none\" stroke=\"#5FD3C0\" stroke-width=\"3\"/><line x1=\"32\" y1=\"10\" x2=\"32\" y2=\"54\" stroke=\"#5FD3C0\" stroke-width=\"2\" stroke-dasharray=\"3 4\"/></svg><span>Facerizer</span></a>\n  <a href=\"/analyze/\" class=\"btn btn-primary btn-sm\" style=\"height:2.25rem;padding:0 1rem;font-size:.8rem\">Analyze my face</a>\n</header>";
const FOOTER = "</main>\n<footer class=\"legal-foot\">\n  <nav class=\"foot-links\" aria-label=\"Footer\"><a href=\"/blog\">Journal</a><a href=\"/face-shapes\">Face shapes</a><a href=\"/sample\">Example report</a><a href=\"/privacy\">Privacy Policy</a><a href=\"/terms\">Terms of Service</a><a href=\"/contact\">Contact</a></nav>\n  <p style=\"margin-top:1rem\">General style and grooming ideas. Personal taste matters most, and none of this is a rule. Not medical advice.</p>\n  <p style=\"margin-top:.5rem\">&copy; 2026 Facerizer, operated by Sachin Patel. All rights reserved.</p>\n</footer>\n<script src=\"/menu.js\" defer></script>\n</body>\n</html>";

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const safeUrl = (u) => (/^https?:\/\//i.test(u) || /^\/(?!\/)/.test(u)) ? u : "";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear(); };
const day = (iso) => String(iso || "").slice(0, 10);

// ---------- small, safe Markdown (everything is escaped first, so no HTML or script can get through) ----------
function inline(raw) {
  let s = esc(raw);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
    u = u.replace(/&amp;/g, "&"); const ok = safeUrl(u);
    if (!ok) return t;
    const ext = /^https?:/i.test(ok);
    return '<a href="' + esc(ok) + '"' + (ext ? ' rel="noopener" target="_blank"' : "") + ">" + t + "</a>";
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  return s;
}
const slugify = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
function md(src) {
  const blocks = String(src || "").replace(/\r/g, "").split(/\n{2,}/);
  const out = [];
  for (let b of blocks) {
    b = b.trim(); if (!b) continue;
    let m;
    if ((m = b.match(/^(#{2,3})\s+(.+)$/))) { const n = m[1].length; out.push("<h" + n + ' id="' + slugify(m[2]) + '">' + inline(m[2]) + "</h" + n + ">"); continue; }
    if (/^(-{3,}|\*{3,})$/.test(b)) { out.push("<hr>"); continue; }
    if ((m = b.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/))) {
      const u = safeUrl(m[2]); if (!u) continue;
      const parts = m[1].split("|"); const alt = parts[0].trim(); const cap = (parts[1] || "").trim();
      out.push('<figure class="jr-fig"><img src="' + esc(u) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async">' + (cap ? "<figcaption>" + esc(cap) + "</figcaption>" : "") + "</figure>"); continue;
    }
    const lines = b.split("\n");
    if (lines.every((l) => /^[-*]\s+/.test(l))) { out.push("<ul>" + lines.map((l) => "<li>" + inline(l.replace(/^[-*]\s+/, "")) + "</li>").join("") + "</ul>"); continue; }
    if (lines.every((l) => /^\d+[.)]\s+/.test(l))) { out.push("<ol>" + lines.map((l) => "<li>" + inline(l.replace(/^\d+[.)]\s+/, "")) + "</li>").join("") + "</ol>"); continue; }
    if (lines.every((l) => /^>\s?/.test(l))) { out.push("<blockquote><p>" + inline(lines.map((l) => l.replace(/^>\s?/, "")).join(" ")) + "</p></blockquote>"); continue; }
    out.push("<p>" + inline(lines.join(" ")) + "</p>");
  }
  return out.join("\n");
}

// ---------- page shell ----------
function head({ title, desc, path, type, image, extra, jsonld }) {
  const url = SITE + path, img = image || SITE + "/og.png";
  return '<!DOCTYPE html>\n<html lang="en-IN">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    "<title>" + esc(title) + "</title>\n" +
    '<meta name="description" content="' + esc(desc) + '">\n' +
    '<link rel="canonical" href="' + esc(url) + '">\n' +
    '<meta name="robots" content="index, follow, max-image-preview:large">\n' +
    '<meta name="theme-color" content="#f5f7f8" media="(prefers-color-scheme: light)">\n<meta name="theme-color" content="#0d161a" media="(prefers-color-scheme: dark)">\n' +
    '<meta property="og:type" content="' + type + '">\n<meta property="og:site_name" content="Facerizer">\n<meta property="og:locale" content="en_IN">\n' +
    '<meta property="og:url" content="' + esc(url) + '">\n<meta property="og:title" content="' + esc(title) + '">\n<meta property="og:description" content="' + esc(desc) + '">\n<meta property="og:image" content="' + esc(img) + '">\n' +
    (extra || "") +
    '<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="' + esc(title) + '">\n<meta name="twitter:description" content="' + esc(desc) + '">\n<meta name="twitter:image" content="' + esc(img) + '">\n' +
    '<link rel="icon" href="/icon.svg" type="image/svg+xml">\n<link rel="manifest" href="/manifest.webmanifest">\n' +
    '<link rel="stylesheet" href="/styles.css">\n<link rel="stylesheet" href="/legal.css">\n<link rel="stylesheet" href="/guide.css">\n<link rel="stylesheet" href="/blog.css">\n' +
    '<script>try{var t=localStorage.getItem("theme");if(t){document.documentElement.setAttribute("data-theme",t)}}catch(e){}</script>\n' +
    '<script type="application/ld+json">' + JSON.stringify(jsonld).replace(/</g, "\\u003c") + "</script>\n</head>\n<body>\n" + HEADER + "\n";
}
const crumbLd = (items) => ({ "@type": "BreadcrumbList", itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it[0], item: SITE + it[1] })) });
const cta = '<div class="cta-box">\n  <h2>See what suits your face</h2>\n  <p>Facerizer measures your face from one photo, finds your face shape and gives you hairstyle, beard and skincare ideas plus a 30-day plan. Your first analysis is free, and your photo stays private.</p>\n  <div class="cta-row"><a href="/analyze/" class="btn btn-primary btn-lg">Analyze my face</a><a href="/sample" class="btn btn-outline btn-lg">See an example report</a></div>\n</div>';

function card(p) {
  const img = p.cover_url && safeUrl(p.cover_url) ? '<img src="' + esc(p.cover_url) + '" alt="' + esc(p.cover_alt || "") + '" loading="lazy" decoding="async">' : "";
  return '<a class="jr-card" href="/blog/' + esc(p.slug) + '">' + (img ? '<span class="jr-thumb">' + img + "</span>" : "") +
    '<span class="jr-meta">' + esc(fmt(p.published_at)) + " &middot; " + readMins(p.body_md) + ' min read</span><h2>' + esc(p.title) + "</h2><p>" + esc(p.description) + '</p><span class="jr-more">Read the guide</span></a>';
}
const readMins = (t) => Math.max(1, Math.round(String(t || "").split(/\s+/).length / 200));

function listPage(posts) {
  const desc = "Simple, honest grooming and style guides for men: skincare, beards, face shapes and what AI face analysis can and cannot tell you.";
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Blog", "@id": SITE + "/blog#blog", name: NAME, url: SITE + "/blog", description: desc, inLanguage: "en-IN", publisher: { "@type": "Organization", name: "Facerizer", url: SITE + "/" },
      blogPost: posts.slice(0, 20).map((p) => ({ "@type": "BlogPosting", headline: p.title, url: SITE + "/blog/" + p.slug, datePublished: p.published_at })) },
    crumbLd([["Home", "/"], [NAME, "/blog"]]) ] };
  return head({ title: NAME + " | Men's grooming & style guides", desc, path: "/blog", type: "website", jsonld: ld }) +
    '<main class="legal guide journal">\n<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / ' + NAME + "</nav>\n" +
    "<h1>" + NAME + '</h1>\n<p class="jr-lead">' + TAGLINE + ". Short, honest and easy to follow.</p>\n" +
    (posts.length ? '<div class="jr-grid">' + posts.map(card).join("\n") + "</div>" : '<p class="note-soft">New guides are on the way. In the meantime you can <a href="/face-shapes">find your face shape</a>.</p>') +
    "\n" + cta + "\n" + FOOTER;
}

function postPage(p, related) {
  const path = "/blog/" + p.slug, title = p.title + " | Facerizer";
  const person = !/facerizer|team|editor/i.test(p.author || "");
  const author = p.author || "Facerizer Editorial Team";
  const cover = p.cover_url && safeUrl(p.cover_url) ? p.cover_url : "";
  const upd = p.updated_at && day(p.updated_at) > day(p.published_at);
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Article", "@id": SITE + path + "#article", headline: p.title, description: p.description, inLanguage: "en-IN",
      datePublished: p.published_at, dateModified: p.updated_at || p.published_at, image: cover || SITE + "/og.png",
      author: person ? { "@type": "Person", name: author } : { "@type": "Organization", name: author, url: SITE + "/" },
      publisher: { "@type": "Organization", name: "Facerizer", url: SITE + "/", logo: { "@type": "ImageObject", url: SITE + "/icon-512.png" } },
      mainEntityOfPage: SITE + path },
    crumbLd([["Home", "/"], [NAME, "/blog"], [p.title, path]]) ] };
  const extra = '<meta property="article:published_time" content="' + esc(p.published_at) + '">\n' + (p.updated_at ? '<meta property="article:modified_time" content="' + esc(p.updated_at) + '">\n' : "");
  return head({ title, desc: p.description, path, type: "article", image: cover, extra, jsonld: ld }) +
    '<main class="legal guide journal"><article>\n<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/blog">' + NAME + "</a> / " + esc(p.title) + "</nav>\n" +
    "<h1>" + esc(p.title) + "</h1>\n" +
    '<p class="updated">By ' + esc(author) + " &middot; Published " + esc(fmt(p.published_at)) + (upd ? " &middot; Updated " + esc(fmt(p.updated_at)) : "") + " &middot; " + readMins(p.body_md) + " min read</p>\n" +
    '<p class="answer"><strong>In short:</strong> ' + esc(p.description) + "</p>\n" +
    (cover ? '<figure class="jr-fig jr-cover"><img src="' + esc(cover) + '" alt="' + esc(p.cover_alt || "") + '" decoding="async">' + (p.cover_caption ? "<figcaption>" + esc(p.cover_caption) + "</figcaption>" : "") + "</figure>\n" : "") +
    '<div class="jr-body">\n' + md(p.body_md) + "\n</div>\n</article>\n" + cta + "\n" +
    (related.length ? '<h2 class="jr-rel">More from the Journal</h2>\n<div class="jr-grid">' + related.map(card).join("\n") + "</div>\n" : "") + beacon(p.slug) + FOOTER;
}

function notFound() {
  return head({ title: "Page not found | Facerizer", desc: "This guide could not be found.", path: "/blog", type: "website", jsonld: { "@context": "https://schema.org", "@type": "WebPage", name: "Not found" } }).replace('content="index, follow, max-image-preview:large"', 'content="noindex"') +
    '<main class="legal guide journal"><h1>Guide not found</h1><p>This guide may have moved or is not published yet.</p><p><a class="btn btn-primary" href="/blog">Back to ' + NAME + "</a></p>\n" + FOOTER;
}

// ---------- data ----------
const SB = () => (process.env.SUPABASE_URL || "").replace(/\/$/, "");
async function q(path) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const r = await fetch(SB() + "/rest/v1/" + path, { headers: { apikey: key, Authorization: "Bearer " + key } });
  if (!r.ok) throw new Error("db " + r.status);
  return r.json();
}
const nowQ = () => encodeURIComponent(new Date().toISOString());
const COLS = "slug,title,description,body_md,cover_url,cover_alt,cover_caption,author,published_at,updated_at";

// Cookie-free view counter: the article page sends one tiny POST. We keep only the article, the day and the 2-letter country.
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|axios|node-fetch|monitor|uptime/i;
async function countView(req, res) {
  try {
    const ua = String((req.headers && req.headers["user-agent"]) || "");
    let b = req.body; if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    const slug = b && b.slug;
    if (ua && !BOT.test(ua) && typeof slug === "string" && /^[a-z0-9-]{1,100}$/.test(slug)) {
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
      const country = String((req.headers && req.headers["x-vercel-ip-country"]) || "").slice(0, 2);
      await fetch(SB() + "/rest/v1/rpc/journal_hit", { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ p_slug: slug, p_country: country }) });
    }
  } catch (e) { console.error("view count error", e && e.message); }
  res.statusCode = 204; res.setHeader("Cache-Control", "no-store"); res.end();
}
const beacon = (slug) => '<script>(function(){try{if(document.referrer&&new URL(document.referrer).pathname.indexOf("/admin")===0)return;var d=JSON.stringify({slug:' + JSON.stringify(slug) + '});if(navigator.sendBeacon){navigator.sendBeacon("/api/blog",new Blob([d],{type:"application/json"}))}else{fetch("/api/blog",{method:"POST",headers:{"Content-Type":"application/json"},body:d,keepalive:true})}}catch(e){}})();</script>\n';

module.exports = async function handler(req, res) {
  if (req.method === "POST") return countView(req, res);
  const send = (code, type, body, cache) => {
    res.statusCode = code; res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", cache || "no-store"); res.setHeader("X-Content-Type-Options", "nosniff");
    res.end(body);
  };
  const html = "text/html; charset=utf-8";
  const OK = "public, s-maxage=120, stale-while-revalidate=86400";
  try {
    const url = new URL(req.url, "http://x");
    // Vercel may give the original path (/blog/x) or the rewritten one (/api/blog?slug=x): accept both
    const one = (v) => (Array.isArray(v) ? v[0] : v);
    const slug = one(req.query && req.query.slug) || url.searchParams.get("slug") || ((url.pathname.match(/^\/blog\/([^/]+)\/?$/) || [])[1]);
    const wantMap = one(req.query && req.query.sitemap) || url.searchParams.get("sitemap") || url.pathname === "/sitemap-blog.xml";
    if (wantMap) {
      const rows = await q("posts?status=eq.published&published_at=lte." + nowQ() + "&select=slug,published_at,updated_at&order=published_at.desc&limit=1000");
      const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        rows.map((r) => "  <url><loc>" + SITE + "/blog/" + esc(r.slug) + "</loc><lastmod>" + day(r.updated_at || r.published_at) + "</lastmod></url>").join("\n") + "\n</urlset>\n";
      return send(200, "application/xml; charset=utf-8", xml, OK);
    }
    if (slug) {
      if (!/^[a-z0-9-]{1,100}$/.test(slug)) return send(404, html, notFound(), "public, s-maxage=60");
      const rows = await q("posts?slug=eq." + encodeURIComponent(slug) + "&status=eq.published&published_at=lte." + nowQ() + "&select=" + COLS + "&limit=1");
      if (!rows.length) return send(404, html, notFound(), "public, s-maxage=60");
      const rel = await q("posts?status=eq.published&published_at=lte." + nowQ() + "&slug=neq." + encodeURIComponent(slug) + "&select=slug,title,description,body_md,cover_url,cover_alt,published_at&order=published_at.desc&limit=2");
      return send(200, html, postPage(rows[0], rel), OK);
    }
    const posts = await q("posts?status=eq.published&published_at=lte." + nowQ() + "&select=slug,title,description,body_md,cover_url,cover_alt,published_at&order=published_at.desc&limit=100");
    return send(200, html, listPage(posts), OK);
  } catch (e) {
    console.error("blog error", e && e.message);
    return send(503, html, '<!DOCTYPE html><meta charset="utf-8"><title>Please try again</title><p style="font:16px system-ui;padding:2rem">The Journal is not available right now. Please try again in a minute.</p>');
  }
};
module.exports._md = md;
