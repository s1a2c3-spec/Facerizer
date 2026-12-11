(function () {
  var cfg = window.FACERIZER || {};
  var $ = function (id) { return document.getElementById(id); };
  var ARC = 329.9;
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

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function state(t, err) { var s = $("state"); s.textContent = t; s.style.color = err ? "#b3261e" : ""; }

  var ready = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_URL.indexOf("YOUR_") === -1 && window.supabase;
  if (!ready) return state("Setup is not finished: add your Supabase details in config.js.", true);

  var id = new URLSearchParams(window.location.search).get("id");
  if (!id) return state("No report selected. Open a report from your dashboard.", true);

  var sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  var fbMap = {};
  var profile = null; // saved choices from the grooming_profile table. null = table not set up yet, so the new controls stay hidden
  var isGuest = false; // true for a visitor who analysed without an account (guest mode)

  // Guest: show the sign-up box, hide Dashboard / New analysis / the unlock upsell (a guest has no dashboard).
  function guestUi() {
    var box = $("guest-box");
    if (!box) return;
    box.hidden = !isGuest;
    if (!isGuest) return;
    var d = $("dash-link"), h = $("hero-actions");
    if (d) d.style.display = "none";   // style, not "hidden": .btn has its own display and would ignore the attribute
    if (h) h.style.display = "none";
    var su = $("guest-signup");
    if (su) su.addEventListener("click", function () { try { localStorage.setItem("fz_next", window.location.pathname + window.location.search); } catch (e) {} });
  }
  var userIdRef = null;
  var PROFILE_FIELDS = ["skin_type", "sensitive_skin", "routine_in_plan", "barber_picks"];
  // Save one or more choices. Resolves true when saved. The local copy changes only after the save worked.
  function saveProfile(patch) {
    if (!profile || !userIdRef) return Promise.resolve(false);
    var row = { user_id: userIdRef, updated_at: new Date().toISOString() };
    PROFILE_FIELDS.forEach(function (k) { row[k] = Object.prototype.hasOwnProperty.call(patch, k) ? patch[k] : profile[k]; });
    return sb.from("grooming_profile").upsert(row, { onConflict: "user_id" }).then(function (res) {
      if (res && res.error) { console.error(res.error); return false; }
      Object.keys(patch).forEach(function (k) { profile[k] = patch[k]; });
      return true;
    }, function (e) { console.error(e); return false; });
  }
  var analysisIdRef = null;

  function feedback(type, name) {
    var wrap = el("div", "fb");
    var key = type + "|" + name;
    var cur = fbMap[key] || null;
    var like = el("button", cur && cur.liked === true ? "on" : "", "Like");
    var no = el("button", cur && cur.liked === false ? "on" : "", "Not for me");
    like.type = "button"; no.type = "button";
    var sel = el("select"); sel.setAttribute("aria-label", "Why not?");
    [["", "Why not? (optional)"], ["Too long", "Too long"], ["Too short", "Too short"], ["Too much upkeep", "Too much upkeep"], ["Not my style", "Not my style"], ["Does not suit my hair", "Does not suit my hair"]].forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; sel.appendChild(op); });
    sel.style.display = cur && cur.liked === false ? "" : "none";
    if (cur && cur.note) sel.value = cur.note;
    function save(liked, note) {
      fbMap[key] = { liked: liked, note: note || null };
      sb.from("analysis_feedback").upsert({ user_id: userIdRef, analysis_id: analysisIdRef, item_type: type, item_name: name, liked: liked, note: note || null }, { onConflict: "user_id,analysis_id,item_type,item_name" }).then(function (res) { if (res.error) console.error(res.error); });
    }
    like.addEventListener("click", function () { like.className = "on"; no.className = ""; sel.style.display = "none"; save(true, null); });
    no.addEventListener("click", function () { no.className = "on"; like.className = ""; sel.style.display = ""; save(false, sel.value); });
    sel.addEventListener("change", function () { save(false, sel.value); });
    wrap.appendChild(like); wrap.appendChild(no); wrap.appendChild(sel);
    return wrap;
  }

  function hairArt(h) {
    var H = window.facerizerHair;
    return H ? H.svg(H.keyFor(h.name, h.length)) : null;
  }

  function row(icon, label, title, text, tags, example, fb, barber, art) {
    var li = el("li", "row2");
    var ico = el("span", art ? "ico art" : "ico");
    ico.innerHTML = art || ICONS[icon] || ICONS.harmony;
    var tx = el("div", "tx");
    if (label) tx.appendChild(el("small", "", label));
    tx.appendChild(el("strong", "", title));
    if (text) tx.appendChild(el("span", "d", text));
    if (barber) { var bq = el("span", "d", "Tell your barber: " + barber); bq.style.fontStyle = "italic"; tx.appendChild(bq); }
    if (tags && tags.length) { var w = el("div"); tags.forEach(function (t) { w.appendChild(el("span", "tag", t)); }); tx.appendChild(w); }
    if (example) {
      var a = el("a", "ex-link", "See examples");
      a.href = "https://www.google.com/search?tbm=isch&q=" + encodeURIComponent(example);
      a.target = "_blank"; a.rel = "noopener";
      tx.appendChild(a);
    }
    if (fb) tx.appendChild(feedback(fb.type, fb.name));
    li.appendChild(ico); li.appendChild(tx);
    return li;
  }
  // Where "unlock" goes: a visitor without an account signs up first; everyone else pays for this report.
  function unlockHref() { return isGuest || !analysisIdRef ? "/signup" : "/checkout?plan=report&analysis=" + encodeURIComponent(analysisIdRef); }
  function locked(text) {
    var d = el("div", "locked");
    d.appendChild(document.createTextNode(text));
    d.appendChild(document.createElement("br"));
    var a = el("a", "", "Unlock the full report"); a.href = unlockHref();
    d.appendChild(a);
    return d;
  }
  function fill(id2, nodes) { var t = $(id2); t.textContent = ""; nodes.forEach(function (n) { t.appendChild(n); }); }

  var current = null;

  function loadJsPdf() {
    return new Promise(function (resolve, reject) {
      if (window.jspdf) return resolve();
      var sc = document.createElement("script");
      sc.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
      sc.onload = resolve;
      sc.onerror = function () { reject(new Error("Could not load the PDF tool. Check your internet and try again.")); };
      document.head.appendChild(sc);
    });
  }
  function download(kind) {
    var m = $("dl-msg");
    if (current && current.r && current.r.language === "hi") {
      m.textContent = "PDF for Hindi reports is coming soon. Please use the Hinglish or English report for PDF, or read it on this page."; m.className = "msg";
      return;
    }
    m.textContent = "Preparing your PDF..."; m.className = "msg";
    loadJsPdf().then(function () {
      if (!window.facerizerPdf) throw new Error("PDF file is missing. Upload pdf.js to GitHub.");
      try { (window.fzTrack || function (n, p) { (window.fzQ = window.fzQ || []).push([n, p]); })("pdf_download", { kind: kind }); } catch (e) {}
      window.facerizerPdf(current.r, current.created, kind, { hideScores: current.hide, picks: ((profile && profile.barber_picks) || {})[analysisIdRef] || [] });
      m.textContent = "Done. Check your downloads."; m.className = "msg ok";
    }).catch(function (e) { console.error(e); m.textContent = e.message || "Could not create the PDF."; m.className = "msg error"; });
  }
  $("dl-barber").addEventListener("click", function () { download("barber"); });
  $("dl-full").addEventListener("click", function () { download("full"); });

  // Exercise starter: 3 easy exercises (1 on the free report) and how to begin, in the report language.
  function renderExercises(r, isFree) {
    var D = window.FZ_EX, sec = $("ex-sec"), box = $("r-ex");
    if (!D || !box) { if (sec) { sec.hidden = true; } return; }
    var lang = (r && D.ui[r.language]) ? r.language : "en", L = D.ui[lang];
    var byId = {}; D.list.forEach(function (e) { byId[e.id] = e; });
    box.textContent = "";
    box.appendChild(el("p", "card-text", L.intro));
    var grid = el("div", "fgrid");
    (isFree ? D.starter.slice(0, 1) : D.starter).forEach(function (id) {
      var e = byId[id]; if (!e) { return; }
      var t = e.t[lang], c = el("div", "fcard");
      c.appendChild(el("h3", "", t.n));
      c.appendChild(el("p", "", L.dose + ": " + t.d));
      var ol = el("ol"); ol.style.cssText = "margin:.5rem 0 0;padding-left:1.1rem;font-size:.82rem;color:var(--muted-fg);line-height:1.6";
      t.s.forEach(function (x) { ol.appendChild(el("li", "", x)); });
      c.appendChild(ol); grid.appendChild(c);
    });
    box.appendChild(grid);
    L.weeks.forEach(function (w) {
      var d = el("div", "wk"); d.appendChild(el("h3", "", w.t)); d.appendChild(el("p", "fine", w.x)); box.appendChild(d);
    });
    box.appendChild(el("p", "fine", L.tips));
    box.appendChild(el("p", "fine", L.safety));
    box.appendChild(el("p", "fine", L.evidence));
    var go = el("a", "ex-link", "See all exercises and build your routine"); go.href = "/exercises"; go.style.marginTop = "1rem";
    go.addEventListener("click", function () { try { localStorage.setItem("fz_ex_lang", lang); } catch (e2) {} });
    box.appendChild(go);
    box.setAttribute("lang", lang === "hi" ? "hi" : lang === "hinglish" ? "hi-Latn" : "en-IN");
    sec.hidden = false;
  }

  function render(r, created, hide) {
    var isFree = r.plan === "free" || !r.features;
    current = { r: r, created: created, hide: hide };
    $("dl-box").hidden = false;
    if (isFree) {
      $("dl-buttons").hidden = true;
      var dl = $("dl-locked"); dl.hidden = false; dl.textContent = ""; dl.appendChild(locked("The barber card and PDF download are in the full report."));
    }
    $("r-date").textContent = "Analyzed " + new Date(created).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

    // score
    var num = $("score-num"), of = $("score-of"), val = $("g-val");
    if (r.score != null && !hide) {
      num.textContent = String(r.score); of.textContent = "out of 100";
      val.style.display = ""; val.setAttribute("stroke-dasharray", (ARC * Math.max(0, Math.min(100, r.score)) / 100) + " 439.8");
    } else {
      num.textContent = hide ? "Hidden" : "--"; num.style.fontSize = "1.3rem";
      of.textContent = hide ? "You chose to hide scores" : "Measurements were not available";
    }
    var chips = $("chips"); chips.textContent = "";
    if (r.face_shape) chips.appendChild(el("span", "chip", "Face shape: " + r.face_shape.type + " (" + r.face_shape.confidence + "% confident)"));
    $("insight-text").textContent = r.summary || "";

    // strengths and improvements
    fill("r-strengths", (r.strengths || []).map(function (s) { return row(s.icon, "", s.title, s.text); }));
    if (r.improvements && r.improvements.length) fill("r-improve", r.improvements.map(function (s) { return row("harmony", "", s.title, s.text); }));
    else fill("r-improve", [locked("Areas to refine, with a practical fix for each, are in the full report.")]);

    try { (window.fzTrack || function (n, p) { (window.fzQ = window.fzQ || []).push([n, p]); })("report_view", { plan: isFree ? "free" : "paid" }); } catch (e) {}
    // Your recommendations: Hairstyles, Glasses, Grooming tips, Feature by feature (see recs.js)
    window.FZRecs.render($("fzr"), r, {
      isFree: isFree,
      feedback: feedback,
      profile: profile,
      saveProfile: saveProfile,
      analysisId: analysisIdRef,
      profileHref: "/profile?from=" + encodeURIComponent(analysisIdRef || ""),
      hairArt: hairArt,
      onBarber: function () { download("barber"); },
      planHref: r.plan_weeks && r.plan_weeks.length ? "/plan" : null,
      proHref: unlockHref(),
      cardId: "fz-card"
    });

    // skincare
    var sk = $("r-skin"); sk.textContent = "";
    if (r.skincare) {
      var cols = el("div", "skin-cols");
      [["Morning", r.skincare.morning], ["Evening", r.skincare.evening]].forEach(function (p) {
        var d = el("div"); d.appendChild(el("h3", "", p[0]));
        var ul = el("ul"); (p[1] || []).forEach(function (x) { ul.appendChild(el("li", "", x)); });
        d.appendChild(ul); cols.appendChild(d);
      });
      sk.appendChild(cols);
      sk.appendChild(el("p", "fine", r.skincare.note));
    } else sk.appendChild(locked("A simple morning and evening skincare routine is in the full report."));

    // plan
    var pl = $("r-plan"); pl.textContent = "";
    if (r.plan_weeks && r.plan_weeks.length) {
      r.plan_weeks.forEach(function (w) {
        var d = el("div", "wk"); d.appendChild(el("h3", "", "Week " + w.week + ": " + w.title));
        var ul = el("ul"); (w.tasks || []).forEach(function (t) { ul.appendChild(el("li", "", t)); });
        d.appendChild(ul); pl.appendChild(d);
      });
      var go = el("a", "ex-link", "Open your checklist and daily routine"); go.href = "/plan"; go.style.marginTop = "1rem";
      pl.appendChild(go);
    } else pl.appendChild(locked("Your day-by-day plan is in the full report."));

    try { renderExercises(r, isFree); } catch (e) { var xs = $("ex-sec"); if (xs) { xs.hidden = true; } }

    $("upsell").hidden = !isFree || isGuest;
    var ua = $("upsell").querySelector("a"); if (ua) ua.href = unlockHref();
    if (isFree && !isGuest) {
      // show the price on the button (the server knows the visitor's currency)
      fetch("/api/create-order").then(function (x) { return x.json(); }).then(function (j) {
        if (!j || !j.prices || !j.prices.report || !ua) return;
        var n = j.prices.report.once; ua.textContent = "Unlock the full report for " + (j.currency === "USD" ? "$" + n : "\u20B9" + n);
      }).catch(function () {});
    }
    guestUi();
    $("state").hidden = true;
    $("report").hidden = false;
  }

  // The photo card on top of the report: the person's own photo with 5 numbered labels, scores, notes and a Download image button.
  function showCard(row, hide, prof) {
    var box = $("fz-card"); if (!box || !window.FZCard || !row.result) return;
    var paid = !!(prof && prof.plan && prof.plan !== "free" && (!prof.plan_expires_at || new Date(prof.plan_expires_at) > new Date()));
    var h = window.FZCard.render(box, { result: row.result, plan: paid ? "pro" : "free", hideScores: hide });
    box.hidden = false;
    if (!row.photo_id) { h.setPhoto(null); return; }
    sb.from("photos").select("path").eq("id", row.photo_id).maybeSingle().then(function (p) {
      if (!p.data || !p.data.path) return h.setPhoto(null);
      return sb.storage.from("photos").createSignedUrl(p.data.path, 3600).then(function (u) { h.setPhoto(u.data && u.data.signedUrl ? u.data.signedUrl : null); });
    }).catch(function () { h.setPhoto(null); });
  }

  sb.auth.getSession().then(function (s) {
    var session = s.data.session;
    if (!session) { window.location.href = "/login"; return; }
    userIdRef = session.user.id; analysisIdRef = id;
    isGuest = !!(session.user && session.user.is_anonymous === true);
    Promise.all([
      sb.from("analyses").select("id, status, plan, result, created_at, photo_id").eq("id", id).maybeSingle(),
      sb.from("profiles").select("hide_scores, plan, plan_expires_at").eq("id", session.user.id).maybeSingle(),
      sb.from("analysis_feedback").select("item_type, item_name, liked, note").eq("analysis_id", id),
      sb.from("grooming_profile").select("*").eq("user_id", session.user.id).maybeSingle()
    ]).then(function (out) {
      var a = out[0], p = out[1];
      if (out[3] && !out[3].error) profile = Object.assign({ skin_type: null, sensitive_skin: false, routine_in_plan: false, barber_picks: {} }, out[3].data || {});
      ((out[2] && out[2].data) || []).forEach(function (f) { fbMap[f.item_type + "|" + f.item_name] = { liked: f.liked, note: f.note }; });
      if (a.error) { console.error(a.error); return state("Could not load this report (" + a.error.message + "). Run m5-setup.sql in Supabase.", true); }
      if (!a.data || a.data.status !== "done" || !a.data.result) return state("This report was not found, or it is not ready.", true);
      render(a.data.result, a.data.created_at, !!(p.data && p.data.hide_scores));
      try { showCard(a.data, !!(p.data && p.data.hide_scores), p.data); } catch (e) { console.error("card", e); }
    });
  });
})();
