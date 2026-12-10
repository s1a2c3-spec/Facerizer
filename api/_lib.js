// Shared helpers for the payment functions. Files starting with "_" are not public URLs.
const crypto = require("crypto");

// Prices in the smallest unit: paise for INR (x 100) and cents for USD (x 100).
// The server decides the price, never the browser. India pays INR; everyone else pays USD.
// Two products:
//   report = one full report credit (Rs 49 / $2), one time. It opens one report, or pays for one new full analysis.
//   coach  = a 30-day pass (Rs 99 / $5). No auto-renew: the person buys it again when they want more.
const PRICES = {
  INR: {
    report: { once: 4900 },
    coach: { month: 9900 },
  },
  USD: {
    report: { once: 200 },
    coach: { month: 500 },
  },
};
// "week" and "year" stay only so an old unpaid order (Starter / yearly) can still finish. New orders cannot use them (they are not in PRICES).
const PERIOD_DAYS = { once: 0, week: 7, month: 30, year: 365 };

const lib = { PRICES, PERIOD_DAYS };

lib.env = () => ({
  SB: (process.env.SUPABASE_URL || "").replace(/\/$/, ""),
  KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  RZP_ID: process.env.RAZORPAY_KEY_ID,
  RZP_SECRET: process.env.RAZORPAY_KEY_SECRET,
  WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
  // Switch for payments from outside India. Keep it off until Razorpay has approved international payments.
  INTL_ON: ["on", "true", "1", "yes"].includes(String(process.env.INTL_PAYMENTS || "").toLowerCase()),
  // Testing only: set to INR or USD in Vercel to make everybody see that currency. Remove it after testing.
  FORCE_CURRENCY: String(process.env.FORCE_CURRENCY || "").toUpperCase(),
});

// Which currency this visitor pays in. Vercel tells us the country from the connection, so the browser cannot choose.
// Unknown country is treated as India (INR), which is how payments worked before.
lib.currencyFor = (req) => {
  const { FORCE_CURRENCY } = lib.env();
  const country = String((req.headers && req.headers["x-vercel-ip-country"]) || "").toUpperCase();
  if (FORCE_CURRENCY === "INR" || FORCE_CURRENCY === "USD") return { country, currency: FORCE_CURRENCY };
  return { country, currency: !country || country === "IN" ? "INR" : "USD" };
};

// Prices for a currency in normal units (for showing on the page): 49, 99, 2, 5 ...
lib.displayPrices = (currency) => {
  const t = PRICES[currency] || PRICES.INR, out = {};
  Object.keys(t).forEach((plan) => {
    out[plan] = {};
    Object.keys(t[plan]).forEach((period) => { out[plan][period] = t[plan][period] / 100; });
  });
  return out;
};

lib.rest = (path, init = {}) => {
  const { SB, KEY } = lib.env();
  return fetch(SB + "/rest/v1/" + path, {
    ...init,
    headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json", ...(init.headers || {}) },
  });
};

lib.getUser = async (req) => {
  const { SB, KEY } = lib.env();
  const token = (req.headers.authorization || "").replace(/^Bearer /, "");
  if (!token) return null;
  const r = await fetch(SB + "/auth/v1/user", { headers: { apikey: KEY, Authorization: "Bearer " + token } });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.id ? u : null;
};

lib.rzp = async (method, path, body) => {
  const { RZP_ID, RZP_SECRET } = lib.env();
  const r = await fetch("https://api.razorpay.com/v1" + path, {
    method,
    headers: { Authorization: "Basic " + Buffer.from(RZP_ID + ":" + RZP_SECRET).toString("base64"), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json = {};
  try { json = JSON.parse(text); } catch (e) {}
  return { ok: r.ok, status: r.status, json, text };
};

lib.safeEqual = (a, b) => {
  const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

lib.checkoutSignature = (orderId, paymentId, signature) => {
  const { RZP_SECRET } = lib.env();
  const expected = crypto.createHmac("sha256", RZP_SECRET).update(orderId + "|" + paymentId).digest("hex");
  return lib.safeEqual(expected, signature);
};

// Calls a server-only database function (see sql/22).
lib.rpc = async (name, args) => {
  const r = await lib.rest("rpc/" + name, { method: "POST", body: JSON.stringify(args) });
  if (!r.ok) throw new Error(name + "_failed_" + r.status);
  return r.json();
};

// When the payment is confirmed: mark it paid ONCE, then give what was bought.
// Safe to call twice (browser and webhook): the second call finds nothing to claim.
lib.activate = async (orderId, paymentId) => {
  const claim = await lib.rest("payments?razorpay_order_id=eq." + encodeURIComponent(orderId) + "&status=eq.created", {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ status: "paid", razorpay_payment_id: paymentId, paid_at: new Date().toISOString() }),
  });
  if (!claim.ok) throw new Error("claim_failed");
  const rows = await claim.json();
  if (!rows.length) return { already: true };
  const p = rows[0];

  try {
    // Report: open the chosen report. If it cannot be opened (already open, or not found), keep the payment as a credit instead of losing it.
    if (p.plan === "report") {
      let unlocked = false;
      if (p.analysis_id) unlocked = (await lib.rpc("unlock_analysis", { p_uid: p.user_id, p_analysis: p.analysis_id, p_mode: "report" })) === true;
      if (!unlocked) await lib.rpc("grant_report_credit", { p_uid: p.user_id });
      return { plan: "report", unlocked, credit: !unlocked, analysis_id: p.analysis_id || null };
    }

    const pr = await lib.rest("profiles?id=eq." + p.user_id + "&select=plan,plan_expires_at");
    const prof = ((await pr.json()) || [])[0];
    if (!prof) throw new Error("no_profile");

    const now = Date.now();
    const currentEnd = prof.plan_expires_at ? new Date(prof.plan_expires_at).getTime() : 0;
    const active = prof.plan !== "free" && currentEnd > now;
    // Same plan bought again while active: add on top. A different plan starts now.
    const start = active && prof.plan === p.plan ? currentEnd : now;
    const until = new Date(start + PERIOD_DAYS[p.period] * 86400000).toISOString();

    const up = await lib.rest("profiles?id=eq." + p.user_id, { method: "PATCH", body: JSON.stringify({ plan: p.plan, plan_expires_at: until }) });
    if (!up.ok) throw new Error("profile_update_failed");
    await lib.rest("payments?id=eq." + p.id, { method: "PATCH", body: JSON.stringify({ activated_until: until }) });
    // Coach also opens the reports the person already has (best effort: the pass is already on if this fails).
    if (p.plan === "coach") { try { await lib.rpc("unlock_all_locked", { p_uid: p.user_id }); } catch (e) {} }
    return { plan: p.plan, until };
  } catch (e) {
    // put the payment back so it can be retried
    await lib.rest("payments?id=eq." + p.id, { method: "PATCH", body: JSON.stringify({ status: "created", razorpay_payment_id: null, paid_at: null }) }).catch(() => {});
    throw e;
  }
};

module.exports = lib;
