(function () {
  var cfg = window.FACERIZER || {};
  var $ = function (id) { return document.getElementById(id); };
  var msgEl = $("msg");
  function say(t, type) { msgEl.textContent = t || ""; msgEl.className = "msg " + (type || ""); }

  var ARC = 329.9; // length of the 270 degree gauge arc
  var ICONS = {
    jaw: '<svg viewBox="0 0 24 24"><path d="M4 6c0 8 3 13 8 14 5-1 8-6 8-14"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    brow: '<svg viewBox="0 0 24 24"><path d="M3 15c3-6 10-8 18-4"/><path d="M7 18h.01M12 18h.01M17 18h.01"/></svg>',
    skin: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>',
    hair: '<svg viewBox="0 0 24 24"><circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.5 8.5L20 19M8.5 15.5L20 5"/></svg>',
    glasses: '<svg viewBox="0 0 24 24"><circle cx="6.5" cy="14" r="3.5"/><circle cx="17.5" cy="14" r="3.5"/><path d="M10 14h4M3 12l1-5M21 12l-1-5"/></svg>',
    grooming: '<svg viewBox="0 0 24 24"><path d="M5 4h14v6a7 7 0 01-14 0z"/><path d="M9 14c1 1.2 2 1.5 3 1.5s2-.3 3-1.5"/></svg>',
    lips: '<svg viewBox="0 0 24 24"><path d="M3 12c3-4 6-4 9-2 3-2 6-2 9 2-3 5-6 6-9 6s-6-1-9-6z"/></svg>',
    nose: '<svg viewBox="0 0 24 24"><path d="M12 4v10c-2 0-3 1-3 2.5S10 19 12 19s3-1 3-2.5-1-2.5-3-2.5"/></svg>',
    cheek: '<svg viewBox="0 0 24 24"><path d="M4 9c3 4 5 5 8 5s5-1 8-5"/><path d="M6 16c2 2 4 3 6 3s4-1 6-3"/></svg>',
    harmony: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/></svg>'
  };

  // Example data shown only with ?demo=1. Real results will use the same shape (added with the analysis update).
  var SAMPLE = {
    score: 82,
    analyzed_at: new Date().toISOString(),
    face_shape: { type: "Oval", confidence: 87 },
    summary: "Your features are well balanced. A few grooming and styling changes could bring out your strengths even more.",
    strengths: [
      { icon: "jaw", title: "Defined jawline", text: "A clear lower-face contour" },
      { icon: "eye", title: "Balanced eye area", text: "Eyes sit in good proportion" },
      { icon: "brow", title: "Structured brows", text: "A clean, well-framed shape" },
      { icon: "skin", title: "Even skin appearance", text: "Looks even and consistent in this photo" }
    ],
    recs: [
      { icon: "hair", label: "Recommended hairstyle", title: "Textured crop", text: "Adds height and suits an oval face" },
      { icon: "glasses", label: "Suggested glasses", title: "Rectangle frames", text: "Add definition without hiding your features" },
      { icon: "grooming", label: "Grooming tip", title: "Short boxed beard", text: "Keeps lines sharp along the jaw" }
    ],
    plan: [
      { t: "Week 1", d: "Grooming", s: "done" },
      { t: "Week 2", d: "Skin and self-care", s: "current" },
      { t: "Week 3", d: "Hair and styling", s: "upcoming" },
      { t: "Week 4", d: "Presentation", s: "upcoming" }
    ]
  };

  var EMPTY_PLAN = [
    { t: "Week 1", d: "Grooming", s: "upcoming" },
    { t: "Week 2", d: "Skin and self-care", s: "upcoming" },
    { t: "Week 3", d: "Hair and styling", s: "upcoming" },
    { t: "Week 4", d: "Presentation", s: "upcoming" }
  ];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function row(iconName, label, title, text) {
    var li = el("li", "row2");
    var ico = el("span", "ico");
    ico.innerHTML = ICONS[iconName] || ICONS.harmony; // icons are fixed strings defined above
    var tx = el("div", "tx");
    if (label) tx.appendChild(el("small", "", label));
    tx.appendChild(el("strong", "", title));
    if (text) tx.appendChild(el("span", "d", text));
    li.appendChild(ico); li.appendChild(tx);
    return li;
  }

  function skeletonRow() {
    var li = el("li", "row2");
    li.appendChild(el("span", "ico"));
    var tx = el("div", "tx");
    tx.appendChild(el("span", "skel")); tx.appendChild(el("span", "skel"));
    li.appendChild(tx);
    return li;
  }

  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
    catch (e) { return ""; }
  }

  function paint(r, hideScores) {
    var num = $("score-num"), of = $("score-of"), val = $("g-val"), chips = $("chips");
    chips.textContent = "";

    // Score gauge
    if (r && !hideScores && r.score != null) {
      num.textContent = String(r.score);
      of.textContent = "out of 100";
      val.style.display = "";
      val.setAttribute("stroke-dasharray", (ARC * Math.max(0, Math.min(100, r.score)) / 100) + " 439.8");
    } else {
      val.style.display = "none";
      num.textContent = r && hideScores ? "Hidden" : "--";
      num.style.fontSize = r && hideScores ? "1.3rem" : "";
      of.textContent = r && hideScores ? "You chose to hide scores" : "out of 100";
    }
    var oldLink = $("full-link"); if (oldLink) oldLink.remove();
    if (r && r.id) {
      var fl2 = el("a", "card-link", "View full report");
      fl2.id = "full-link"; fl2.href = "/report?id=" + encodeURIComponent(r.id);
      $("insight-text").parentNode.insertBefore(fl2, $("insight-text").nextSibling);
    }
    if (r) {
      if (r.face_shape) chips.appendChild(el("span", "chip", "Face shape: " + r.face_shape.type + " (" + r.face_shape.confidence + "% confident)"));
      if (r.analyzed_at) chips.appendChild(el("span", "chip", "Analyzed " + fmtDate(r.analyzed_at)));
      $("insight-text").textContent = r.summary || "";
    }

    // Strengths
    var s = $("strengths"); s.textContent = "";
    if (r) r.strengths.forEach(function (x) { s.appendChild(row(x.icon, "", x.title, x.text)); });
    else { s.appendChild(skeletonRow()); s.appendChild(skeletonRow()); s.appendChild(skeletonRow()); }

    // Recommendations
    var rc = $("recs"); rc.textContent = "";
    if (r) r.recs.forEach(function (x) { rc.appendChild(row(x.icon, x.label, x.title, x.text)); });
    else {
      rc.appendChild(row("hair", "Hairstyle", "Appears after your analysis", ""));
      rc.appendChild(row("glasses", "Glasses", "Appears after your analysis", ""));
      rc.appendChild(row("grooming", "Grooming", "Appears after your analysis", ""));
    }

    // Plan
    var plan = r && r.plan ? r.plan : EMPTY_PLAN;
    var hasPlan = !!(r && r.plan);
    var tl = $("timeline"); tl.textContent = "";
    plan.forEach(function (p) {
      var li = el("li", "step " + p.s);
      li.appendChild(el("span", "node"));
      li.appendChild(el("strong", "", p.t));
      li.appendChild(el("span", "d", p.d));
      tl.appendChild(li);
    });
    var pill = $("plan-pill");
    pill.textContent = hasPlan ? "In progress" : (r ? "Full report" : "Not started");
    pill.className = "pill" + (hasPlan ? " active" : "");
    $("plan-note").textContent = hasPlan
      ? "Your plan is built from your analysis. Open your full report for every task."
      : (r ? "The full report includes a 7-day plan, and Coach a 30-day plan, both built from your analysis." : "Your plan is built from your own analysis, so it starts after your first one.");
    var oldPl = $("plan-link"); if (oldPl) oldPl.remove();
    if (hasPlan && r.id) {
      var pl2 = el("a", "card-link", "Open your checklist");
      pl2.id = "plan-link"; pl2.href = "/plan";
      $("plan-note").parentNode.insertBefore(pl2, $("plan-note").nextSibling);
    }
    $("sub").textContent = r ? "Your style journey continues." : "Let's find what suits you.";
  }

  var params = window.location.search;
  var demo = /[?&]demo=1/.test(params);
  var hideScores = false;
  var latest = null;
  paint(demo ? SAMPLE : latest, hideScores);
  if (demo) { $("demo-banner").hidden = false; setAccess("pro", "2999-01-01"); }

  // Open the settings panel from the avatar or footer link
  function openSettings() { $("settings").open = true; }
  $("avatar").addEventListener("click", openSettings);
  var fl = document.querySelector("[data-open=settings]");
  if (fl) fl.addEventListener("click", openSettings);
  if (window.location.hash === "#settings") openSettings();

  var ready = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_URL.indexOf("YOUR_") === -1 && window.supabase;
  if (!ready) { openSettings(); say("Setup is not finished: add your Supabase details in config.js.", "error"); return; }

  var sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  var form = $("prefs-form");
  var userId = null;
  var accessToken = null;
  var COLS = "display_name, age_range, hair_preference, facial_hair_preference, style_preference, hide_scores, age_confirmed_at, consent_at, plan, plan_expires_at, style_for, maintenance_preference, language";

  function showGate() {
    var wrap = el("div", "gate");
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    var card = el("div", "gate-card");
    card.appendChild(el("h2", "", "One last step"));
    card.appendChild(el("p", "card-text", "Facerizer is for adults, and it works with photos of your face. Please confirm to continue."));
    function check(text) {
      var l = el("label", "gate-check");
      var i = document.createElement("input"); i.type = "checkbox";
      l.appendChild(i); l.appendChild(el("span", "", text));
      card.appendChild(l);
      return i;
    }
    var age = check("I confirm that I am 18 years or older.");
    var con = check("I agree to the ");
    var cspan = con.parentNode.querySelector("span");
    function link(href, label) { var a = document.createElement("a"); a.href = href; a.target = "_blank"; a.rel = "noopener"; a.textContent = label; return a; }
    cspan.appendChild(link("/terms", "Terms"));
    cspan.appendChild(document.createTextNode(" and "));
    cspan.appendChild(link("/privacy", "Privacy Policy"));
    cspan.appendChild(document.createTextNode(", and I consent to my photos being processed to create my analysis."));
    var m = el("p", "msg"); m.setAttribute("role", "status");
    var go = el("button", "btn btn-primary btn-lg", "Continue"); go.type = "button"; go.style.width = "100%"; go.style.marginTop = "1rem";
    var out = el("button", "btn btn-outline btn-sm", "Log out instead"); out.type = "button"; out.style.marginTop = "0.75rem";
    card.appendChild(m); card.appendChild(go); card.appendChild(out);
    wrap.appendChild(card); document.body.appendChild(wrap);
    out.addEventListener("click", function () { sb.auth.signOut().then(function () { window.location.href = "/"; }); });
    go.addEventListener("click", function () {
      if (!age.checked || !con.checked) { m.textContent = "Please tick both boxes to continue."; m.className = "msg error"; return; }
      go.disabled = true; m.textContent = "Saving..."; m.className = "msg";
      sb.rpc("confirm_age_and_consent").then(function (res) {
        if (res.error) {
          console.error(res.error);
          go.disabled = false; m.textContent = "Could not save. Run google-setup.sql in Supabase and try again."; m.className = "msg error"; return;
        }
        wrap.remove();
      });
    });
  }

  function loadPhotos() {
    var list = $("thumbs"), note = $("photos-note"), delAll = $("del-photos");
    sb.from("photos").select("id, path, created_at").order("created_at", { ascending: false }).then(function (res) {
      list.textContent = "";
      if (res.error) {
        console.error(res.error);
        delAll.hidden = true;
        note.textContent = "Could not load your photos (" + res.error.message + "). Run m4-setup.sql in Supabase.";
        return;
      }
      var rows = res.data || [];
      delAll.hidden = rows.length === 0;
      if (!rows.length) {
        note.textContent = "No saved photos yet. Photos you save for analysis will appear here, and only you can see them.";
        return;
      }
      note.textContent = rows.length + " saved photo" + (rows.length > 1 ? "s" : "") + ". Only you can see them.";
      sb.storage.from("photos").createSignedUrls(rows.map(function (r) { return r.path; }), 600).then(function (s) {
        var urls = {};
        (s.data || []).forEach(function (x) { if (x.path) urls[x.path] = x.signedUrl; });
        rows.forEach(function (row) {
          var li = el("li", "thumb");
          var img = document.createElement("img");
          img.alt = "Your saved photo";
          img.loading = "lazy";
          if (urls[row.path]) img.src = urls[row.path];
          var meta = el("div", "meta");
          meta.appendChild(el("span", "", fmtDate(row.created_at)));
          var del = el("button", "", "Delete"); del.type = "button";
          del.addEventListener("click", function () {
            if (!window.confirm("Delete this photo permanently?")) return;
            del.disabled = true;
            sb.storage.from("photos").remove([row.path]).then(function (r1) {
              if (r1.error) { del.disabled = false; return window.alert("Could not delete the photo. Please try again."); }
              sb.from("photos").delete().eq("id", row.id).then(function () { loadPhotos(); });
            });
          });
          meta.appendChild(del);
          li.appendChild(img); li.appendChild(meta);
          list.appendChild(li);
        });
      });
    });
  }

  $("del-photos").addEventListener("click", function () {
    if (!window.confirm("Delete ALL your saved photos permanently?")) return;
    var btn = $("del-photos"); btn.disabled = true;
    sb.from("photos").select("id, path").then(function (res) {
      var rows = res.data || [];
      if (!rows.length) { btn.disabled = false; return loadPhotos(); }
      sb.storage.from("photos").remove(rows.map(function (r) { return r.path; })).then(function (r1) {
        if (r1.error) { btn.disabled = false; return window.alert("Could not delete the photos. Please try again."); }
        sb.from("photos").delete().eq("user_id", userId).then(function () { btn.disabled = false; loadPhotos(); });
      });
    });
  });

  var delBox = $("del-box"), delConfirm = $("del-confirm"), delOpen = $("del-account");
  delOpen.addEventListener("click", function () {
    delBox.hidden = false; delOpen.hidden = true;
  });
  $("del-cancel").addEventListener("click", function () {
    delBox.hidden = true; delOpen.hidden = false; $("acc-msg").textContent = "";
  });
  delConfirm.addEventListener("click", function () {
    var m = $("acc-msg");
    delConfirm.disabled = true;
    m.textContent = "Deleting your account..."; m.className = "msg";
    fetch("/api/delete-account", { method: "POST", headers: { Authorization: "Bearer " + accessToken } })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = {};
          try { j = JSON.parse(t); } catch (e) {}
          return { ok: r.ok, status: r.status, j: j };
        });
      })
      .then(function (x) {
        if (!x.ok) {
          var d = x.j.error || ("Server returned " + x.status);
          if (x.status === 404) d = "The delete function was not found (404). Check that api/delete-account.js is in GitHub and Vercel has redeployed";
          if (x.j.detail) d += " [" + x.j.detail + "]";
          throw new Error(d);
        }
        m.textContent = "Your account has been deleted."; m.className = "msg ok";
        return sb.auth.signOut().catch(function () {});
      })
      .then(function () { window.location.href = "/?account_deleted=1"; })
      .catch(function (err) {
        delConfirm.disabled = false;
        m.textContent = "Could not delete: " + err.message;
        m.className = "msg error";
      });
  });

  function loadHistory() {
    var list = $("hist-list"), note = $("hist-note");
    sb.from("analyses").select("id, result, created_at").eq("status", "done").order("created_at", { ascending: false }).limit(30).then(function (res) {
      list.textContent = "";
      if (res.error) { console.error(res.error); note.textContent = "Could not load your reports (" + res.error.message + ")."; return; }
      var rows = res.data || [];
      if (!rows.length) { note.textContent = "No reports yet. Your analyses will be listed here."; return; }
      note.textContent = rows.length + " report" + (rows.length > 1 ? "s" : "") + ". Only you can see them.";
      rows.forEach(function (row) {
        var x = row.result || {};
        var li = el("li", "row2");
        var ico = el("span", "ico"); ico.innerHTML = ICONS.harmony;
        var tx = el("div", "tx");
        tx.appendChild(el("strong", "", fmtDate(row.created_at)));
        var bits = [];
        if (x.face_shape) bits.push(x.face_shape.type + " face");
        if (x.score != null && !hideScores) bits.push(x.score + "/100");
        if (x.plan) bits.push(x.plan.charAt(0).toUpperCase() + x.plan.slice(1) + " plan");
        tx.appendChild(el("span", "d", bits.join("  -  ")));
        var act = el("div", "hist-actions");
        var view = el("a", "card-link", "View report"); view.href = "/report?id=" + encodeURIComponent(row.id); view.style.marginTop = "0";
        var del = el("button", "linkbtn", "Delete"); del.type = "button";
        del.addEventListener("click", function () {
          if (!window.confirm("Delete this report permanently?")) return;
          del.disabled = true;
          sb.from("analyses").delete().eq("id", row.id).then(function (r2) {
            if (r2.error) { del.disabled = false; return window.alert("Could not delete the report. Please try again."); }
            loadHistory(); loadLatest();
          });
        });
        act.appendChild(view); act.appendChild(del);
        tx.appendChild(act);
        li.appendChild(ico); li.appendChild(tx);
        list.appendChild(li);
      });
    });
  }

  function loadPayments() {
    var list = $("pay-list"), note = $("pay-note");
    if (!list) return;
    sb.from("payments").select("created_at, plan, period, amount, status, paid_at, currency").eq("status", "paid").order("created_at", { ascending: false }).limit(20).then(function (res) {
      list.textContent = "";
      if (res.error) { console.error(res.error); note.textContent = "Could not load your payments."; return; }
      var rows = res.data || [];
      if (!rows.length) { note.textContent = "No payments yet."; return; }
      note.textContent = "Your payments";
      rows.forEach(function (p) {
        var li = el("li", "row2");
        var ico = el("span", "ico"); ico.innerHTML = ICONS.harmony;
        var tx = el("div", "tx");
        tx.appendChild(el("strong", "", ({ report: "Full report", coach: "Coach", starter: "Starter", premium: "Premium" }[p.plan] || "Pro") + " - " + ({ once: "one time", week: "7 days", year: "1 year" }[p.period] || "30 days")));
        tx.appendChild(el("span", "d", fmtDate(p.paid_at || p.created_at) + "  -  " + (p.currency === "USD" ? "$" + (p.amount / 100).toFixed(2) : "Rs. " + Math.round(p.amount / 100).toLocaleString("en-IN"))));
        li.appendChild(ico); li.appendChild(tx); list.appendChild(li);
      });
    });
  }

  function toReport(row) {
    var x = row.result || {};
    var recs = [];
    if (x.hairstyles && x.hairstyles[0]) recs.push({ icon: "hair", label: "Recommended hairstyle", title: x.hairstyles[0].name, text: x.hairstyles[0].why });
    if (x.glasses && x.glasses[0]) recs.push({ icon: "glasses", label: "Suggested glasses", title: x.glasses[0].shape + " frames", text: x.glasses[0].why });
    if (x.grooming && x.grooming[0]) recs.push({ icon: "grooming", label: "Grooming tip", title: x.grooming[0].title, text: x.grooming[0].text });
    var plan = null;
    if (x.plan_weeks && x.plan_weeks.length) plan = x.plan_weeks.map(function (w, i) { return { t: "Week " + w.week, d: w.title, s: i === 0 ? "current" : "upcoming" }; });
    return { id: row.id, score: x.score, analyzed_at: row.created_at, face_shape: x.face_shape, summary: x.summary, strengths: (x.strengths || []).slice(0, 4), recs: recs, plan: plan };
  }

  function loadLatest() {
    sb.from("analyses").select("id, result, created_at").eq("status", "done").order("created_at", { ascending: false }).limit(1).maybeSingle().then(function (res) {
      if (res.error) { console.error("Load analysis failed:", res.error); return; }
      if (res.data && res.data.result) { latest = toReport(res.data); paint(demo ? SAMPLE : latest, hideScores); }
    });
  }

  // Progress and Before and after: "Open" for an active Starter or Pro plan, "See Starter and Pro" for everyone else
  function setAccess(plan, until) {
    var paid = (plan === "coach" || plan === "starter" || plan === "pro") && !!until && new Date(until).getTime() > Date.now();
    ["prog-cta", "cmp-cta"].forEach(function (id) {
      var box = $(id); if (!box) return;
      box.querySelector("[data-open]").hidden = !paid;
      box.querySelector("[data-lock]").hidden = paid;
      box.hidden = false;
    });
  }

  // Report credits: bought with the Full report (Rs 49 / $2) and used for one new full analysis.
  function showCredits() {
    var n = $("credit-note"); if (!n) return;
    sb.auth.getSession().then(function (r) {
      var s = r.data && r.data.session; if (!s) return;
      return fetch("/api/create-order", { headers: { Authorization: "Bearer " + s.access_token } }).then(function (x) { return x.json(); }).then(function (j) {
        var c = Number(j && j.credits) || 0; if (!c) return;
        n.textContent = "You have " + c + " report credit" + (c === 1 ? "" : "s") + ". Your next analysis will use one and show the full report.";
        n.hidden = false;
      });
    }).catch(function () {});
  }

  function updateChip(plan, until) {
    var chip = $("plan-chip"); if (!chip) return;
    var names = { free: "Free", coach: "Coach", starter: "Starter", pro: "Pro" }, caps = { free: 1, coach: 4, starter: 7, pro: 25 };
    if (!names[plan]) plan = "free";
    var q = sb.from("analyses").select("id", { count: "exact", head: true }).eq("status", "done");
    if (plan === "starter") q = q.gte("created_at", new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString());
    else if (plan === "coach") q = q.gte("created_at", new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString());
    else if (plan !== "free") { var d = new Date(); q = q.gte("created_at", new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString()); }
    q.then(function (res) {
      var used = res.count || 0;
      chip.textContent = names[plan] + " plan \u00b7 " + used + " of " + caps[plan] + " analyses used" + (plan === "free" ? "" : plan === "starter" ? " in the last 7 days" : plan === "coach" ? " in the last 30 days" : " this month") + (until && plan !== "free" ? " \u00b7 until " + fmtDate(until) : "");
    });
  }

  $("logout").addEventListener("click", function () {
    sb.auth.signOut().then(function () { window.location.href = "/"; });
  });

  function firstName(s) { return (s || "").trim().split(/\s+/)[0]; }

  function paintHeader(user, name) {
    var shown = firstName(name) || firstName((user.user_metadata || {}).display_name) || (user.email || "").split("@")[0] || "";
    $("greet").textContent = shown ? "Welcome back, " + shown : "Welcome back";
    $("avatar").textContent = (shown.charAt(0) || "F").toUpperCase();
    $("signed-in").textContent = "Signed in as " + (user.email || "");
    if (!user.email_confirmed_at) $("verify-banner").hidden = false;
  }

  sb.auth.getSession().then(function (r) {
    var session = r.data.session;
    if (!session) { window.location.href = "/login"; return; }
    if (session.user && session.user.is_anonymous === true) { window.location.href = "/signup"; return; } // guest: sign up first
    try {
      var nx = localStorage.getItem("fz_next");
      if (nx && /^\/[a-z]/i.test(nx)) { localStorage.removeItem("fz_next"); window.location.href = nx; return; }
    } catch (e) {}
    var user = session.user;
    userId = user.id;
    accessToken = session.access_token;
    paintHeader(user, "");
    loadPhotos();
    loadLatest();
    loadHistory();
    loadPayments();

    sb.from("profiles").select(COLS).eq("id", userId).maybeSingle().then(function (res) {
      if (res.error) {
        console.error("Load profile failed:", res.error);
        openSettings();
        return say("Could not load your details (" + res.error.message + ").", "error");
      }
      if (!res.data) {
        openSettings();
        return say("Your profile record is missing. Run the latest SQL (setup-v2.sql) in Supabase, then refresh.", "error");
      }
      var p = res.data;
      form.elements["name"].value = p.display_name || "";
      form.elements["age_range"].value = p.age_range || "";
      form.elements["hair_preference"].value = p.hair_preference || "";
      form.elements["facial_hair_preference"].value = p.facial_hair_preference || "";
      form.elements["style_preference"].value = p.style_preference || "";
      form.elements["style_for"].value = p.style_for || "";
      form.elements["maintenance_preference"].value = p.maintenance_preference || "";
      form.elements["language"].value = p.language || "en";
      form.elements["hide_scores"].checked = !!p.hide_scores;
      hideScores = !!p.hide_scores;
      updateChip(p.plan || "free", p.plan_expires_at);
      showCredits();
      if (!demo) setAccess(p.plan || "free", p.plan_expires_at);
      paintHeader(user, p.display_name);
      paint(demo ? SAMPLE : latest, hideScores);
      if (!p.age_confirmed_at || !p.consent_at) showGate();
    });
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!userId) return;
    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true; say("Saving...");
    var payload = {
      display_name: form.elements["name"].value.trim() || null,
      age_range: form.elements["age_range"].value || null,
      hair_preference: form.elements["hair_preference"].value || null,
      facial_hair_preference: form.elements["facial_hair_preference"].value || null,
      style_preference: form.elements["style_preference"].value || null,
      style_for: form.elements["style_for"].value || null,
      maintenance_preference: form.elements["maintenance_preference"].value || null,
      language: form.elements["language"].value || "en",
      hide_scores: form.elements["hide_scores"].checked
    };
    sb.from("profiles").update(payload).eq("id", userId).select("display_name").then(function (res) {
      btn.disabled = false;
      if (res.error) {
        console.error("Save failed:", res.error);
        return say("Could not save (" + res.error.message + "). Run the latest SQL (setup-v2.sql) in Supabase.", "error");
      }
      if (!res.data || res.data.length === 0) {
        return say("Could not save: your profile record is missing. Run setup-v2.sql in Supabase.", "error");
      }
      say("Saved.", "ok");
      hideScores = payload.hide_scores;
      $("greet").textContent = payload.display_name ? "Welcome back, " + firstName(payload.display_name) : "Welcome back";
      $("avatar").textContent = ((firstName(payload.display_name) || "F").charAt(0)).toUpperCase();
      paint(demo ? SAMPLE : latest, hideScores);
    });
  });
})();
