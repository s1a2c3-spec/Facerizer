// Creates a Razorpay order for a full report (Rs 49 / $2, one time) or a Coach pass (Rs 99 / $5, 30 days).
// Vercel Environment Variables needed: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET
// Optional: INTL_PAYMENTS=on opens payments from outside India (USD). Leave it unset until Razorpay approves international payments.
const lib = require("./_lib");

module.exports = async function handler(req, res) {
  const e = lib.env();
  if (req.method === "GET") {
    const c = lib.currencyFor(req);
    res.setHeader("Cache-Control", "no-store");
    // A logged-in person also gets their number of report credits (the table is server-only).
    let credits = 0;
    if (req.headers.authorization) {
      try {
        const u = await lib.getUser(req);
        if (u) { const cr = await lib.rest("report_credits?user_id=eq." + u.id + "&select=credits"); credits = Number((((await cr.json()) || [])[0] || {}).credits) || 0; }
      } catch (x) {}
    }
    return res.status(200).json({ status: "ready", country: c.country || null, currency: c.currency, prices: lib.displayPrices(c.currency), can_pay: c.currency === "INR" || e.INTL_ON, credits, supabase: Boolean(e.SB && e.KEY), razorpay: Boolean(e.RZP_ID && e.RZP_SECRET), mode: e.RZP_ID ? (e.RZP_ID.startsWith("rzp_test_") ? "test" : "live") : "none" });
  }
  if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).json({ error: "Method not allowed" }); }
  if (!e.SB || !e.KEY || !e.RZP_ID || !e.RZP_SECRET) return res.status(500).json({ error: "Payments are not configured yet", detail: "Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel, then Redeploy" });

  try {
    const user = await lib.getUser(req);
    if (!user) return res.status(401).json({ error: "Please log in again" });

    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (x) { body = {}; } }
    body = body || {};
    const plan = body.plan, period = body.period;
    if (!lib.PRICES.INR[plan] || !lib.PRICES.INR[plan][period]) return res.status(400).json({ error: "Please choose a plan and a period" });
    // A report can be bought for one specific report the person already has (it opens that report), or with no report (it becomes a credit for a new analysis).
    const analysisId = plan === "report" && body.analysis_id ? String(body.analysis_id) : "";
    if (analysisId && !/^[0-9a-f-]{36}$/i.test(analysisId)) return res.status(400).json({ error: "Report not found" });

    // India pays INR, everyone else pays USD. Chosen here from the connection, never from the browser.
    const cur = lib.currencyFor(req);
    const currency = cur.currency;
    if (currency === "USD" && !e.INTL_ON) return res.status(403).json({ error: "Payments from outside India are not open yet. Please check back soon.", code: "intl_off" });
    const amount = lib.PRICES[currency][plan][period];

    const pr = await lib.rest("profiles?id=eq." + user.id + "&select=plan,plan_expires_at,age_confirmed_at,consent_at");
    const profile = ((await pr.json()) || [])[0];
    if (!profile) return res.status(403).json({ error: "Profile not found" });
    if (!profile.age_confirmed_at || !profile.consent_at) return res.status(403).json({ error: "Please confirm 18+ and consent in your dashboard first" });

    const active = profile.plan !== "free" && profile.plan_expires_at && new Date(profile.plan_expires_at).getTime() > Date.now();
    if (plan === "report" && active) {
      return res.status(409).json({ error: "Your plan already includes full reports." });
    }
    if (analysisId) {
      const ar = await lib.rest("analyses?id=eq." + analysisId + "&user_id=eq." + user.id + "&select=id,status,plan");
      const an = ((await ar.json()) || [])[0];
      if (!an || an.status !== "done") return res.status(404).json({ error: "Report not found" });
      if (an.plan !== "free") return res.status(409).json({ error: "This report is already open." });
    }

    // at most 10 unpaid orders per hour per person
    const since = new Date(Date.now() - 3600 * 1000).toISOString();
    const recent = await lib.rest("payments?user_id=eq." + user.id + "&status=eq.created&created_at=gte." + encodeURIComponent(since) + "&select=id");
    if (((await recent.json()) || []).length >= 10) return res.status(429).json({ error: "Too many attempts. Please wait a while and try again." });

    const receipt = ("fz_" + Date.now().toString(36) + user.id.slice(0, 8)).slice(0, 40);
    const o = await lib.rzp("POST", "/orders", { amount, currency, receipt, notes: { user_id: user.id, plan, period, country: cur.country || "", ...(analysisId ? { analysis_id: analysisId } : {}) } });
    if (!o.ok || !o.json.id) return res.status(502).json({ error: "Could not start the payment", detail: String((o.json.error && o.json.error.description) || o.text).slice(0, 200) });

    const ins = await lib.rest("payments", {
      method: "POST",
      // INR orders do not send "currency" (the column defaults to INR), so India keeps working even before sql/11 is run.
      body: JSON.stringify(Object.assign({ user_id: user.id, razorpay_order_id: o.json.id, plan, period, amount, status: "created" }, currency === "INR" ? {} : { currency }, analysisId ? { analysis_id: analysisId } : {})),
    });
    if (!ins.ok) return res.status(500).json({ error: "Could not save the order", detail: (await ins.text()).slice(0, 200) });

    return res.status(200).json({ ok: true, order_id: o.json.id, amount, currency, analysis_id: analysisId || null, key_id: e.RZP_ID, email: user.email || "", mode: e.RZP_ID.startsWith("rzp_test_") ? "test" : "live" });
  } catch (x) {
    return res.status(500).json({ error: "Something went wrong. Please try again.", detail: String((x && x.message) || x).slice(0, 200) });
  }
};
