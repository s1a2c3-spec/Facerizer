/* Journal admin. Talks to /api/admin-posts. Same Markdown rules as the live blog, so the preview matches. */
(function () {
  "use strict";
  var cfg = window.FACERIZER || {};
  var $ = function (id) { return document.getElementById(id); };
  var sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  var STORAGE = cfg.SUPABASE_URL + "/storage/v1/object/public/blog-images/";

  // ---- same renderer as api/blog.js (kept identical on purpose) ----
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


  // ------------------------------------------------------------------

  var token = null, cur = null, dirty = false, slugTouched = false, delTimer = null;
  var F = ["title", "slug", "description", "author", "body_md", "cover_alt", "cover_caption"];

  function say(t, type) { var m = $("msg"); m.textContent = t || ""; m.className = "adm-msg " + (type || ""); if (t) m.scrollIntoView({ block: "nearest" }); }
  function show(id) { ["v-list", "v-edit", "v-denied"].forEach(function (v) { $(v).hidden = v !== id; }); }

  function api(body) {
    return fetch("/api/admin-posts", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); });
  }

  // ---------- list ----------
  var NAMES = null;
  function countryName(c) {
    if (!c || c === "??") return "Unknown";
    try { NAMES = NAMES || new Intl.DisplayNames(["en"], { type: "region" }); return NAMES.of(c) || c; } catch (e) { return c; }
  }
  // numbers box: 3 totals, a 30-day bar chart and top countries
  function renderStats(box, st, title) {
    var posts = st.posts || [], sum = function (k) { return posts.reduce(function (a, p) { return a + (p[k] || 0); }, 0); };
    var daily = st.daily || [], max = Math.max(1, Math.max.apply(null, daily.map(function (d) { return d.views; }).concat([0])));
    box.textContent = "";
    var t = document.createElement("h2"); t.className = "adm-h2"; t.textContent = title; box.appendChild(t);
    var g = document.createElement("div"); g.className = "adm-nums";
    [["Last 7 days", sum("d7")], ["Last 30 days", sum("d30")], ["All time", sum("total")]].forEach(function (x) {
      var c = document.createElement("div"); c.className = "adm-num"; c.innerHTML = "<strong></strong><span></span>"; c.querySelector("strong").textContent = x[1]; c.querySelector("span").textContent = x[0]; g.appendChild(c);
    });
    box.appendChild(g);
    var bars = document.createElement("div"); bars.className = "adm-bars"; bars.setAttribute("role", "img"); bars.setAttribute("aria-label", "Views per day, last 30 days");
    daily.forEach(function (d) { var b = document.createElement("i"); b.style.height = Math.max(2, Math.round(d.views / max * 100)) + "%"; b.title = d.day + ": " + d.views; bars.appendChild(b); });
    box.appendChild(bars);
    var cap = document.createElement("p"); cap.className = "adm-hint"; cap.textContent = "Views per day, last 30 days (India time). Opening your own article from this page is not counted."; box.appendChild(cap);
    var cs = st.countries || [];
    var ul = document.createElement("ul"); ul.className = "adm-countries";
    if (!cs.length) { var li = document.createElement("li"); li.textContent = "No views yet."; ul.appendChild(li); }
    cs.forEach(function (c) { var li = document.createElement("li"); li.innerHTML = "<span></span><b></b>"; li.querySelector("span").textContent = countryName(c.country); li.querySelector("b").textContent = c.views; ul.appendChild(li); });
    var h = document.createElement("p"); h.className = "adm-hint"; h.textContent = "Top countries, last 30 days"; box.appendChild(h); box.appendChild(ul);
    box.hidden = false;
  }

  function loadList() {
    say("");
    return Promise.all([api({ action: "list" }), api({ action: "stats" })]).then(function (res) {
      var j = res[0], st = res[1];
      if (j.status === 401) { window.location.href = "/login"; return; }
      if (j.status === 403) { show("v-denied"); return; }
      if (!j.posts) { show("v-list"); say(j.error || "Could not load posts.", "err"); return; }
      var by = {}; if (st.stats) { st.stats.posts.forEach(function (p) { by[p.slug] = p; }); renderStats($("stats"), st.stats, "Views"); } else { $("stats").hidden = true; }
      var box = $("posts"); box.textContent = "";
      if (!j.posts.length) box.innerHTML = '<p class="adm-empty">No posts yet. Press "New post".</p>';
      j.posts.forEach(function (p) {
        var row = document.createElement("div"); row.className = "adm-row";
        row.innerHTML = '<div class="adm-row-main"><strong></strong><span class="adm-sub"></span><span class="adm-sub adm-v"></span></div><span class="adm-pill"></span><button type="button" class="btn btn-outline btn-sm">Edit</button>';
        row.querySelector("strong").textContent = p.title;
        row.querySelector(".adm-sub").textContent = "/blog/" + p.slug + " \u00b7 updated " + String(p.updated_at || "").slice(0, 10);
        var v = by[p.slug]; row.querySelector(".adm-v").textContent = v ? "Views: " + v.d7 + " (7 days) \u00b7 " + v.d30 + " (30 days) \u00b7 " + v.total + " (all time)" : "";
        var pill = row.querySelector(".adm-pill"); pill.textContent = p.status === "published" ? "Published" : "Draft"; pill.className = "adm-pill " + p.status;
        row.querySelector("button").addEventListener("click", function () { openPost(p.id); });
        box.appendChild(row);
      });
      show("v-list");
    }).catch(function () { show("v-list"); say("Network problem. Please try again.", "err"); });
  }

  // ---------- editor ----------
  function fill(p) {
    cur = p || null; dirty = false; slugTouched = !!p;
    F.forEach(function (k) { $("f-" + k).value = (p && p[k]) || (k === "author" ? "Facerizer Editorial Team" : ""); });
    $("cover-url").value = (p && p.cover_url) || "";
    var pub = p && p.status === "published", everPub = p && p.published_at;
    $("f-slug").readOnly = !!everPub;
    $("slug-note").textContent = everPub ? "Locked, because this post was published and the link must not change." : "Used in the link. Small letters, numbers and dashes.";
    $("e-title").textContent = p ? "Edit post" : "New post";
    $("b-draft").hidden = !!pub; $("b-publish").hidden = !!pub; $("b-update").hidden = !pub; $("b-unpublish").hidden = !pub;
    $("b-delete").hidden = !p; $("b-delete").textContent = "Delete";
    $("live").hidden = !pub; if (pub) $("live").href = "/blog/" + p.slug;
    paintCover(); counters(); preview(); setTab("write"); say("");
  }
  function openPost(id) {
    say("Loading\u2026");
    api({ action: "get", id: id }).then(function (j) {
      if (!j.post) { say(j.error || "Could not open the post.", "err"); return; }
      fill(j.post); show("v-edit"); say("");
      $("views-box").hidden = true;
      if (j.post.status === "published") api({ action: "stats", slug: j.post.slug }).then(function (s) { if (s.stats) renderStats($("views-box"), s.stats, "Views of this post"); });
    });
  }
  function slugTitle(t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80); }
  function counters() {
    var d = $("f-description").value.length, c = $("d-count");
    c.textContent = d + " / 160 (aim for 120 to 160)"; c.className = "adm-count" + (d > 160 ? " warn" : "");
    var t = $("f-title").value.length, tc = $("t-count"); tc.textContent = t + " / 60 (shorter titles show fully in Google)"; tc.className = "adm-count" + (t > 60 ? " warn" : "");
  }
  function paintCover() {
    var u = $("cover-url").value, box = $("cover-box");
    box.textContent = "";
    if (u) { var i = document.createElement("img"); i.src = u; i.alt = ""; box.appendChild(i); }
    $("cover-remove").hidden = !u; $("cover-fields").hidden = !u;
  }
  function body() {
    var o = { action: "save", id: cur && cur.id };
    F.forEach(function (k) { o[k] = $("f-" + k).value; }); o.cover_url = $("cover-url").value; return o;
  }
  function save(status) {
    var o = body(); o.status = status; say("Saving\u2026");
    ["b-draft", "b-publish", "b-update", "b-unpublish"].forEach(function (b) { $(b).disabled = true; });
    api(o).then(function (j) {
      ["b-draft", "b-publish", "b-update", "b-unpublish"].forEach(function (b) { $(b).disabled = false; });
      if (!j.post) {
        say(j.error || "Could not save.", "err");
        if (j.field && $("f-" + j.field)) { setTab("write"); $("f-" + j.field).focus(); }
        return;
      }
      fill(j.post);
      say(status === "published" ? "Published. It shows on the site in 1 to 2 minutes." : "Saved as a draft. Visitors cannot see it.", "ok");
    }).catch(function () { ["b-draft", "b-publish", "b-update", "b-unpublish"].forEach(function (b) { $(b).disabled = false; }); say("Network problem. Nothing was lost, please try again.", "err"); });
  }

  // ---------- toolbar ----------
  function wrap(before, after, ph) {
    var t = $("f-body_md"), s = t.selectionStart, e = t.selectionEnd, v = t.value, sel = v.slice(s, e) || ph;
    t.value = v.slice(0, s) + before + sel + after + v.slice(e);
    t.focus(); t.selectionStart = s + before.length; t.selectionEnd = s + before.length + sel.length; changed();
  }
  function line(prefix, ph) {
    var t = $("f-body_md"), s = t.selectionStart, e = t.selectionEnd, v = t.value, sel = v.slice(s, e) || ph;
    var before = v.slice(0, s), after = v.slice(e);
    var lead = !before.trim() ? "" : (before.slice(-2) === "\n\n" ? "" : (before.slice(-1) === "\n" ? "\n" : "\n\n"));
    t.value = before + lead + prefix + sel + after;
    t.focus(); t.selectionStart = (before + lead + prefix).length; t.selectionEnd = t.selectionStart + sel.length; changed();
  }
  var TOOLS = {
    bold: function () { wrap("**", "**", "bold text"); }, italic: function () { wrap("*", "*", "italic text"); },
    h2: function () { line("## ", "Heading"); }, h3: function () { line("### ", "Smaller heading"); },
    ul: function () { line("- ", "List item"); }, ol: function () { line("1. ", "First step"); },
    quote: function () { line("> ", "Quote"); }, hr: function () { line("---", ""); },
    link: function () { wrap("[", "](https://)", "link text"); }
  };

  // ---------- photos: shrink in the browser, then upload ----------
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var max = 1600, r = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) {
          if (b && b.type === "image/webp") return resolve(b);
          c.toBlob(function (j) { j ? resolve(j) : reject(new Error("shrink")); }, "image/jpeg", 0.85);
        }, "image/webp", 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("read")); };
      img.src = url;
    });
  }
  function toBase64(blob) {
    return new Promise(function (resolve, reject) { var fr = new FileReader(); fr.onload = function () { resolve(String(fr.result).split(",")[1]); }; fr.onerror = reject; fr.readAsDataURL(blob); });
  }
  function upload(file, name) {
    say("Uploading photo\u2026");
    return shrink(file).then(function (blob) { return toBase64(blob).then(function (data) { return api({ action: "upload", name: name || file.name, type: blob.type, data: data }); }); })
      .then(function (j) { if (!j.url) throw new Error(j.error || "Upload failed."); say(""); return j.url; })
      .catch(function (e) { say(e.message === "read" ? "That file could not be read as a photo." : (e.message || "Upload failed."), "err"); return null; });
  }

  // ---------- preview ----------
  function preview() {
    var t = $("f-title").value, d = $("f-description").value, cover = $("cover-url").value, alt = $("f-cover_alt").value, cap = $("f-cover_caption").value;
    var h = "<h1>" + esc(t || "Untitled") + '</h1><p class="updated">By ' + esc($("f-author").value) + "</p>" + (d ? '<p class="answer"><strong>In short:</strong> ' + esc(d) + "</p>" : "") +
      (cover ? '<figure class="jr-fig jr-cover"><img src="' + esc(cover) + '" alt="' + esc(alt) + '">' + (cap ? "<figcaption>" + esc(cap) + "</figcaption>" : "") + "</figure>" : "") +
      '<div class="jr-body">' + md($("f-body_md").value) + "</div>";
    $("preview").innerHTML = h;
  }
  function setTab(t) {
    $("pane-write").hidden = t !== "write"; $("pane-preview").hidden = t !== "preview";
    $("tab-write").setAttribute("aria-selected", String(t === "write")); $("tab-preview").setAttribute("aria-selected", String(t === "preview"));
    if (t === "preview") preview();
  }
  function changed() { dirty = true; counters(); }

  // ---------- wire up ----------
  function init() {
    $("new").addEventListener("click", function () { fill(null); show("v-edit"); });
    $("back").addEventListener("click", function () { if (dirty && !window.confirm("You have changes that are not saved. Leave anyway?")) return; dirty = false; loadList(); });
    $("b-draft").addEventListener("click", function () { save("draft"); });
    $("b-publish").addEventListener("click", function () { save("published"); });
    $("b-update").addEventListener("click", function () { save("published"); });
    $("b-unpublish").addEventListener("click", function () { save("draft"); });
    $("b-delete").addEventListener("click", function () {
      var b = $("b-delete");
      if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "Press again to delete for good"; delTimer = setTimeout(function () { b.dataset.armed = ""; b.textContent = "Delete"; }, 4000); return; }
      clearTimeout(delTimer); b.dataset.armed = "";
      api({ action: "delete", id: cur.id }).then(function (j) { if (j.ok) { dirty = false; loadList().then(function () { say("Post deleted.", "ok"); }); } else say(j.error || "Could not delete.", "err"); });
    });
    F.forEach(function (k) { $("f-" + k).addEventListener("input", function () {
      if (k === "title" && !slugTouched && !(cur && cur.published_at)) $("f-slug").value = slugTitle($("f-title").value);
      if (k === "slug") slugTouched = true;
      changed(); }); });
    document.querySelectorAll("[data-tool]").forEach(function (b) { b.addEventListener("click", function () { TOOLS[b.getAttribute("data-tool")](); }); });
    $("tab-write").addEventListener("click", function () { setTab("write"); });
    $("tab-preview").addEventListener("click", function () { setTab("preview"); });
    $("pick-body-img").addEventListener("click", function () { $("file-body").click(); });
    $("file-body").addEventListener("change", function () {
      var f = this.files[0]; this.value = ""; if (!f) return;
      upload(f, $("f-slug").value || f.name).then(function (u) { if (u) wrap("\n\n![Describe the photo|Optional caption](" + u + ")\n\n", "", ""); });
    });
    $("pick-cover").addEventListener("click", function () { $("file-cover").click(); });
    $("file-cover").addEventListener("change", function () {
      var f = this.files[0]; this.value = ""; if (!f) return;
      upload(f, $("f-slug").value || f.name).then(function (u) { if (u) { $("cover-url").value = u; paintCover(); changed(); $("f-cover_alt").focus(); } });
    });
    $("cover-remove").addEventListener("click", function () { $("cover-url").value = ""; $("f-cover_alt").value = ""; $("f-cover_caption").value = ""; paintCover(); changed(); });
    $("logout").addEventListener("click", function () { sb.auth.signOut().then(function () { window.location.href = "/"; }); });
    window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
    sb.auth.getSession().then(function (r) {
      var s = r.data && r.data.session;
      if (!s) { window.location.href = "/login"; return; }
      token = s.access_token; loadList();
    });
  }
  init();
})();
