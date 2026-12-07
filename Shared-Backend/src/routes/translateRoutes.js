import { Router } from "express";

const router = Router();

const LANG_CODE_MAP = {
  Hindi: "hi",
  Telugu: "te",
  Tamil: "ta",
  Kannada: "kn",
  Malayalam: "ml",
  hi: "hi",
  te: "te",
  ta: "ta",
  kn: "kn",
  ml: "ml",
};

async function translateBatch(texts, targetCode) {
  const normalized = texts.map((t) => String(t).replace(/\s+/g, " ").trim());
  const joined = normalized.join("\n");
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
    targetCode
  )}&dt=t&q=${encodeURIComponent(joined)}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Translation provider returned ${res.status}`);
  }
  const data = await res.json();
  const translatedJoined = Array.isArray(data?.[0])
    ? data[0].map((part) => part?.[0] || "").join("")
    : "";
  const lines = translatedJoined.split("\n");

  const result = {};
  if (lines.length === normalized.length) {
    texts.forEach((orig, idx) => {
      result[orig] = lines[idx]?.trim() || orig;
    });
    return result;
  }

  // Fallback: translate individually if line count mismatched
  await Promise.all(
    texts.map(async (orig, idx) => {
      try {
        const singleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
          targetCode
        )}&dt=t&q=${encodeURIComponent(normalized[idx])}`;
        const r = await fetch(singleUrl);
        if (!r.ok) {
          result[orig] = orig;
          return;
        }
        const d = await r.json();
        const text = Array.isArray(d?.[0])
          ? d[0].map((part) => part?.[0] || "").join("")
          : orig;
        result[orig] = text?.trim() || orig;
      } catch {
        result[orig] = orig;
      }
    })
  );
  return result;
}

router.post("/", async (req, res) => {
  try {
    const { targetLanguage, texts } = req.body || {};
    const targetCode = LANG_CODE_MAP[targetLanguage];

    if (!targetCode) {
      return res.status(400).json({
        success: false,
        error: "Unsupported targetLanguage.",
      });
    }

    if (!Array.isArray(texts) || texts.length === 0) {
      return res.status(200).json({
        success: true,
        data: { translations: {} },
      });
    }

    const uniqueTexts = Array.from(
      new Set(
        texts
          .filter((t) => typeof t === "string" && t.trim().length > 0 && t.trim().length <= 1000)
          .slice(0, 60)
      )
    );

    if (uniqueTexts.length === 0) {
      return res.status(200).json({
        success: true,
        data: { translations: {} },
      });
    }

    const translations = await translateBatch(uniqueTexts, targetCode);
    return res.status(200).json({
      success: true,
      data: { translations },
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      error: err.message || "Translation service unavailable.",
    });
  }
});

export default router;
