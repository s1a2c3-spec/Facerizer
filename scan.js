/* Facerizer scan overlay: the same look as the home page hero, drawn on the user's own photo while it is checked and analyzed.
   Everything happens on this device. The face points are only used to draw; they are not stored or sent.
   Use: var s = FZScan.attach(boxElement); s.check(); s.analyze(); s.setLandmarks(points); s.done(); s.stop(); */
(function () {
  var D = {"dots":[0,1,2,4,5,6,7,8,9,10,17,19,21,33,36,37,39,40,46,48,50,52,53,54,55,58,61,63,64,65,66,67,70,84,91,93,94,97,98,100,101,103,105,107,108,109,116,123,127,129,132,133,136,142,144,145,146,148,149,150,151,152,153,154,155,157,158,159,160,161,162,163,168,172,173,175,176,181,185,195,197,199,200,205,214,234,246,249,251,263,266,267,269,270,276,278,280,282,283,284,285,288,291,293,294,295,296,297,300,314,321,323,326,327,329,330,332,334,336,337,338,345,352,356,358,361,362,365,371,373,374,375,377,378,379,380,381,382,384,385,386,387,388,389,390,397,398,400,405,409,425,434,454,466],"edges":[0,2,0,17,0,37,0,84,0,267,0,314,1,4,1,19,1,97,1,326,2,37,2,94,2,97,2,267,2,326,4,5,4,48,4,97,4,278,4,326,5,48,5,100,5,142,5,195,5,278,5,329,5,371,6,133,6,168,6,197,6,362,7,33,7,101,7,116,7,161,7,163,7,246,8,9,8,55,8,168,8,285,9,55,9,107,9,151,9,285,9,336,10,108,10,109,10,151,10,337,10,338,17,84,17,200,17,314,19,94,19,97,19,326,21,54,21,63,21,70,21,162,33,46,33,116,33,127,33,246,36,64,36,101,36,129,36,142,36,205,37,39,37,84,37,97,37,181,39,40,39,91,39,97,39,98,39,181,40,91,40,98,40,146,40,185,46,53,46,63,46,70,46,127,46,162,46,246,48,64,48,97,48,98,48,129,48,142,50,93,50,101,50,116,50,123,50,132,50,205,52,53,52,65,52,66,52,105,52,159,52,160,53,63,53,105,53,160,53,161,53,246,54,63,54,103,54,105,55,65,55,107,55,133,55,157,55,168,55,173,58,132,58,172,58,214,61,146,61,185,61,205,61,214,63,70,63,105,64,98,64,129,64,205,65,66,65,107,65,157,65,158,65,159,66,67,66,105,66,107,66,108,67,103,67,105,67,108,67,109,70,162,84,181,84,200,91,136,91,146,91,150,91,181,93,123,93,132,93,234,94,97,94,326,97,98,98,185,98,205,100,101,100,133,100,142,100,145,100,153,100,154,100,155,100,195,101,116,101,142,101,144,101,145,101,163,101,205,103,105,107,108,107,151,108,109,108,151,116,123,116,127,116,234,123,234,127,162,127,234,129,142,132,205,132,214,133,155,133,168,133,173,133,195,133,197,136,146,136,150,136,172,136,214,144,145,144,159,144,160,144,163,145,153,145,158,145,159,146,185,146,214,148,152,148,175,148,176,148,199,149,150,149,176,149,181,150,181,151,336,151,337,152,175,152,377,153,154,153,157,153,158,154,155,154,157,154,173,155,173,157,158,157,173,158,159,159,160,160,161,160,163,161,163,161,246,168,285,168,362,172,214,175,199,175,377,176,181,176,199,176,200,181,200,185,205,195,197,195,329,195,362,197,362,199,200,199,377,199,400,200,314,200,400,200,405,205,214,249,263,249,330,249,345,249,388,249,390,249,466,251,284,251,293,251,300,251,389,263,276,263,345,263,356,263,466,266,294,266,330,266,358,266,371,266,425,267,269,267,314,267,326,267,405,269,270,269,321,269,326,269,327,269,405,270,321,270,327,270,375,270,409,276,283,276,293,276,300,276,356,276,388,276,389,276,466,278,294,278,326,278,327,278,358,278,371,280,323,280,330,280,345,280,352,280,361,280,425,282,283,282,295,282,296,282,334,282,386,282,387,283,293,283,334,283,387,283,388,284,293,284,332,284,334,285,295,285,336,285,362,285,384,285,398,288,361,288,397,288,434,291,327,291,375,291,409,291,425,291,434,293,300,293,334,294,327,294,358,294,425,295,296,295,336,295,384,295,385,295,386,296,297,296,334,296,336,296,337,297,332,297,334,297,337,297,338,300,389,314,405,321,365,321,375,321,379,321,405,323,352,323,361,323,454,326,327,327,409,327,425,329,330,329,362,329,371,329,374,329,380,329,381,329,382,330,345,330,371,330,373,330,374,330,390,330,425,332,334,336,337,337,338,345,352,345,356,345,454,352,454,356,389,356,454,358,371,361,425,361,434,362,382,362,398,365,375,365,379,365,397,365,434,373,374,373,386,373,387,373,390,374,380,374,385,374,386,375,409,375,434,377,400,378,379,378,400,378,405,379,405,380,381,380,384,380,385,381,382,381,384,381,398,382,398,384,385,384,398,385,386,386,387,387,388,387,390,388,390,388,466,397,434,400,405,425,434],"oval":[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109],"brows":[[70,63,105,66,107],[46,53,52,65,55],[300,293,334,296,336],[276,283,282,295,285]],"eyes":[[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7],[362,398,384,385,386,387,388,466,263,249,390,373,374,380,381,382]],"lips":[61,146,91,181,84,17,314,405,321,375,291,185,40,39,37,0,267,269,270,409],"nose":[168,6,197,195,5,4,1,2]};
  var MEAS = [["FOREHEAD", 54, 284], ["CHEEKS", 234, 454], ["JAW", 58, 288]];
  var MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function attach(box) {
    var cv = document.createElement("canvas");
    cv.className = "scan-cv";
    cv.setAttribute("aria-hidden", "true");
    box.appendChild(cv);
    var ctx = cv.getContext("2d");
    var W = 0, H = 0, dpr = 1;
    var lm = null, P = null;               // landmarks and the paths built from them
    var mode = "off", vis = 0, t0 = 0, raf = 0, meshP = 0, gridP = 0, fullAt = 0, doneAt = 0, lastPos = 0;

    function size() {
      var r = box.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      build();
      if (reduce || !raf) draw(performance.now());
    }
    function build() {
      if (!lm || !W) { P = null; return; }
      var x = function (i) { return lm[i].x * W; }, y = function (i) { return lm[i].y * H; };
      var mesh = new Path2D(), cont = new Path2D(), dots = new Path2D(), i, k;
      for (i = 0; i < D.edges.length; i += 2) { mesh.moveTo(x(D.edges[i]), y(D.edges[i])); mesh.lineTo(x(D.edges[i + 1]), y(D.edges[i + 1])); }
      function line(ids, close) { ids.forEach(function (id, n) { if (n) cont.lineTo(x(id), y(id)); else cont.moveTo(x(id), y(id)); }); if (close) cont.closePath(); }
      line(D.oval, true); D.brows.forEach(function (b) { line(b, false); }); D.eyes.forEach(function (e) { line(e, true); }); line(D.lips, true); line(D.nose, false);
      for (k = 0; k < D.dots.length; k++) { var id = D.dots[k]; dots.moveTo(x(id) + 1.8, y(id)); dots.arc(x(id), y(id), 1.8, 0, 6.2832); }
      var meas = MEAS.map(function (m) { var xa = x(m[1]), xb = x(m[2]); return { label: m[0], x1: Math.min(xa, xb), x2: Math.max(xa, xb), y: (y(m[1]) + y(m[2])) / 2 }; });
      P = { mesh: mesh, cont: cont, dots: dots, meas: meas };
    }

    function draw(now) {
      var t = (now - t0) / 1000;
      var target = mode === "off" ? 0 : 1;
      vis += (target - vis) * (reduce ? 1 : 0.14);
      if (mode === "off" && vis < 0.02) { vis = 0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); return false; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = vis;

      // Beam position: down and up, smooth. Faster while only checking.
      var period = mode === "check" ? 2.4 : 4.4;
      var ph = 6.2832 * t / period;
      var pos = reduce ? 1 : 0.5 - 0.5 * Math.cos(ph);
      var down = reduce ? false : Math.sin(ph) > 0;
      if (reduce) { gridP = 1; if (lm) meshP = 1; }
      else if (down) { gridP = Math.max(gridP, pos); if (lm) meshP = Math.max(meshP, pos); }
      if (meshP >= 0.995 && !fullAt) fullAt = now;
      lastPos = pos;
      var done = mode === "done";

      // Soft dark tint so the light parts stand out
      ctx.fillStyle = "rgba(4,15,14," + (mode === "check" ? 0.12 : 0.3) + ")";
      ctx.fillRect(0, 0, W, H);

      // Grid, revealed behind the beam
      if (mode !== "check" || gridP > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, gridP * H); ctx.clip();
        ctx.strokeStyle = "rgba(143,243,224,0.13)"; ctx.lineWidth = 1; ctx.beginPath();
        var step = Math.max(22, Math.round(W / 14));
        for (var gx = step; gx < W; gx += step) { ctx.moveTo(gx + 0.5, 0); ctx.lineTo(gx + 0.5, H); }
        for (var gy = step; gy < H; gy += step) { ctx.moveTo(0, gy + 0.5); ctx.lineTo(W, gy + 0.5); }
        ctx.stroke(); ctx.restore();
      }

      // Face mesh, revealed behind the beam
      if (P && meshP > 0 && mode !== "check") {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, meshP * H); ctx.clip();
        var pulse = reduce || done ? 1 : 0.85 + 0.15 * Math.sin(t * 2.2);
        ctx.lineJoin = "round"; ctx.lineCap = "round";
        ctx.strokeStyle = "rgba(143,243,224," + (0.42 * pulse).toFixed(3) + ")"; ctx.lineWidth = 0.8; ctx.stroke(P.mesh);
        ctx.shadowColor = "rgba(95,211,192,0.85)"; ctx.shadowBlur = 5;
        ctx.strokeStyle = "#a8f7ea"; ctx.lineWidth = 1.4; ctx.stroke(P.cont);
        ctx.fillStyle = "#d9fff8"; ctx.fill(P.dots);
        ctx.restore();
      }

      // Measurement lines and labels, after the mesh is complete
      if (P && fullAt && mode !== "check") {
        var mt = reduce ? 9 : (now - fullAt) / 1000;
        ctx.font = "600 14px " + MONO; ctx.textBaseline = "middle";
        P.meas.forEach(function (m, n) {
          var u = Math.max(0, Math.min(1, (mt - 0.15 * n) / 0.9));
          if (u <= 0) return;
          var xe = m.x1 + (m.x2 - m.x1) * u;
          ctx.save(); ctx.shadowColor = "rgba(95,211,192,0.8)"; ctx.shadowBlur = 4;
          ctx.strokeStyle = "#8ff3e0"; ctx.lineWidth = 1.2; ctx.beginPath();
          ctx.moveTo(m.x1, m.y); ctx.lineTo(xe, m.y); ctx.moveTo(m.x1, m.y - 9); ctx.lineTo(m.x1, m.y + 9);
          if (u >= 1) { ctx.moveTo(m.x2, m.y - 9); ctx.lineTo(m.x2, m.y + 9); }
          ctx.stroke(); ctx.restore();
          var la = Math.max(0, Math.min(1, (mt - 0.7 - 0.2 * n) / 0.4));
          if (la > 0) {
            var tw = ctx.measureText(m.label).width, bw = tw + 14, bh = 22;
            var bx = m.x2 + 8; if (bx + bw > W - 6) bx = Math.max(6, m.x1 - 8 - bw);
            ctx.save(); ctx.globalAlpha = vis * la;
            ctx.fillStyle = "rgba(5,20,24,0.78)"; ctx.strokeStyle = "rgba(143,243,224,0.4)"; ctx.lineWidth = 1;
            ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, m.y - bh / 2, bw, bh, 5); else ctx.rect(bx, m.y - bh / 2, bw, bh);
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = "#a8f7ea"; ctx.fillText(m.label, bx + 7, m.y + 0.5); ctx.restore();
          }
        });
      }

      // Corner brackets
      var q = 12, L = 22;
      ctx.save(); ctx.strokeStyle = "#8ff3e0"; ctx.lineWidth = 2; ctx.shadowColor = "rgba(95,211,192,0.7)"; ctx.shadowBlur = 4; ctx.beginPath();
      ctx.moveTo(q, q + L); ctx.lineTo(q, q); ctx.lineTo(q + L, q);
      ctx.moveTo(W - q - L, q); ctx.lineTo(W - q, q); ctx.lineTo(W - q, q + L);
      ctx.moveTo(q, H - q - L); ctx.lineTo(q, H - q); ctx.lineTo(q + L, H - q);
      ctx.moveTo(W - q - L, H - q); ctx.lineTo(W - q, H - q); ctx.lineTo(W - q, H - q - L);
      ctx.stroke(); ctx.restore();

      // Finished tag
      if (done) {
        var ha = reduce ? 1 : Math.min(1, (now - doneAt) / 350);
        ctx.save(); ctx.globalAlpha = vis * ha; ctx.font = "600 14px " + MONO; ctx.textBaseline = "top";
        ctx.fillStyle = "#a8f7ea"; ctx.shadowColor = "rgba(5,16,20,0.9)"; ctx.shadowBlur = 8;
        ctx.fillText("\u2713  ANALYSIS COMPLETE", q + L + 8, q + 1); ctx.restore();
      }

      // The beam
      if (!reduce && !done) {
        var by = pos * H;
        ctx.save(); ctx.globalAlpha = vis;
        var tr = ctx.createLinearGradient(0, by, 0, by + (down ? -70 : 70));
        tr.addColorStop(0, "rgba(95,211,192,0.3)"); tr.addColorStop(1, "rgba(95,211,192,0)");
        ctx.fillStyle = tr; ctx.fillRect(0, down ? by - 70 : by, W, 70);
        var g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, "rgba(200,255,245,0)"); g.addColorStop(0.18, "#c8fff5"); g.addColorStop(0.82, "#c8fff5"); g.addColorStop(1, "rgba(200,255,245,0)");
        ctx.shadowColor = "rgba(143,243,224,0.9)"; ctx.shadowBlur = 14; ctx.fillStyle = g; ctx.fillRect(0, by - 1, W, 2);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      return true;
    }

    function loop(now) {
      raf = 0;
      if (reduce) { draw(now); return; }
      if (draw(now) !== false) raf = requestAnimationFrame(loop);
    }
    function go() {
      if (reduce) { draw(performance.now()); return; }
      if (!raf) raf = requestAnimationFrame(loop);
    }
    function reset(m) { mode = m; t0 = performance.now(); meshP = 0; gridP = 0; fullAt = 0; if (!reduce) vis = Math.max(vis, 0); size(); go(); }

    if (window.ResizeObserver) new ResizeObserver(function () { size(); }).observe(box); else window.addEventListener("resize", size);
    size();

    return {
      check: function () { reset("check"); },
      analyze: function () { reset("analyze"); },
      setLandmarks: function (l) { lm = l && l.length >= 400 ? l : null; build(); },
      done: function () { mode = "done"; doneAt = performance.now(); if (lm) { meshP = 1; if (!fullAt) fullAt = doneAt - 1500; } gridP = 1; go(); },
      stop: function () { mode = "off"; go(); }
    };
  }
  window.FZScan = { attach: attach };
})();
