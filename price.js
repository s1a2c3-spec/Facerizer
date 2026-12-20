/* Facerizer price display.
   India (and any visitor whose country is unknown) sees rupees, which are already written in the page.
   Everyone else sees US dollars. The server decides the currency and the prices (GET /api/create-order), never the browser;
   this file only changes the text of elements marked data-fz-price. The real charge is always set by the server at checkout.
   If anything fails, the rupee text stays. */
(function () {
  "use strict";
  var els = document.querySelectorAll("[data-fz-price]");
  if (!els.length) return;
  var KEY = "fz_cur", fmt = function (n) { return "$" + (Math.round(n * 100) / 100).toString(); };
  function apply(d) {
    if (!d || d.currency !== "USD" || !d.prices || !d.prices.report || !d.prices.coach) return;
    var r = Number(d.prices.report.once), c = Number(d.prices.coach.month);
    if (!(r > 0) || !(c > 0)) return;
    var map = { free: "$0", report: fmt(r), coach: fmt(c), tax: "Prices are in US dollars." };
    for (var i = 0; i < els.length; i++) {
      var k = els[i].getAttribute("data-fz-price");
      if (map[k]) els[i].textContent = map[k];
    }
  }
  try {
    var c = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (c && Date.now() - c.t < 600000) { apply(c.d); return; }
  } catch (e) {}
  fetch("/api/create-order", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      var slim = { currency: d.currency, prices: d.prices };
      apply(slim);
      try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), d: slim })); } catch (e) {}
    })
    .catch(function () { /* keep the rupee text */ });
})();
