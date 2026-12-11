// Vercel serverless function: runs one face analysis.
// Environment Variables needed in Vercel:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   (already added for delete-account)
//   GEMINI_API_KEY, GEMINI_MODEL              (GEMINI_MODEL example: gemini-3.5-flash-lite)

const PLAN_LIMITS = {
  free: { lifetime: 1, daily: 1 },
  // Coach (30-day pass): 4 analyses in any 30 days, up to 2 a day, all with the full report.
  coach: { monthly: 4, daily: 2, rolling30: true },
  // Old plans: not sold any more, kept so an account that still has one keeps working until it ends.
  starter: { weekly: 7, daily: 3 },
  pro: { monthly: 25, daily: 5 },
};

// Guest mode (Vercel env GUEST_MODE=on). While it is off, everything below behaves exactly as before.
// ON: a visitor without an account gets 1 analysis (guest). Free is 1 analysis in total, signed up or not.
const GUEST_LIMITS = { lifetime: 1, daily: 1 };
const FREE_LIMITS_GUEST_MODE = { lifetime: 1, daily: 1 };
function envInt(name, dflt) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return dflt;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : dflt;
}

// Report language: the website stays in English; only the AI-written text follows this choice.
const LANGS = ["en", "hinglish", "hi"];
const LANG_MAX_TOKENS = { en: 7500, hinglish: 9500, hi: 11000 };
const KEEP_ENGLISH = "Keep these exactly in English, because the app depends on them: all JSON keys; icon; category; maintenance; styling; length; tier; confidence; visible_hair type, length and density; face_shape_estimate; the hairstyle 'name' (use the standard English name a barber would know); the glasses 'shape'; the grooming 'area'; and the features 'tag'.";
const LANG_RULES = {
  en: "",
  hinglish: [
    "LANGUAGE: Write every human-readable text value (summary, strengths, improvements, feature notes, hairline note, hairstyle 'why', 'ask_barber' and 'avoid', glasses 'why' and 'size_colour', grooming title, text, how_often, time, tool and steps, feature suggestions, recs_why, skincare items, plan titles and tasks) in simple everyday Hinglish: Hindi written in English (Roman) letters, the way people in India chat on WhatsApp, for example 'Aapke face ka shape oval hai, isliye ...'. Do NOT use Devanagari script. Keep it friendly, clear and short. Common English words such as hairstyle, beard, trim and sunscreen are fine.",
    "'ask_barber' must be a short sentence the user can say to a barber in Hinglish, for example 'Sides chhote rakhna, upar thoda lamba chhodna.'",
    KEEP_ENGLISH,
    "The rules against judging looks apply in every language. Never use words meaning beautiful, attractive or handsome, such as sundar, khoobsurat or aakarshak.",
  ].join("\n"),
  hi: [
    "LANGUAGE: Write every human-readable text value (summary, strengths, improvements, feature notes, hairline note, hairstyle 'why', 'ask_barber' and 'avoid', glasses 'why' and 'size_colour', grooming title, text, how_often, time, tool and steps, feature suggestions, recs_why, skincare items, plan titles and tasks) in simple everyday Hindi in Devanagari script (आम बोलचाल की हिंदी). Keep sentences short. Common English words people really use, such as hairstyle, beard, trim and sunscreen, may stay in English letters.",
    "'ask_barber' must be a short sentence the user can say to a barber in Hindi, for example 'साइड्स छोटे रखना, ऊपर थोड़ा लंबा छोड़ना।' It may keep the English hairstyle name.",
    KEEP_ENGLISH,
    "The rules against judging looks apply in every language. Never use words meaning beautiful, attractive or handsome, such as सुंदर, खूबसूरत or आकर्षक.",
  ].join("\n"),
};
const SKIN_NOTE = {
  en: "General cosmetic guidance only. Consult a qualified dermatologist for persistent or concerning skin issues.",
  hinglish: "Ye sirf general cosmetic salah hai. Skin ki koi lagataar ya chinta wali dikkat ho to kisi qualified dermatologist se milein.",
  hi: "यह केवल सामान्य कॉस्मेटिक सलाह है। त्वचा की कोई लगातार या चिंताजनक समस्या हो तो किसी योग्य डर्मेटोलॉजिस्ट से मिलें।",
};

// Starting values for face-shape rules. Tune these after looking at real beta results.
const SHAPES = {
  Oval: { lw: 1.42, jaw: 0.78, fore: 0.76 },
  Round: { lw: 1.28, jaw: 0.80, fore: 0.76 },
  Square: { lw: 1.30, jaw: 0.88, fore: 0.80 },
  Oblong: { lw: 1.58, jaw: 0.80, fore: 0.78 },
  Heart: { lw: 1.38, jaw: 0.68, fore: 0.84 },
  Diamond: { lw: 1.42, jaw: 0.70, fore: 0.70 },
  Triangle: { lw: 1.34, jaw: 0.90, fore: 0.70 },
};

const SYSTEM = [
  "You are Facerizer, a grooming and style coach. You describe only what is visible in the photo and give friendly, practical grooming and styling suggestions.",
  "NEVER rate, rank or judge attractiveness or beauty. Never use words like attractive, beautiful, handsome, pretty, ugly or similar.",
  "NEVER guess or mention race, ethnicity, religion, caste, nationality, sexual orientation, political views, personality, intelligence, health, disability or age from the face.",
  "NEVER diagnose or name any skin or medical condition. For skin, describe only visible evenness, texture and dryness or oiliness in cosmetic terms, and give general cosmetic habits. Use only everyday cosmetic words such as visible spots, uneven tone, texture, dryness and shine. Never use the words breakouts, zits, blackheads, whiteheads, scars, scarring or acne-prone, and never describe a skin problem.",
  "NEVER recommend surgery, injections or medical procedures.",
  "Use gentle wording such as 'a potential area to refine', 'could be enhanced through styling' or 'may benefit from grooming'. Keep a positive, respectful tone.",
  "Respect the user's preferences if given. If no facial hair is visible, do not assume they want a beard; offer an optional 'explore facial-hair styles' tip instead.",
  "Treat the measured facts as correct and do not contradict them. Be specific and concise.",
  "Users are mostly in India. Use hairstyle and glasses names that a barber or optician in India would recognise. Common hair there is dark, straight or wavy, and often thick.",
  "Follow the user's styles_for preference (men's, women's or both). If it is empty, base the styles on the visible hair length and the other preferences, and make most of them suitable for anyone. Never state or guess the person's gender.",
  "Hairstyles must be clearly different from each other in length or structure, so the user has real choices to pick from. Each 'why' must refer to the measured face shape or to the visible hair. Respect the user's maintenance preference.",
  "Reply with ONLY one JSON object and nothing else.",
].join("\n");

const BANNED = /\b(ugly|hideous|unattractive|attractive|beautiful|handsome|pretty|sexy|gorgeous|fat|obese|disfigured|deformed|stupid|worthless)\b/i;
const MEDICAL = /\b(acne|pimples?|rosacea|melasma|eczema|psoriasis|dermatitis|cancer|tumou?rs?|disease|diseases|diagnos\w*|infection|syndrome|disorder|surgery|surgical|botox|fillers?|rhinoplasty|breakouts?|zits?|blackheads?|whiteheads?|comedones?|cystic|scarring)\b/i;
const SENSITIVE = /\b(ethnic\w*|race|racial|religio\w*|caste|politic\w*|personality|intelligen\w*|sexual orientation|nationality)\b/i;

// Hindi and Hinglish word checks (JS \\b does not work with Devanagari, so Hindi uses plain matching).
const HI_BAD = /(सुंदर|सुन्दर|खूबसूरत|ख़ूबसूरत|बदसूरत|कुरूप|आकर्षक|हैंडसम|सेक्सी|ब्यूटीफुल|मुंहासे|मुहांसे|सर्जरी|बोटॉक्स|फिलर|एक्जिमा|कैंसर|बीमारी|संक्रमण|धर्म|जाति|नस्ल|राजनीति|व्यक्तित्व|बुद्धिमत्ता|राष्ट्रीयता)/;
const HINGLISH_BAD = /\b(sundar|sundarta|sunder|khoobsurat|khubsurat|khubsoorat|badsurat|badsoorat|aakarshak|akarshak|muhase|muhaase|munhase|bimari|bimaari|sankraman|dharm|dharma|jaatiwad|jativad|nasl|rajniti|vyaktitva)\b/i;

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const closeness = (v, target, tol) => clamp(100 * (1 - Math.abs(v - target) / tol));

function validMetrics(m) {
  if (!m || typeof m !== "object") return null;
  const n = (v, lo, hi) => typeof v === "number" && isFinite(v) && v >= lo && v <= hi;
  const t = m.thirds;
  const ok = n(m.lw, 0.8, 2.5) && n(m.jaw, 0.4, 1.3) && n(m.fore, 0.4, 1.3) &&
    Array.isArray(t) && t.length === 3 && t.every((x) => n(x, 0.05, 0.8)) &&
    n(m.eyeSpacing, 0.3, 3) && n(m.mouth, 0.2, 1) && n(m.nose, 0.1, 0.6) && n(m.symmetry, 0, 100);
  return ok ? m : null;
}

function classifyShape(m) {
  const scored = Object.entries(SHAPES)
    .map(([name, t]) => ({
      name,
      d: Math.sqrt(((m.lw - t.lw) / 0.12) ** 2 + ((m.jaw - t.jaw) / 0.06) ** 2 + ((m.fore - t.fore) / 0.06) ** 2),
    }))
    .sort((a, b) => a.d - b.d);
  const margin = (scored[1].d - scored[0].d) / (scored[1].d + 0.0001);
  return { type: scored[0].name, confidence: Math.round(clamp(50 + margin * 120, 40, 95)) };
}

function computeScores(m) {
  const t = m.thirds;
  const dev = Math.abs(t[0] - 1 / 3) + Math.abs(t[1] - 1 / 3) + Math.abs(t[2] - 1 / 3);
  const harmony = clamp(100 - dev * 160);
  const eye = closeness(m.eyeSpacing, 1.0, 0.5);
  const mouthNose = closeness(m.mouth / m.nose, 1.55, 1.0);
  const proportion = Math.round((harmony * 2 + eye + mouthNose) / 4);
  const symmetry = Math.round(clamp(m.symmetry));
  return { overall: Math.round(0.5 * proportion + 0.5 * symmetry), harmony: Math.round(harmony), proportion, symmetry };
}

function buildPrompt(measured, prefs, lang) {
  const langLine = lang === "hinglish" ? "Report language: Hinglish (Hindi in English letters), as set in the system rules." : lang === "hi" ? "Report language: Hindi in Devanagari, as set in the system rules." : "";
  return [
    "Analyze the face in the photo for grooming and styling.",
    "",
    "Measured facts from facial landmarks (treat as correct):",
    JSON.stringify(measured),
    "",
    "User preferences (optional, may be empty):",
    JSON.stringify(prefs),
    "",
    "Return ONLY a JSON object with exactly this shape:",
    `{
  "summary": "2 friendly sentences about the overall balance and the best styling direction",
  "face_shape_estimate": "Oval|Round|Square|Oblong|Heart|Diamond|Triangle (only needed if no measured face_shape is given)",
  "strengths": [ { "icon": "jaw|eye|brow|skin|lips|nose|cheek|harmony", "title": "short", "text": "one sentence" } ],
  "improvements": [ { "title": "short, gentle wording", "text": "one sentence with a practical fix" } ],
  "features": {
    "eyes": { "observation": "", "suggestion": "", "confidence": "low|medium|high", "tag": "strength|refine" },
    "eyebrows": { "observation": "", "suggestion": "", "confidence": "low|medium|high", "tag": "strength|refine" },
    "nose": { "observation": "", "suggestion": "", "confidence": "low|medium|high", "tag": "strength|refine" },
    "lips": { "observation": "", "suggestion": "", "confidence": "low|medium|high", "tag": "strength|refine" },
    "jawline": { "observation": "", "suggestion": "", "confidence": "low|medium|high", "tag": "strength|refine" },
    "chin": { "observation": "", "suggestion": "", "confidence": "low|medium|high", "tag": "strength|refine" },
    "cheekbones": { "observation": "", "suggestion": "", "confidence": "low|medium|high", "tag": "strength|refine" },
    "skin_appearance": { "observation": "visible, cosmetic only", "suggestion": "general habit", "confidence": "low|medium|high", "tag": "strength|refine" }
  },
  "visible_hair": { "type": "straight|wavy|curly|coily|unclear", "length": "short|medium|long|unclear", "density": "thin|medium|thick|unclear", "hairline": "one short note, or unclear" },
  "hairstyles": [ { "category": "Everyday|Trendy|Professional|Low-maintenance|Bold", "name": "", "why": "why it suits this face shape and this hair", "ask_barber": "one sentence the user can say to a barber or stylist", "avoid": "up to 10 words: what to avoid with this style, not starting with Skip or Avoid", "maintenance": "low|medium|high", "styling": "easy|moderate|hard", "length": "short|medium|long" } ],
  "glasses": [ { "shape": "Round|Square|Rectangle|Aviator|Cat-eye|Browline", "why": "", "size_colour": "up to 12 words: frame size and one or two colours", "tier": "best|try" } ],
  "grooming": [ { "area": "beard|hair|brows|skin|lips|general", "title": "", "text": "", "how_often": "2 to 4 words", "time": "2 to 3 words", "tool": "1 to 3 words", "steps": [] } ],
  "recs_why": { "hairstyles": "up to 15 words: why these hairstyles", "glasses": "up to 15 words: why these frames", "grooming": "up to 15 words: why these tips", "features": "" },
  "card": {
    "hair": { "note": "one short sentence about the visible hair: texture, length, volume or hairline", "score": 1-10 },
    "eyes": { "note": "one short sentence about eye area: clarity, spacing, brow framing", "score": 1-10 },
    "skin": { "note": "one short cosmetic sentence about visible tone and texture", "score": 1-10, "type": "normal|dry|oily|combination|unclear", "type_confidence": "low|medium|high" },
    "structure": { "note": "one short sentence about the visible face structure: jaw, cheekbones, proportions" },
    "facial_hair": { "present": true or false, "note": "one short sentence about beard, moustache or stubble, or that none is visible", "score": 1-10 or null when none is visible },
    "upgrades": [ { "title": "short action, at most 5 words", "area": "hair|eyes|skin|structure|facial_hair" } ]
  },
  "skincare": { "morning": ["gentle cleanser", "moisturizer", "sunscreen"], "evening": ["gentle cleanser", "moisturizer"], "note": "General cosmetic guidance only." },
  "plan": [ { "week": 1, "title": "Grooming", "tasks": ["", ""] }, { "week": 2, "title": "Skin and self-care", "tasks": [] }, { "week": 3, "title": "Hair and styling", "tasks": [] }, { "week": 4, "title": "Presentation", "tasks": [] } ]
}`,
    "",
    "Counts: 4 strengths, 3 improvements, 4 grooming tips, 4 plan weeks with 3 to 5 small daily-life tasks each.",
    "Recommendation details: keep every new field very short. Each hairstyle gets 'avoid'. Each glasses entry gets 'size_colour'. Each grooming tip gets an 'area' and short how_often, time and tool; 'steps' is an empty list except for ONE tip that really needs 2 or 3 short steps. Each feature gets a 'tag' (strength for a clear plus, refine when a small grooming change would help); its 'suggestion' is one simple tip. Keep all of this cosmetic and practical. Never name a skin condition.",
    "Card: every note is one short sentence of at most 16 words. The 1 to 10 numbers are honest estimates of visible grooming in this one photo (hair condition and shape, eye-area clarity, how even the skin tone and texture look, how neat the facial hair is). They are never about attractiveness or personal worth. Most people land between 6 and 9; go lower only for a clear visible reason. Give exactly 4 upgrades, one per area where possible, written as friendly actions.",
    "Hairstyles: exactly 5, in this order and one per category: Everyday, Trendy, Professional, Low-maintenance, Bold. They must differ from each other in length or structure. First fill visible_hair from what you can see, then choose styles that work with that hair.",
    langLine,
    "Glasses: 3 different shapes. First a safe classic (tier best), then a modern choice (tier best), then one to experiment with (tier try). In each 'why' mention frame size relative to the face and a suitable frame colour or material.",
  ].join("\n");
}

// The 5 spots for the photo card, sent by the browser. Only known names, numbers from 0 to 1.
const POINT_KEYS = ["hair", "eyes", "skin", "structure", "facial_hair"];
function cleanPoints(p) {
  if (!p || typeof p !== "object") return null;
  const out = {};
  POINT_KEYS.forEach((k) => {
    const v = p[k];
    if (v && typeof v.x === "number" && typeof v.y === "number" && v.x >= 0 && v.x <= 1 && v.y >= 0 && v.y <= 1) out[k] = { x: Math.round(v.x * 1000) / 1000, y: Math.round(v.y * 1000) / 1000 };
  });
  return Object.keys(out).length ? out : null;
}

function normalise(a, lang) {
  const arr = (x) => (Array.isArray(x) ? x : []);
  const str = (x, n = 400) => (typeof x === "string" ? x.trim().slice(0, n) : "");
  const pick = (x, list, fallback) => (list.includes(x) ? x : fallback);
  const feat = (f) => {
    const o = {
      observation: str(f && f.observation, 300),
      suggestion: str(f && f.suggestion, 300),
      confidence: pick(f && f.confidence, ["low", "medium", "high"], "medium"),
    };
    const tg = f && f.tag;
    if (tg === "strength" || tg === "refine") o.tag = tg; // optional: older reports and odd AI answers simply have no tag
    return o;
  };
  const features = {};
  ["eyes", "eyebrows", "nose", "lips", "jawline", "chin", "cheekbones", "skin_appearance"].forEach((k) => {
    features[k] = feat((a.features || {})[k]);
  });
  // Photo card notes and 1 to 10 estimates. Missing or odd values never fail the analysis, the card just shows less.
  const sc = (x) => { const n = Math.round(Number(x)); return Number.isFinite(n) && x !== null && x !== "" ? Math.max(1, Math.min(10, n)) : null; };
  const cd = a.card && typeof a.card === "object" ? a.card : {};
  const part = (k) => ({ note: str(cd[k] && cd[k].note, 170), score: sc(cd[k] && cd[k].score) });
  const hasFH = !!(cd.facial_hair && cd.facial_hair.present === true);
  const card = {
    hair: part("hair"),
    eyes: part("eyes"),
    skin: { ...part("skin"), type: pick(cd.skin && cd.skin.type, ["normal", "dry", "oily", "combination", "unclear"], "unclear"), type_confidence: pick(cd.skin && cd.skin.type_confidence, ["low", "medium", "high"], "low") },
    structure: { note: str(cd.structure && cd.structure.note, 170) },
    facial_hair: { present: hasFH, note: str(cd.facial_hair && cd.facial_hair.note, 170), score: hasFH ? sc(cd.facial_hair && cd.facial_hair.score) : null },
    upgrades: arr(cd.upgrades).slice(0, 4).map((u) => ({ title: str(u && u.title, 48), area: pick(u && u.area, POINT_KEYS, "skin") })).filter((u) => u.title),
  };
  const out = {
    card,
    summary: str(a.summary, 500),
    face_shape_estimate: str(a.face_shape_estimate, 20),
    strengths: arr(a.strengths).slice(0, 5).map((s) => ({ icon: str(s.icon, 12) || "harmony", title: str(s.title, 70), text: str(s.text, 220) })).filter((s) => s.title),
    improvements: arr(a.improvements).slice(0, 4).map((s) => ({ title: str(s.title, 70), text: str(s.text, 240) })).filter((s) => s.title),
    features,
    visible_hair: {
      type: pick(a.visible_hair && a.visible_hair.type, ["straight", "wavy", "curly", "coily", "unclear"], "unclear"),
      length: pick(a.visible_hair && a.visible_hair.length, ["short", "medium", "long", "unclear"], "unclear"),
      density: pick(a.visible_hair && a.visible_hair.density, ["thin", "medium", "thick", "unclear"], "unclear"),
      hairline: str(a.visible_hair && a.visible_hair.hairline, 80),
    },
    hairstyles: arr(a.hairstyles).slice(0, 5).map((h) => ({
      category: pick(h.category, ["Everyday", "Trendy", "Professional", "Low-maintenance", "Bold"], "Everyday"),
      name: str(h.name, 60), why: str(h.why, 240), ask_barber: str(h.ask_barber, 220), avoid: str(h.avoid, 200),
      maintenance: pick(h.maintenance, ["low", "medium", "high"], "medium"),
      styling: pick(h.styling, ["easy", "moderate", "hard"], "moderate"),
      length: pick(h.length, ["short", "medium", "long"], "short"),
    })).filter((h) => h.name),
    glasses: arr(a.glasses).slice(0, 4).map((g) => ({ shape: str(g.shape, 20), why: str(g.why, 220), size_colour: str(g.size_colour, 200), tier: pick(g.tier, ["best", "try"], "best") })).filter((g) => g.shape),
    grooming: arr(a.grooming).slice(0, 5).map((g) => ({
      area: pick(g.area, ["beard", "hair", "brows", "skin", "lips", "general"], "general"),
      title: str(g.title, 70), text: str(g.text, 260),
      how_often: str(g.how_often, 50), time: str(g.time, 40), tool: str(g.tool, 50),
      steps: arr(g.steps).slice(0, 4).map((x) => str(x, 140)).filter(Boolean),
    })).filter((g) => g.title),
    recs_why: {
      hairstyles: str(a.recs_why && a.recs_why.hairstyles, 220), glasses: str(a.recs_why && a.recs_why.glasses, 220),
      grooming: str(a.recs_why && a.recs_why.grooming, 220), features: str(a.recs_why && a.recs_why.features, 220),
    },
    skincare: {
      morning: arr(a.skincare && a.skincare.morning).slice(0, 6).map((x) => str(x, 120)).filter(Boolean),
      evening: arr(a.skincare && a.skincare.evening).slice(0, 6).map((x) => str(x, 120)).filter(Boolean),
      note: SKIN_NOTE[lang] || SKIN_NOTE.en,
    },
    plan: arr(a.plan).slice(0, 4).map((w, i) => ({ week: i + 1, title: str(w.title, 50), tasks: arr(w.tasks).slice(0, 6).map((t) => str(t, 160)).filter(Boolean) })).filter((w) => w.title),
  };
  if (!out.hairstyles.length || !out.strengths.length || !out.glasses.length || !out.grooming.length) throw new Error("ai_incomplete");
  return out;
}

function flatten(o, acc = []) {
  if (typeof o === "string") acc.push(o);
  else if (Array.isArray(o)) o.forEach((x) => flatten(x, acc));
  else if (o && typeof o === "object") Object.values(o).forEach((x) => flatten(x, acc));
  return acc;
}

function unsafeWord(obj) {
  const text = flatten(obj).join(" \n ");
  const m = text.match(BANNED) || text.match(MEDICAL) || text.match(SENSITIVE) || text.match(HI_BAD) || text.match(HINGLISH_BAD);
  return m ? m[0] : null;
}

async function callGemini({ key, model, b64, prompt, extra, system, maxTokens, timeoutMs }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 50000);
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system || SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: prompt + (extra ? "\n\n" + extra : "") }, { inline_data: { mime_type: "image/jpeg", data: b64 } }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens || 6000, responseMimeType: "application/json" },
      }),
    });
    if (!r.ok) throw new Error("ai_http_" + r.status + ": " + (await r.text()).slice(0, 220));
    const j = await r.json();
    const cand = j.candidates && j.candidates[0];
    if (!cand || !cand.content) throw new Error("ai_empty: " + ((j.promptFeedback && j.promptFeedback.blockReason) || (cand && cand.finishReason) || "no content"));
    const text = (cand.content.parts || []).map((p) => p.text || "").join("").replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    const u = j.usageMetadata || {};
    return {
      data: JSON.parse(text),
      usage: { prompt: u.promptTokenCount || 0, output: u.candidatesTokenCount || 0, thoughts: u.thoughtsTokenCount || 0 },
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async function handler(req, res) {
  const startedAt = Date.now(); // the function is stopped by Vercel at 60 s, so every step below watches the clock
  const SB = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const GKEY = process.env.GEMINI_API_KEY;
  const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  if (req.method === "GET") {
    return res.status(200).json({ status: "ready", supabase: Boolean(SB && KEY), gemini: Boolean(GKEY), model: MODEL });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!SB || !KEY || !GKEY) {
    return res.status(500).json({ error: "Server is not configured", detail: "Check SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and GEMINI_API_KEY in Vercel, then Redeploy" });
  }

  const rest = (path, init = {}) =>
    fetch(SB + "/rest/v1/" + path, {
      ...init,
      headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json", ...(init.headers || {}) },
    });

  let analysisId = null;
  let usedCredit = null; // the user id whose report credit was spent on this analysis (given back if it fails)
  const usageTotal = { prompt: 0, output: 0, thoughts: 0, calls: 0 };
  const failWith = async (status, error, detail) => {
    if (usedCredit) {
      const who = usedCredit; usedCredit = null;
      await rest("rpc/grant_report_credit", { method: "POST", body: JSON.stringify({ p_uid: who }) }).catch(() => {});
    }
    if (analysisId) {
      const patch = { status: "failed", error: String(detail || error).slice(0, 300) };
      if (usageTotal.calls > 0) patch.usage = usageTotal;
      await rest("analyses?id=eq." + analysisId, { method: "PATCH", body: JSON.stringify(patch) }).catch(() => {});
    }
    return res.status(status).json({ error, detail: detail ? String(detail).slice(0, 220) : undefined });
  };

  try {
    // 1. Who is asking
    const token = (req.headers.authorization || "").replace(/^Bearer /, "");
    if (!token) return res.status(401).json({ error: "Please log in again" });
    const who = await fetch(SB + "/auth/v1/user", { headers: { apikey: KEY, Authorization: "Bearer " + token } });
    if (!who.ok) return res.status(401).json({ error: "Please log in again" });
    const user = await who.json();
    const uid = user && user.id;
    if (!uid) return res.status(401).json({ error: "Please log in again" });
    // A guest (anonymous user) has no email. Only allowed while GUEST_MODE is on.
    const GUEST_ON = String(process.env.GUEST_MODE || "").toLowerCase() === "on";
    const isGuest = GUEST_ON && user.is_anonymous === true;
    if (!isGuest && !user.email_confirmed_at) return res.status(403).json({ error: "Please verify your email first" });

    // 2. Input
    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    body = body || {};
    const photoId = typeof body.photo_id === "string" ? body.photo_id : "";
    if (!/^[0-9a-f-]{36}$/i.test(photoId)) return res.status(400).json({ error: "Photo not found" });
    const metrics = validMetrics(body.metrics);

    // 3. Profile, 18+ and consent
    const pr = await rest("profiles?id=eq." + uid + "&select=plan,age_confirmed_at,consent_at,age_range,hair_preference,facial_hair_preference,style_preference,style_for,maintenance_preference,plan_expires_at");
    const profile = ((await pr.json()) || [])[0];
    if (!profile) return res.status(403).json({ error: "Profile not found" });
    if (!profile.age_confirmed_at || !profile.consent_at) return res.status(403).json({ error: "Please confirm 18+ and consent in your dashboard first" });
    const expired = profile.plan_expires_at && new Date(profile.plan_expires_at).getTime() < Date.now();
    const plan = !expired && PLAN_LIMITS[profile.plan] ? profile.plan : "free";
    let limits = PLAN_LIMITS[plan];
    if (GUEST_ON && plan === "free") limits = isGuest ? GUEST_LIMITS : FREE_LIMITS_GUEST_MODE;

    // Report language: what the page sent, else the saved choice, else English.
    // (Read in its own query, so the analysis still works if sql/10 has not been run yet.)
    let lang = typeof body.language === "string" && LANGS.includes(body.language) ? body.language : "";
    if (!lang) {
      try {
        const lr = await rest("profiles?id=eq." + uid + "&select=language");
        if (lr.ok) { const lrow = ((await lr.json()) || [])[0]; if (lrow && LANGS.includes(lrow.language)) lang = lrow.language; }
      } catch (e) {}
    }
    lang = lang || "en";

    // 4. The photo must belong to this user
    const phr = await rest("photos?id=eq." + photoId + "&user_id=eq." + uid + "&select=id,path");
    const photo = ((await phr.json()) || [])[0];
    if (!photo) return res.status(404).json({ error: "Photo not found" });

    // 5. Reserve one analysis, then count (so two taps at once cannot beat the limit)
    const ins = await rest("analyses", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ user_id: uid, photo_id: photoId, status: "processing", plan, model: MODEL, ...(isGuest ? { is_guest: true } : {}) }),
    });
    if (!ins.ok) return res.status(500).json({ error: "Could not start the analysis", detail: (await ins.text()).slice(0, 200) });
    analysisId = ((await ins.json()) || [])[0].id;

    const now = Date.now();
    // Free: all time. Starter: the last 7 days. Coach: the last 30 days. Pro: the current calendar month.
    const periodStart = limits.lifetime ? null : limits.weekly ? new Date(now - 7 * 24 * 3600 * 1000).toISOString() : limits.rolling30 ? new Date(now - 30 * 24 * 3600 * 1000).toISOString() : new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
    const q = "analyses?user_id=eq." + uid + "&status=in.(done,processing)&select=id,status,created_at&limit=500" + (periodStart ? "&created_at=gte." + encodeURIComponent(periodStart) : "");
    const used = ((await (await rest(q)).json()) || []).filter((r) => r.status === "done" || now - new Date(r.created_at).getTime() < 5 * 60 * 1000);
    const dayCount = used.filter((r) => now - new Date(r.created_at).getTime() < 24 * 3600 * 1000).length;
    const cap = limits.lifetime || limits.weekly || limits.monthly;
    let runPlan = plan; // "report" when a report credit pays for this analysis
    if (used.length > cap || dayCount > limits.daily) {
      // A person on the free plan who has a report credit can run a new full analysis with it.
      if (plan === "free" && !isGuest) {
        try {
          const ok = await rest("rpc/use_report_credit", { method: "POST", body: JSON.stringify({ p_uid: uid }) });
          if (ok.ok && (await ok.json()) === true) {
            usedCredit = uid; runPlan = "report";
            await rest("analyses?id=eq." + analysisId, { method: "PATCH", body: JSON.stringify({ plan: "report" }) });
          }
        } catch (e) {}
      }
      if (!usedCredit) {
        await rest("analyses?id=eq." + analysisId, { method: "DELETE" }).catch(() => {});
        analysisId = null;
        const msg = isGuest ? "Your free analysis has been used. Sign up free to save your report, then unlock the full report or get Coach." : limits.lifetime ? "Your free analysis has been used. Get a full report for a new analysis, or Coach for more." : plan === "coach" ? (used.length > cap ? "You have used your 4 Coach analyses of the last 30 days. A new one opens as the oldest one passes 30 days." : "You have reached today's limit. Please try again tomorrow.") : used.length > cap ? (limits.weekly ? "You have used all 7 analyses of your Starter plan." : "You have used all analyses for this month.") : "You have reached today's limit. Please try again tomorrow.";
        return res.status(403).json({ error: "limit", message: msg, plan, ...(isGuest ? { guest: true } : {}) });
      }
    }

    // Daily caps on free analyses (only while GUEST_MODE is on). 0 = no cap. They protect the AI bill.
    //   GUEST_DAILY_CAP: analyses by guests in the last 24 hours (default 50)
    //   FREE_DAILY_CAP:  all free-plan analyses, guests and signed-up free users together, in the last 24 hours (default 100)
    if (GUEST_ON && plan === "free" && !usedCredit) {
      const since = encodeURIComponent(new Date(now - 24 * 3600 * 1000).toISOString());
      const recent = (rows) => (rows || []).filter((r) => r.status === "done" || now - new Date(r.created_at).getTime() < 5 * 60 * 1000).length;
      const guestCap = envInt("GUEST_DAILY_CAP", 50), freeCap = envInt("FREE_DAILY_CAP", 100);
      let busy = false;
      if (isGuest && guestCap > 0) {
        const gr = await rest("analyses?is_guest=eq.true&created_at=gte." + since + "&status=in.(done,processing)&select=id,status,created_at&limit=2000");
        if (gr.ok && recent(await gr.json()) > guestCap) busy = true;
      }
      if (!busy && freeCap > 0) {
        const fr = await rest("analyses?plan=eq.free&created_at=gte." + since + "&status=in.(done,processing)&select=id,status,created_at&limit=5000");
        if (fr.ok && recent(await fr.json()) > freeCap) busy = true;
      }
      if (busy) {
        await rest("analyses?id=eq." + analysisId, { method: "DELETE" }).catch(() => {});
        analysisId = null;
        return res.status(429).json({ error: "busy", message: "Free analyses are paused for today because many people are using Facerizer. Please try again tomorrow." });
      }
    }

    // 6. Fetch the photo file
    const file = await fetch(SB + "/storage/v1/object/authenticated/photos/" + photo.path.split("/").map(encodeURIComponent).join("/"), {
      headers: { apikey: KEY, Authorization: "Bearer " + KEY },
    });
    if (!file.ok) return failWith(500, "Could not read your photo", "storage " + file.status);
    const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");

    // 7. Measured facts
    let shape = null, scores = null;
    const measured = {};
    if (metrics) {
      shape = classifyShape(metrics);
      scores = computeScores(metrics);
      measured.face_shape = shape.type;
      measured.length_to_width = +metrics.lw.toFixed(2);
      measured.jaw_to_cheek_width = +metrics.jaw.toFixed(2);
      measured.forehead_to_cheek_width = +metrics.fore.toFixed(2);
      measured.face_thirds_upper_mid_lower = metrics.thirds.map((x) => +x.toFixed(2));
      measured.eye_spacing_ratio = +metrics.eyeSpacing.toFixed(2);
      measured.symmetry_estimate = Math.round(metrics.symmetry);
    } else {
      measured.note = "No measurements available. Estimate the face shape visually and put it in face_shape_estimate.";
    }
    const prefs = {
      age_range: profile.age_range || null,
      hair_preference: profile.hair_preference || null,
      facial_hair_preference: profile.facial_hair_preference || null,
      style_preference: profile.style_preference || null,
      styles_for: ({ men: "men's styles", women: "women's styles", both: "both men's and women's styles" })[profile.style_for] || null,
      maintenance_preference: profile.maintenance_preference || null,
    };
    const prompt = buildPrompt(measured, prefs, lang);
    const system = LANG_RULES[lang] ? SYSTEM + "\n" + LANG_RULES[lang] : SYSTEM;

    // 8. Ask the AI (one retry if the wording is unsafe or the JSON is broken)
    let full = null, extra = "", lastErr = "", timedOut = false;
    const BUDGET_MS = 56000; // Vercel stops the function at 60 s (vercel.json). Leave a few seconds to answer.
    for (let attempt = 0; attempt < 2 && !full; attempt++) {
      const left = BUDGET_MS - (Date.now() - startedAt);
      if (attempt > 0 && left < 22000) { lastErr = (lastErr || "") + " (no time left for a second try)"; break; } // a second try would be killed halfway
      const t0 = Date.now();
      try {
        const out = await callGemini({ key: GKEY, model: MODEL, b64, prompt, extra, system, maxTokens: LANG_MAX_TOKENS[lang], timeoutMs: Math.min(50000, left - 4000) });
        usageTotal.prompt += out.usage.prompt; usageTotal.output += out.usage.output; usageTotal.thoughts += out.usage.thoughts; usageTotal.calls += 1;
        console.log("analyze ai", JSON.stringify({ attempt: attempt + 1, lang: lang, ms: Date.now() - t0, out: out.usage.output, thoughts: out.usage.thoughts }));
        const cleaned = normalise(out.data, lang);
        const bad = unsafeWord(cleaned);
        if (bad) { lastErr = "unsafe_word"; extra = "Your previous answer used the word '" + bad + "', which is not allowed. Rewrite without it (and without any word with the same meaning in any language) and follow every rule, including the report language."; continue; }
        full = cleaned;
      } catch (e) {
        lastErr = String(e.message || e);
        console.log("analyze ai failed", JSON.stringify({ attempt: attempt + 1, lang: lang, ms: Date.now() - t0, err: lastErr.slice(0, 160) }));
        if (/ai_http_(400|401|403|404)/.test(lastErr)) break; // retrying will not help
        if (/abort/i.test(lastErr)) { timedOut = true; break; } // the AI was too slow: the same call would be slow again
      }
    }
    if (!full && timedOut) return failWith(504, "The AI took too long to answer. Please try again in a moment", "ai_timeout after " + Math.round((Date.now() - startedAt) / 1000) + "s");
    if (!full) {
      const hint = /ai_http_(401|403)/.test(lastErr) ? "The AI key was rejected" : /ai_http_404/.test(lastErr) ? "The AI model name was not found" : /ai_http_429/.test(lastErr) ? "The AI is busy or the free limit is reached. Please try again later" : "The analysis could not be completed. Please try another clear photo";
      return failWith(502, hint, lastErr);
    }

    // 9. Build the result
    const faceShape = shape || { type: full.face_shape_estimate || "Oval", confidence: 55 };
    const core = {
      plan: runPlan,
      language: lang,
      score: scores ? scores.overall : null,
      sub_scores: scores ? { harmony: scores.harmony, proportion: scores.proportion, symmetry: scores.symmetry } : null,
      face_shape: faceShape,
      summary: full.summary,
      visible_hair: full.visible_hair,
      card: { ...full.card, ...(cleanPoints(body.points) ? { points: cleanPoints(body.points) } : {}) },
      recs_why: full.recs_why,
    };
    const fullResult = { ...core, strengths: full.strengths, improvements: full.improvements, features: full.features, hairstyles: full.hairstyles, glasses: full.glasses, grooming: full.grooming, skincare: full.skincare, plan_weeks: full.plan };
    // Free: a short report. Report credit: the full report with the first week of the plan. Coach (and old plans): everything.
    const visible = runPlan === "free"
      ? { ...core, strengths: full.strengths.slice(0, 1), hairstyles: full.hairstyles.slice(0, 1), glasses: [], grooming: [] }
      : runPlan === "report" ? { ...fullResult, plan_weeks: (full.plan || []).slice(0, 1) } : fullResult;

    const up = await rest("analyses?id=eq." + analysisId, {
      method: "PATCH",
      body: JSON.stringify({ status: "done", result: visible, result_full: fullResult, usage: usageTotal, error: null }),
    });
    if (!up.ok) return failWith(500, "Could not save your report", "save " + up.status);

    return res.status(200).json({ ok: true, id: analysisId });
  } catch (e) {
    return failWith(500, "Something went wrong. Please try again.", String((e && e.message) || e));
  }
};
