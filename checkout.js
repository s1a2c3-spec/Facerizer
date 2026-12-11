(function () {
  var cfg = window.FACERIZER || {};
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function fmt(d) { return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
  function msg(t, type) { var m = $("msg"); m.textContent = t || ""; m.className = "msg " + (type || ""); }
  function state(t, err) { var s = $("state"); s.hidden = false; s.textContent = t; s.style.color = err ? "#b3261e" : ""; }
  // Money for display only. The real price is decided by the server (INR in India, USD elsewhere).
  var CUR = "INR", CAN_PAY = true;
  function money(n) {
    if (CUR === "USD") { n = Math.round(n * 100) / 100; return "$" + n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
    return "\u20B9" + n.toLocaleString("en-IN");
  }

  var PRICE = { report: { once: 49 }, coach: { month: 99 } };
  var NAME = { report: "Full report", coach: "Coach" };
  var PER = { report: "once", coach: "month" };
  var DAYS = { month: 30 };
  var FEATS = {
    report: [
      "All 5 hairstyles, each with the words for your barber",
      "Beard and grooming styles, and glasses that suit your face",
      "Feature-by-feature report and a simple skincare routine",
      "A 7-day starter plan",
      "PDF report and barber card"
    ],
    coach: [
      "30 days of Coach, with the full report on every analysis",
      "Up to 4 analyses in 30 days",
      "30-day plan with a daily checklist and streak",
      "Progress tracking and before and after photo comparison",
      "Report history, PDF report and barber card",
      "Opens the reports you already have"
    ]
  };

  var qs = new URLSearchParams(window.location.search);
  var plan = qs.get("plan"), analysisId = qs.get("analysis") || "";
  if (!/^[0-9a-f-]{36}$/i.test(analysisId)) analysisId = "";
  var period = PER[plan] || "once", token = null, profile = null, busy = false;

  var ready = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_URL.indexOf("YOUR_") === -1 && window.supabase;
  if (!ready) return state("Setup is not finished: add your Supabase details in config.js.", true);
  var sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  if (plan !== "report" && plan !== "coach") {
    $("state").hidden = true; $("chooser").hidden = false; return;
  }

  function days() { return DAYS[period] || 30; }
  function isActive() { return profile && profile.plan && profile.plan !== "free" && profile.plan_expires_at && new Date(profile.plan_expires_at).getTime() > Date.now(); }

  function paint() {
    var p = PRICE[plan][period];
    $("co-title").textContent = plan === "report" ? (analysisId ? "Open your full report" : "Full report") : "Coach pass";
    $("co-price").textContent = money(p);
    $("co-price").appendChild(el("span", "", plan === "report" ? " one time" : " for 30 days"));
    var ul = $("co-list"); ul.textContent = "";
    if (plan === "report" && !analysisId) ul.appendChild(el("li", "", "One new analysis with the full report (a report credit)"));
    FEATS[plan].forEach(function (f) { ul.appendChild(el("li", "", f)); });
    $("pay").textContent = "Pay " + money(p) + " securely";
    var fine = $("co-fine"); fine.textContent = "";
    fine.appendChild(document.createTextNode((plan === "report"
      ? (analysisId ? "One payment opens this report. " : "One payment gives you one report credit for a new full analysis. ")
      : "This is a prepaid pass: you pay once and get Coach for 30 days from the day you pay. ") + "It does not renew by itself. " + (CUR === "USD" ? "The price is in US dollars, and your bank may add its own conversion charges. " : "") + "By paying you agree to our "));
    var a1 = el("a", "", "Terms"); a1.href = "/terms"; a1.target = "_blank"; a1.rel = "noopener";
    var a2 = el("a", "", "Refund Policy"); a2.href = "/refund"; a2.target = "_blank"; a2.rel = "noopener";
    fine.appendChild(a1); fine.appendChild(document.createTextNode(" and ")); fine.appendChild(a2); fine.appendChild(document.createTextNode("."));
    var other = $("co-other"); other.textContent = "";
    var o = plan === "coach" ? "report" : "coach";
    var link = el("a", "", "See " + (o === "coach" ? "Coach" : "the full report") + " instead"); link.href = "/checkout?plan=" + o + (o === "report" && analysisId ? "&analysis=" + analysisId : ""); other.appendChild(link);
  }

  function info() {
    var box = $("co-info");
    if (!isActive()) { box.hidden = true; return; }
    var until = fmt(profile.plan_expires_at);
    if (plan === "report") { box.textContent = "Your plan is active until " + until + " and already includes full reports."; $("pay").disabled = true; }
    else if (profile.plan === "coach") box.textContent = "You have Coach until " + until + ". Paying now adds " + days() + " days on top.";
    else box.textContent = "You have a plan until " + until + ". Coach starts as soon as you pay, and the remaining days of the old plan are not carried over.";
    box.hidden = false;
  }

  function loadRazorpay() {
    return new Promise(function (resolve, reject) {
      if (window.Razorpay) return resolve();
      var s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = resolve;
      s.onerror = function () { reject(new Error("Could not load the payment window. Check your internet and try again.")); };
      document.head.appendChild(s);
    });
  }

  function verify(resp) {
    msg("Confirming your payment...");
    fetch("/api/verify-payment", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ razorpay_order_id: resp.razorpay_order_id, razorpay_payment_id: resp.razorpay_payment_id, razorpay_signature: resp.razorpay_signature }) })
      .then(function (r) { return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (e) {} return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        busy = false; $("pay").disabled = false;
        if (!x.ok) { msg((x.j.error || "Could not confirm the payment.") + (x.j.detail ? " [" + x.j.detail + "]" : "") + " If money was taken, it will show in your account within a few minutes.", "error"); return; }
        $("box").hidden = true; $("done").hidden = false;
        var links = $("done-links"); links.textContent = "";
        function add(cls, href, text) { var a = el("a", "btn " + cls, text); a.href = href; links.appendChild(a); }
        var p = x.j.plan || plan;
        if (p === "report" && x.j.unlocked && x.j.analysis_id) {
          $("done-text").textContent = "Your full report is open. Thank you!";
          add("btn-primary", "/report?id=" + encodeURIComponent(x.j.analysis_id), "Open my report"); add("btn-outline", "/account", "Go to my dashboard");
        } else if (p === "report") {
          $("done-text").textContent = "You have 1 report credit. Use it to run a new analysis with the full report. Thank you!";
          add("btn-primary", "/analyze/", "Analyze my face"); add("btn-outline", "/account", "Go to my dashboard");
        } else {
          $("done-text").textContent = "Your " + (NAME[p] || "plan") + " is active" + (x.j.until ? " until " + fmt(x.j.until) : "") + ". Thank you!";
          add("btn-primary", "/account", "Go to my dashboard"); add("btn-outline", "/analyze/", "Analyze my face");
        }
      })
      .catch(function () { busy = false; $("pay").disabled = false; msg("We could not reach the server to confirm. If money was taken, it will show in your account within a few minutes. Refresh this page to check.", "error"); });
  }

  $("pay").addEventListener("click", function () {
    if (busy) return;
    busy = true; $("pay").disabled = true; msg("Starting the payment...");
    fetch("/api/create-order", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(Object.assign({ plan: plan, period: period }, analysisId ? { analysis_id: analysisId } : {})) })
      .then(function (r) { return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (e) {} return { ok: r.ok, status: r.status, j: j }; }); })
      .then(function (x) {
        if (!x.ok) {
          var m = x.j.error || "Could not start the payment.";
          if (x.status === 404 && !x.j.error) m = "The payment function was not found (404). Check that api/create-order.js is in GitHub and Vercel has redeployed.";
          throw new Error(m + (x.j.detail ? " [" + x.j.detail + "]" : ""));
        }
        return loadRazorpay().then(function () { return x.j; });
      })
      .then(function (d) {
        var rzp = new window.Razorpay({
          key: d.key_id, amount: d.amount, currency: d.currency, order_id: d.order_id,
          name: "Facerizer", description: plan === "report" ? "Full report" : "Coach, 30 days",
          prefill: { email: d.email || "" }, theme: { color: "#1F7A6F" },
          handler: verify,
          modal: { ondismiss: function () { if (busy) { busy = false; $("pay").disabled = false; msg("The payment window was closed. You have not been charged unless the payment went through."); } } }
        });
        rzp.on("payment.failed", function (r) { busy = false; $("pay").disabled = false; msg("Payment failed: " + ((r && r.error && r.error.description) || "please try again") + ".", "error"); });
        msg(""); rzp.open();
      })
      .catch(function (e) { busy = false; $("pay").disabled = false; msg(e.message, "error"); });
  });

  sb.auth.getSession().then(function (s) {
    var session = s.data.session;
    if (!session) {
      try { localStorage.setItem("fz_next", window.location.pathname + window.location.search); } catch (e) {}
      window.location.href = "/login"; return;
    }
    token = session.access_token;
    Promise.all([
      sb.from("profiles").select("plan, plan_expires_at, age_confirmed_at, consent_at").eq("id", session.user.id).maybeSingle(),
      fetch("/api/create-order").then(function (r) { return r.json(); }).catch(function () { return {}; })
    ]).then(function (out) {
      if (out[0].error) { console.error(out[0].error); return state("Could not load your account (" + out[0].error.message + "). Run pay-setup.sql in Supabase.", true); }
      profile = out[0].data || {};
      if (!profile.age_confirmed_at || !profile.consent_at) { window.location.href = "/account"; return; }
      var st = out[1] || {};
      if (st.mode === "test") {
        var t = $("co-test"); t.hidden = false;
        t.textContent = "Test mode: no real money is used. Use Razorpay's test card from its docs (any future expiry, any CVV), or the test UPI ID success@razorpay.";
      }
      if (st.status === "ready" && !st.razorpay) { state("Payments are not switched on yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel and Redeploy.", true); return; }
      // Prices and currency come from the server (it knows the visitor's country).
      if (st.currency === "USD" && st.prices && st.prices.report && st.prices.coach) { CUR = "USD"; PRICE = st.prices; }
      CAN_PAY = st.can_pay !== false;
      paint(); info();
      $("state").hidden = true; $("box").hidden = false;
      if (!CAN_PAY) { $("pay").disabled = true; msg("Payments from outside India are not open yet. Please check back soon.", "error"); }
    });
  });
})();
