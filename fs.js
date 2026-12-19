// Face shape photos: draw the line when a card scrolls into view (face-shapes page), and a pause button for the moving row (landing page).
(function () {
  var cards = document.querySelectorAll(".fs-card");
  if (cards.length) {
    if (!("IntersectionObserver" in window)) { cards.forEach(function (c) { c.classList.add("is-in"); }); }
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
      }, { threshold: 0.35 });
      cards.forEach(function (c) { io.observe(c); });
    }
  }
  var sec = document.querySelector(".fsm"), btn = sec && sec.querySelector(".fsm-pause");
  if (btn) {
    btn.addEventListener("click", function () {
      var p = sec.classList.toggle("is-paused");
      btn.setAttribute("aria-pressed", p ? "true" : "false");
      btn.textContent = p ? "Play" : "Pause";
    });
  }
})();
