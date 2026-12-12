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
