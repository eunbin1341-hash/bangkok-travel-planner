import type { RateInfo } from "../types";

// Frankfurter (유럽중앙은행 기준환율, 무료, 키 불필요). 영업일 하루 1회 갱신.
export async function fetchThbKrw(): Promise<RateInfo> {
  const res = await fetch("https://api.frankfurter.dev/v1/latest?base=THB&symbols=KRW");
  if (!res.ok) throw new Error(`환율 API 오류 (${res.status})`);
  const j = await res.json();
  const rate = j?.rates?.KRW;
  if (typeof rate !== "number") throw new Error("환율 응답 형식이 올바르지 않아요.");
  return { thbToKrw: rate, date: j.date, fetchedAt: Date.now() };
}
