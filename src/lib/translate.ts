// MyMemory 번역 API (무료, 키 불필요, 익명 하루 5,000자 제한)
export type Lang = "ko" | "th";

export async function translate(text: string, from: Lang, to: Lang, signal?: AbortSignal): Promise<string> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`번역 API 오류 (${res.status})`);
  const j = await res.json();
  if (j?.quotaFinished) throw new Error("오늘 무료 번역 한도를 다 썼어요. 내일 다시 시도해 주세요.");
  if (j?.responseStatus !== 200 && j?.responseStatus !== "200")
    throw new Error(j?.responseDetails || "번역에 실패했어요.");
  const out = String(j?.responseData?.translatedText ?? "").trim();
  if (!out) throw new Error("번역 결과가 비어 있어요.");
  return decodeEntities(out);
}

function decodeEntities(s: string) {
  const t = document.createElement("textarea");
  t.innerHTML = s;
  return t.value;
}
