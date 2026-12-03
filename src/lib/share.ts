// 가족 공유: eva 가 GitHub 레포에 공유본(public/shared.json)과 사진(public/p/<id>.jpg)을 올리면
// Pages 가 다시 배포되고(1~2분), 가족 폰은 앱을 열 때 받아서 반영한다.
import type { AppState } from "../types";
import { getPhoto, putPhoto } from "./db";

export const REPO = "eunbin1341-hash/bangkok-travel-planner";
const BRANCH = "main";
const DATA_PATH = "public/shared.json";
const PHOTO_DIR = "public/p";
const TOKEN_KEY = "btp-gh-token";

export type SharedData = Pick<AppState, "trip" | "days" | "flights" | "stays" | "expenses" | "budgetKRW" | "routeCache">;
export interface SharedFile {
  version: number;
  data: SharedData;
}

export const getToken = () => localStorage.getItem(TOKEN_KEY) ?? "";
export const setToken = (t: string) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));
const enc = new TextEncoder();
const toB64 = (u: Uint8Array) => {
  let bin = "";
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(bin);
};

// ---------- 받기 ----------
const base = () => import.meta.env.BASE_URL;

/** 공유본을 받는다. 아직 없으면 undefined. */
export async function fetchShared(): Promise<SharedFile | undefined> {
  const res = await fetch(`${base()}shared.json?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) return undefined;
  try {
    const j = (await res.json()) as SharedFile;
    return typeof j?.version === "number" && Array.isArray(j.data?.days) ? j : undefined;
  } catch {
    return undefined;
  }
}

/** 이 기기에 없는 사진을 내려받아 저장한다. 받은 장수를 돌려준다. */
export async function syncPhotos(state: AppState): Promise<number> {
  const ids = state.days.flatMap((d) => d.activities.flatMap((a) => (a.photos ?? []).map((p) => p.id)));
  let n = 0;
  for (const id of ids) {
    if (await getPhoto(id).catch(() => undefined)) continue;
    try {
      const res = await fetch(`${base()}p/${id}.jpg`, { cache: "force-cache" });
      if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) continue;
      await putPhoto(id, await res.blob());
      n++;
    } catch {
      /* 다음 확인 때 다시 시도 */
    }
  }
  return n;
}

/** 여행 준비 비용은 날짜가 의미 없어서(기기마다 다르게 들어갔을 수 있음) 날짜를 빼고 비교한다. */
export const expenseSig = (e: AppState["expenses"][number]) =>
  [e.where.trim(), e.krw, e.prep ? "prep" : e.date, e.category].join("|");

/** 공유받은 지출과 내용이 같은데 이 기기에서 따로 만들어진 지출을 지운다 (예전 버전에서 생긴 중복 정리). */
export function dedupeExpenses(s: AppState): AppState {
  const shared = new Set(s.sharedExpenseIds ?? []);
  if (!shared.size) return s;
  const sigs = new Set(s.expenses.filter((e) => shared.has(e.id)).map(expenseSig));
  const expenses = s.expenses.filter((e) => shared.has(e.id) || !sigs.has(expenseSig(e)));
  return expenses.length === s.expenses.length ? s : { ...s, expenses };
}

/** 받은 공유본을 이 기기 데이터에 합친다. 사람별 체크리스트, 회화 즐겨찾기는 기기 것을 유지. */
export function mergeShared(local: AppState, f: SharedFile): AppState {
  const d = f.data;
  // 이 기기에서만 붙인 사진도 남긴다 (같은 일정 id, 없으면 날짜+제목)
  const localPhotos = new Map<string, NonNullable<AppState["days"][number]["activities"][number]["photos"]>>();
  for (const day of local.days)
    for (const a of day.activities)
      if (a.photos?.length) {
        localPhotos.set(a.id, a.photos);
        localPhotos.set(`${day.date}|${a.title}`, a.photos);
      }
  const days = d.days.map((day) => ({
    ...day,
    activities: day.activities.map((a) => {
      const mine = localPhotos.get(a.id) ?? localPhotos.get(`${day.date}|${a.title}`) ?? [];
      const shared = a.photos ?? [];
      const ids = new Set(shared.map((p) => p.id));
      const photos = [...shared, ...mine.filter((p) => !ids.has(p.id))];
      return { ...a, photos: photos.length ? photos : undefined };
    }),
  }));
  // 경비: 공유본 + 이 기기에서만 새로 등록한 지출 (이전 공유본에 있다가 빠진 건 eva 가 지운 것)
  const sharedIds = new Set(d.expenses.map((e) => e.id));
  const prevIds = new Set(local.sharedExpenseIds ?? []);
  // 내용이 같은 지출(기기마다 따로 만들어진 기본 경비 등)은 공유본 것 하나만 남긴다
  const sharedSigs = new Set(d.expenses.map(expenseSig));
  const mine = local.expenses.filter((e) => !sharedIds.has(e.id) && !prevIds.has(e.id) && !sharedSigs.has(expenseSig(e)));
  return {
    ...local,
    trip: d.trip,
    days,
    flights: d.flights,
    stays: d.stays,
    expenses: [...d.expenses, ...mine],
    budgetKRW: d.budgetKRW,
    routeCache: { ...local.routeCache, ...d.routeCache },
    sharedVersion: f.version,
    sharedExpenseIds: [...sharedIds],
  };
}

// ---------- 보내기 (GitHub Git Data API 로 커밋 1개) ----------
async function gh<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    ...init,
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", ...(init?.headers ?? {}) },
  });
  if (!res.ok && res.status !== 404) {
    const why = ((await res.json().catch(() => ({}))) as { message?: string }).message ?? "";
    const step = `${init?.method ?? "GET"} ${path.split("?")[0]}`;
    if (res.status === 401) throw new Error(`GitHub 토큰이 올바르지 않거나 만료됐어요. (${why})`);
    if (res.status === 403) throw new Error(`토큰 권한이 부족해요: ${why} [${step}]`);
    throw new Error(`GitHub 요청 실패 ${res.status}: ${why} [${step}]`);
  }
  return (res.status === 404 ? undefined : await res.json()) as T;
}

/** 공유본과 새 사진을 한 번에 커밋한다. 진행 상황을 onStep 으로 알린다. */
export async function publishShared(s: AppState, token: string, onStep?: (msg: string) => void): Promise<SharedFile> {
  const file: SharedFile = {
    version: Date.now(),
    data: { trip: s.trip, days: s.days, flights: s.flights, stays: s.stays, expenses: s.expenses, budgetKRW: s.budgetKRW, routeCache: s.routeCache },
  };
  // 이미 올라간 사진은 건너뛴다
  const existing = new Set(
    ((await gh<{ name: string }[] | undefined>(token, `/contents/${PHOTO_DIR}?ref=${BRANCH}`)) ?? []).map((x) => x.name),
  );
  const photoIds = s.days.flatMap((d) => d.activities.flatMap((a) => (a.photos ?? []).map((p) => p.id)));
  const toUpload = photoIds.filter((id) => !existing.has(`${id}.jpg`));

  const blob = async (b64: string) =>
    (await gh<{ sha: string }>(token, "/git/blobs", { method: "POST", body: JSON.stringify({ content: b64, encoding: "base64" }) })).sha;

  const tree: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  let i = 0;
  for (const id of toUpload) {
    onStep?.(`사진 올리는 중 ${++i}/${toUpload.length}`);
    const b = await getPhoto(id).catch(() => undefined);
    if (!b) continue;
    tree.push({ path: `${PHOTO_DIR}/${id}.jpg`, mode: "100644", type: "blob", sha: await blob(toB64(new Uint8Array(await b.arrayBuffer()))) });
  }

  onStep?.("일정 올리는 중");
  tree.push({ path: DATA_PATH, mode: "100644", type: "blob", sha: await blob(toB64(enc.encode(JSON.stringify(file)))) });

  const ref = await gh<{ object: { sha: string } }>(token, `/git/ref/heads/${BRANCH}`);
  const head = await gh<{ tree: { sha: string } }>(token, `/git/commits/${ref.object.sha}`);
  const newTree = await gh<{ sha: string }>(token, "/git/trees", {
    method: "POST",
    body: JSON.stringify({ base_tree: head.tree.sha, tree }),
  });
  const commit = await gh<{ sha: string }>(token, "/git/commits", {
    method: "POST",
    body: JSON.stringify({
      message: `가족 공유 업데이트 (${new Date(file.version).toLocaleString("ko-KR")})`,
      tree: newTree.sha,
      parents: [ref.object.sha],
    }),
  });
  await gh(token, `/git/refs/heads/${BRANCH}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha }) });
  return file;
}
