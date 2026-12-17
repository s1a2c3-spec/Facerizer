// Landing page: arrows for the example-card carousel (swiping works without this file).
(function () {
  var rail = document.querySelector(".rail");
  var btns = document.querySelectorAll(".reel-btn");
  if (!rail || !btns.length) return;
  function step() { var c = rail.querySelector(".rc"); return c ? c.getBoundingClientRect().width + 16 : 300; }
  function sync() {
    var max = rail.scrollWidth - rail.clientWidth - 2;
    btns.forEach(function (b) {
      var d = parseInt(b.getAttribute("data-dir"), 10);
      b.disabled = d < 0 ? rail.scrollLeft <= 2 : rail.scrollLeft >= max;
    });
  }
  btns.forEach(function (b) {
    b.addEventListener("click", function () {
      var d = parseInt(b.getAttribute("data-dir"), 10);
      var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      rail.scrollBy({ left: d * step(), behavior: reduce ? "auto" : "smooth" });
    });
  });
  rail.addEventListener("scroll", function () { window.requestAnimationFrame(sync); }, { passive: true });
  window.addEventListener("resize", sync);
  sync();
})();

// Landing hero: plays the looping video and drives the scan overlay from the video's own clock,
// so the beam always sits on the edge where "before" turns into "after".
// Desktop uses hero-wide.*, phones use hero.*. Without JS, with reduced motion, data saver, or if playback
// is blocked, the poster (CSS background) and the finished overlay stay.
(function () {
  var media = document.getElementById("hero-media");
  var video = media && media.querySelector("video");
  if (!video) return;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var conn = navigator.connection || {};
  if (reduce || conn.saveData) return;

  var rect = document.getElementById("hm-revr");
  // Timeline (seconds) of the video: beam and wipe 1.2 to 3.2, lines 3.0, chip 3.9, fade out 6.0, loop 6.8
  var T = { wipe0: 1.2, wipe1: 3.2, meas: 3.0, done: 3.4, chip: 3.9, out: 6.0 };
  var wide = window.matchMedia("(min-width: 1100px)");
  var live = false, handle = null, started = false;
  var classes = ["ph-scan", "m-on", "d-on", "c-on", "o-out"];

  function setClass(name, on) { if (media.classList.contains(name) !== on) media.classList.toggle(name, on); }
  function tick(t) {
    var p = Math.min(1, Math.max(0, (t - T.wipe0) / (T.wipe1 - T.wipe0)));
    media.style.setProperty("--p", p.toFixed(4));
    if (rect) rect.setAttribute("height", (p * 720).toFixed(1));
    setClass("ph-scan", t >= T.wipe0 && t < T.wipe1);
    setClass("m-on", t >= T.meas && t < T.out);
    setClass("d-on", t >= T.done);
    setClass("c-on", t >= T.chip && t < T.out);
    setClass("o-out", t >= T.out);
  }
  function schedule() {
    if (handle !== null) { if (handle.v && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(handle.id); else if (!handle.v) cancelAnimationFrame(handle.id); }
    handle = video.requestVideoFrameCallback
      ? { v: true, id: video.requestVideoFrameCallback(frame) }
      : { v: false, id: requestAnimationFrame(frame) };
  }
  function frame() {
    handle = null;
    if (!live) return;
    tick(video.currentTime);
    schedule();
  }
  function pickSrc() {
    var mp4 = video.canPlayType('video/mp4; codecs="avc1.42E01E"') !== "";
    return "/" + (wide.matches ? "hero-wide" : "hero") + (mp4 ? ".mp4" : ".webm");
  }
  function load() {
    live = false;
    media.classList.remove("live");
    classes.forEach(function (c) { media.classList.remove(c); });
    video.src = pickSrc();
    var pr = video.play();
    if (pr && pr.then) {
      pr.then(function () {
        live = true;
        media.classList.add("live");
        tick(video.currentTime);
        schedule();
      }).catch(function () { /* autoplay blocked: keep the poster */ });
    }
  }
  function onWidthChange() { if (started) load(); }
  if (wide.addEventListener) wide.addEventListener("change", onWidthChange); else if (wide.addListener) wide.addListener(onWidthChange);

  // Only run while visible, to save battery
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!started) return;
        if (e.isIntersecting) { if (video.paused && video.src) { video.play().then(function () { if (live) schedule(); }).catch(function () {}); } }
        else if (!video.paused) video.pause();
      });
    }, { threshold: 0.1 }).observe(media);
  }
  document.addEventListener("visibilitychange", function () {
    if (!started) return;
    if (document.hidden) video.pause(); else if (live) video.play().then(schedule).catch(function () {});
  });
  started = true;
  load();
})();

// Live numbers under the hero. They come from one database function (site_stats) that returns only overall totals.
// If anything is missing or fails, the strip simply stays hidden; nothing is ever filled in by guesswork.
(function () {
  var box = document.getElementById("stats");
  var cfg = window.FACERIZER;
  if (!box || !cfg || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || /YOUR_/.test(cfg.SUPABASE_URL)) return;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var shown = { analyses: 0, users: 0 }, shownOnce = false, timer = null, inView = true;
  var fmt = function (n) { try { return Math.round(n).toLocaleString("en-IN"); } catch (e) { return String(Math.round(n)); } };
  var el = function (k) { return box.querySelector('strong[data-k="' + k + '"]'); };

  function tween(k, to) {
    var node = el(k), from = shown[k] || 0;
    if (reduce || !shownOnce && from === 0 && to === 0) { node.textContent = fmt(to); shown[k] = to; return; }
    var t0 = performance.now(), dur = shownOnce ? 700 : 1400;
    (function step(now) {
      var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      node.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step); else shown[k] = to;
    })(t0);
  }
  function apply(d) {
    var a = Number(d && d.analyses), u = Number(d && d.users);
    if (!isFinite(a) || !isFinite(u) || a <= 0 || u <= 0) return false;
    var shape = d.top_shape && /^(Oval|Round|Square|Oblong|Heart|Diamond|Triangle)$/.test(d.top_shape) ? d.top_shape : "";
    var wrap = box.querySelector('[data-k-wrap="top_shape"]');
    if (shape) { el("top_shape").textContent = shape; wrap.hidden = false; } else { wrap.hidden = true; }
    box.hidden = false;
    tween("analyses", a); tween("users", u);
    shownOnce = true;
    return true;
  }
  function load() {
    try {
      var c = JSON.parse(sessionStorage.getItem("fz_stats") || "null");
      if (c && Date.now() - c.t < 60000 && !shownOnce) { apply(c.d); schedule(); return; }
    } catch (e) {}
    fetch(cfg.SUPABASE_URL + "/rest/v1/rpc/site_stats", {
      method: "POST",
      headers: { "apikey": cfg.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
      body: "{}"
    }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) {
        if (apply(d)) { try { sessionStorage.setItem("fz_stats", JSON.stringify({ t: Date.now(), d: d })); } catch (e) {} }
      })
      .catch(function () { /* stay hidden or keep the last numbers */ })
      .then(schedule);
  }
  function schedule() {
    clearTimeout(timer);
    if (!document.hidden && inView) timer = setTimeout(load, 60000);
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { inView = e.isIntersecting; if (inView && shownOnce) schedule(); });
    }, { threshold: 0 }).observe(box);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && shownOnce) load(); });
  load();
})();
