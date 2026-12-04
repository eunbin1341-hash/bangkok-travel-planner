const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** "2026-12-29" → { md: "12.29", dow: "화" } (날짜 문자열을 UTC 변환 없이 해석) */
export function parseYmd(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return { y, m, d, md: `${String(m).padStart(2, "0")}.${String(d).padStart(2, "0")}`, dow: WEEK[dt.getDay()] };
}

export const fmtDate = (ymd: string) => {
  const { y, md, dow } = parseYmd(ymd);
  return `${y}.${md} (${dow})`;
};

export const fmtKRW = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
export const fmtTHB = (n: number) =>
  `฿${n.toLocaleString("ko-KR", { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 })}`;

export function fmtDuration(sec: number) {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}시간 ${m % 60}분` : `${h}시간`;
}

export const fmtDistance = (m: number) => (m < 1000 ? `${m}m` : `${(m / 1000).toFixed(1)}km`);

export function minutesBetween(start: string, end: string) {
  if (!start || !end) return undefined;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff < 0) diff += 24 * 60;
  return diff;
}

export const fmtMinutes = (min: number) => fmtDuration(min * 60);

export function fmtDateTime(ts: number) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 로컬 기준 오늘 YYYY-MM-DD */
export function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function gmapsSearchUrl(q: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function placeMapsUrl(p: { name: string; placeId?: string; lat?: number; lng?: number; mapsUrl?: string; address?: string }) {
  if (p.mapsUrl) return p.mapsUrl;
  if (p.placeId)
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${p.placeId}`;
  if (p.lat != null && p.lng != null) return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
  return gmapsSearchUrl(`${p.name} ${p.address ?? "Bangkok"}`);
}

export function directionsUrl(
  from: { lat?: number; lng?: number; name: string },
  to: { lat?: number; lng?: number; name: string },
  mode: "WALK" | "TRANSIT" | "DRIVE",
) {
  const loc = (x: typeof from) => (x.lat != null ? `${x.lat},${x.lng}` : x.name);
  const tm = mode === "WALK" ? "walking" : mode === "TRANSIT" ? "transit" : "driving";
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(loc(from))}&destination=${encodeURIComponent(loc(to))}&travelmode=${tm}`;
}

/** "15:30" → "오후 3:30" */
export function fmtTime(v: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return v;
  const h = Number(m[1]);
  return `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}:${m[2]}`;
}
