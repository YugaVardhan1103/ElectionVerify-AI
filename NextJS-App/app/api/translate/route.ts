import { NextRequest, NextResponse } from "next/server";

const LANG_CODE_MAP: Record<string, string> = {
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

async function translateBatch(texts: string[], targetCode: string): Promise<Record<string, string>> {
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
    ? data[0].map((part: unknown[]) => (part?.[0] as string) || "").join("")
    : "";
  const lines = translatedJoined.split("\n");

  const result: Record<string, string> = {};
  if (lines.length === normalized.length) {
    texts.forEach((orig, idx) => {
      result[orig] = lines[idx]?.trim() || orig;
    });
    return result;
  }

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
          ? d[0].map((part: unknown[]) => (part?.[0] as string) || "").join("")
          : orig;
        result[orig] = text?.trim() || orig;
      } catch {
        result[orig] = orig;
      }
    })
  );
  return result;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const targetLanguage = body?.targetLanguage as string | undefined;
    const texts = body?.texts as unknown;
    const targetCode = targetLanguage ? LANG_CODE_MAP[targetLanguage] : undefined;

    if (!targetCode) {
      return NextResponse.json(
        { success: false, error: "Unsupported targetLanguage." },
        { status: 400 }
      );
    }

    if (!Array.isArray(texts) || texts.length === 0) {
      return NextResponse.json({ success: true, data: { translations: {} } });
    }

    const uniqueTexts = Array.from(
      new Set(
        texts
          .filter(
            (t): t is string =>
              typeof t === "string" && t.trim().length > 0 && t.trim().length <= 1000
          )
          .slice(0, 60)
      )
    );

    if (uniqueTexts.length === 0) {
      return NextResponse.json({ success: true, data: { translations: {} } });
    }

    const translations = await translateBatch(uniqueTexts, targetCode);
    return NextResponse.json({ success: true, data: { translations } });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Translation service unavailable.",
      },
      { status: 502 }
    );
  }
}
