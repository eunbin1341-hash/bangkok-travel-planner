// 가족 공유: eva 가 GitHub 레포에 public/shared.json 을 올리면 (Pages 재배포 1~2분)
// 가족 폰은 앱을 열 때 그 파일을 받아 일정, 항공, 숙소, 경비를 갱신한다.
import type { Activity, AppState } from "../types";

export const REPO = "eunbin1341-hash/bangkok-travel-planner";
const PATH = "public/shared.json";
const TOKEN_KEY = "btp-gh-token";

export interface SharedFile {
  version: number;
  data: Pick<AppState, "trip" | "days" | "flights" | "stays" | "expenses" | "budgetKRW" | "routeCache">;
}

export const getToken = () => localStorage.getItem(TOKEN_KEY) ?? "";
export const setToken = (t: string) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

/** 공유본에는 예약번호, 연락처, 사진(기기별 파일)을 넣지 않는다. */
function toShared(s: AppState): SharedFile["data"] {
  return {
    trip: { ...s.trip, bookingRef: "" },
    days: s.days.map((d) => ({ ...d, activities: d.activities.map((a) => ({ ...a, photos: undefined })) })),
    flights: s.flights,
    stays: s.stays.map((x) => ({ ...x, bookingRef: "", contact: "" })),
    expenses: s.expenses,
    budgetKRW: s.budgetKRW,
    routeCache: s.routeCache,
  };
}

export async function fetchShared(): Promise<SharedFile | undefined> {
  const res = await fetch(`${import.meta.env.BASE_URL}shared.json?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) return undefined;
  const j = (await res.json()) as SharedFile;
  return typeof j?.version === "number" && Array.isArray(j.data?.days) ? j : undefined;
}

/** 받은 공유본을 이 기기 데이터에 합친다. 체크리스트, 사진, 회화 즐겨찾기, 예약번호는 기기 것을 유지. */
export function mergeShared(local: AppState, f: SharedFile): AppState {
  const d = f.data;
  // 사진은 기기에만 있으므로 같은 일정(id, 없으면 날짜+제목)에 다시 붙인다
  const photoOf = new Map<string, Activity["photos"]>();
  for (const day of local.days)
    for (const a of day.activities)
      if (a.photos?.length) {
        photoOf.set(a.id, a.photos);
        photoOf.set(`${day.date}|${a.title}`, a.photos);
      }
  const days = d.days.map((day) => ({
    ...day,
    activities: day.activities.map((a) => ({ ...a, photos: photoOf.get(a.id) ?? photoOf.get(`${day.date}|${a.title}`) })),
  }));
  // 경비: 공유본 + 이 기기에서만 새로 등록한 지출 (이전 공유본에 있다가 빠진 건 eva 가 지운 것)
  const sharedIds = new Set(d.expenses.map((e) => e.id));
  const prevIds = new Set(local.sharedExpenseIds ?? []);
  const mine = local.expenses.filter((e) => !sharedIds.has(e.id) && !prevIds.has(e.id));
  return {
    ...local,
    trip: { ...d.trip, bookingRef: local.trip.bookingRef },
    days,
    flights: d.flights,
    stays: d.stays.map((x) => {
      const l = local.stays.find((y) => y.id === x.id || y.name === x.name);
      return { ...x, bookingRef: l?.bookingRef ?? "", contact: l?.contact ?? "" };
    }),
    expenses: [...d.expenses, ...mine],
    budgetKRW: d.budgetKRW,
    routeCache: { ...local.routeCache, ...d.routeCache },
    sharedVersion: f.version,
    sharedExpenseIds: [...sharedIds],
  };
}

function b64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** GitHub 레포에 공유본을 커밋한다. 커밋되면 Pages 워크플로가 다시 배포한다. */
export async function publishShared(s: AppState, token: string): Promise<SharedFile> {
  const file: SharedFile = { version: Date.now(), data: toShared(s) };
  const api = `https://api.github.com/repos/${REPO}/contents/${PATH}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" };
  const cur = await fetch(api, { headers, cache: "no-store" });
  if (cur.status === 401 || cur.status === 403) throw new Error("GitHub 토큰이 올바르지 않거나 권한이 없어요.");
  const sha = cur.ok ? ((await cur.json()) as { sha: string }).sha : undefined;
  const res = await fetch(api, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      message: `가족 공유 데이터 업데이트 (${new Date(file.version).toLocaleString("ko-KR")})`,
      content: b64(JSON.stringify(file)),
      sha,
    }),
  });
  if (!res.ok) throw new Error(`업로드에 실패했어요 (${res.status}). 토큰 권한(Contents 쓰기)을 확인해 주세요.`);
  return file;
}
