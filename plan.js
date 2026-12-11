(function () {
  var cfg = window.FACERIZER || {};
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function state(t, err) { var s = $("state"); s.hidden = false; s.textContent = t; s.style.color = err ? "#b3261e" : ""; }
  function say(t, type) { var m = $("p-msg"); m.textContent = t || ""; m.className = "msg " + (type || ""); }

  var ready = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_URL.indexOf("YOUR_") === -1 && window.supabase;
  if (!ready) return state("Setup is not finished: add your Supabase details in config.js.", true);
  var sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  var userId = null, analysis = null;
  var plan = [], done = {};
  var dayNo = 1;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function today() { return ymd(new Date()); }

  function totals() {
    var total = 0, got = 0;
    plan.forEach(function (w) { (w.tasks || []).forEach(function (t, i) { total++; if (done["w" + w.week + "t" + i]) got++; }); });
    return { total: total, got: got };
  }
  function paintProgress() {
    var t = totals();
    $("p-wk-total").textContent = t.got + " of " + t.total + " tasks done";
    plan.forEach(function (w) {
      var c = document.getElementById("wk-count-" + w.week); if (!c) return;
      var g = 0; (w.tasks || []).forEach(function (x, i) { if (done["w" + w.week + "t" + i]) g++; });
      c.textContent = g + " of " + (w.tasks || []).length;
    });
  }

  function toggleTask(key, checked, li, input) {
    input.disabled = true;
    var req = checked
      ? sb.from("plan_progress").insert({ user_id: userId, analysis_id: analysis.id, task_key: key })
      : sb.from("plan_progress").delete().eq("analysis_id", analysis.id).eq("task_key", key);
    req.then(function (res) {
      input.disabled = false;
      if (res.error) { console.error(res.error); input.checked = !checked; return say("Could not save that. Run m6-plan.sql in Supabase, then try again.", "error"); }
      if (checked) done[key] = true; else delete done[key];
      li.className = "task" + (checked ? " done" : "");
      say(""); paintProgress();
    });
  }

  function weeksCard(w, currentWeek) {
    var d = el("details", "cx wkcard" + (w.week === currentWeek ? " now" : ""));
    if (w.week === currentWeek) d.open = true;
    var sm = el("summary");
    sm.appendChild(el("h2", "", "Week " + w.week + ": " + w.title));
    var c = el("span", "count"); c.id = "wk-count-" + w.week; sm.appendChild(c);
    d.appendChild(sm);
    (w.tasks || []).forEach(function (t, i) {
      var key = "w" + w.week + "t" + i;
      var lab = el("label", "task" + (done[key] ? " done" : ""));
      var inp = document.createElement("input"); inp.type = "checkbox"; inp.checked = !!done[key];
      inp.addEventListener("change", function () { toggleTask(key, inp.checked, lab, inp); });
      lab.appendChild(inp); lab.appendChild(el("span", "", t));
      d.appendChild(lab);
    });
    return d;
  }

  // ---------- the 30-day plan ----------
  function renderMonth() {
    var list = $("p-weeks"); list.textContent = "";
    var cw = Math.min(plan.length ? plan[plan.length - 1].week : 4, Math.max(1, Math.ceil(Math.min(dayNo, 30) / 7)));
    plan.forEach(function (w) { list.appendChild(weeksCard(w, cw)); });
    paintProgress();
  }

  function renderAll() {
    $("p-title").textContent = plan.length === 1 ? "Your 7-day plan" : "Your 30-day plan";
    // the day you are on is shown in Today's Plan (Active Plan Day), so this line no longer counts calendar days
    $("p-sub").textContent = "A small plan for every day, plus the weekly goals from your report.";
    renderMonth();
  }

  sb.auth.getSession().then(function (s) {
    var session = s.data.session;
    if (!session) { window.location.href = "/login"; return; }
    userId = session.user.id;

    sb.from("analyses").select("id, plan, result, created_at").eq("status", "done").order("created_at", { ascending: false }).limit(1).maybeSingle().then(function (res) {
      if (res.error) { console.error(res.error); return state("Could not load your plan (" + res.error.message + ").", true); }
      if (!res.data) {
        $("state").hidden = false; $("state").textContent = "";
        var a = el("a", "", "Run your first analysis"); a.href = "/analyze/"; a.style.color = "var(--primary)";
        $("state").appendChild(document.createTextNode("You do not have a plan yet. ")); $("state").appendChild(a);
        return;
      }
      analysis = res.data;
      var r = analysis.result || {};
      if (!r.plan_weeks || !r.plan_weeks.length) { $("state").hidden = true; $("locked").hidden = false; return; }
      plan = r.plan_weeks;
      $("p-report").href = "/report?id=" + encodeURIComponent(analysis.id);
      dayNo = Math.floor((Date.now() - new Date(analysis.created_at).getTime()) / 86400000) + 1;

      sb.from("plan_progress").select("task_key").eq("analysis_id", analysis.id).then(function (o2) {
        if (o2.error) { console.error(o2.error); return state("Could not load your progress. Run m6-plan.sql in Supabase, then refresh.", true); }
        (o2.data || []).forEach(function (x) { done[x.task_key] = true; });
        // the weekly goals stay closed under Today's Plan, and open by themselves if Today's Plan cannot be shown
        var weekly = $("p-weekly");
        if (window.FZToday) window.FZToday.init({ sb: sb, userId: userId, reportId: analysis.id, cardSkin: r.card && r.card.skin ? r.card.skin.type : "", onReady: function (shown) { weekly.open = !shown; } });
        else weekly.open = true;
        renderAll();
        $("state").hidden = true; $("plan").hidden = false;
      });
    });
  });
})();
