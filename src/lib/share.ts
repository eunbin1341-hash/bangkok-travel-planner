// 가족 공유: eva 가 GitHub 레포에 암호화한 공유본(public/shared.json)과 사진(public/p/<id>.bin)을 올리면
// Pages 가 다시 배포되고(1~2분), 가족 폰은 앱을 열 때 받아서 가족 비밀번호로 풀어 반영한다.
// 레포가 공개라서 내용은 전부 AES-GCM 으로 암호화한다. 비밀번호는 각 기기에만 저장된다.
import type { AppState } from "../types";
import { getPhoto, putPhoto } from "./db";

export const REPO = "eunbin1341-hash/bangkok-travel-planner";
const BRANCH = "main";
const DATA_PATH = "public/shared.json";
const PHOTO_DIR = "public/p";
const TOKEN_KEY = "btp-gh-token";
const PASS_KEY = "btp-family-pass";
const ITER = 310_000;

export type SharedData = Pick<AppState, "trip" | "days" | "flights" | "stays" | "expenses" | "budgetKRW" | "routeCache">;
export interface SharedFile {
  version: number;
  data: SharedData;
}
interface Envelope {
  format: "btp-enc-1";
  version: number;
  salt: string;
  iv: string;
  ct: string;
}

export const getToken = () => localStorage.getItem(TOKEN_KEY) ?? "";
export const setToken = (t: string) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));
export const getPass = () => localStorage.getItem(PASS_KEY) ?? "";
export const setPass = (p: string) => (p ? localStorage.setItem(PASS_KEY, p) : localStorage.removeItem(PASS_KEY));

export class WrongPassError extends Error {
  constructor() {
    super("가족 비밀번호가 맞지 않아요.");
  }
}

// ---------- 암호화 ----------
const enc = new TextEncoder();
const toB64 = (u: Uint8Array) => {
  let bin = "";
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(bin);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: ITER },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
async function seal(key: CryptoKey, plain: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain as BufferSource));
  return { iv, ct };
}
async function open(key: CryptoKey, iv: Uint8Array, ct: Uint8Array) {
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, ct as BufferSource));
  } catch {
    throw new WrongPassError();
  }
}

// ---------- 받기 ----------
const base = () => import.meta.env.BASE_URL;

/** 공유본을 받아 푼다. 아직 없으면 undefined. 비밀번호가 틀리면 WrongPassError. 키는 사진 풀 때 다시 쓴다. */
export async function fetchShared(pass: string): Promise<{ file: SharedFile; key: CryptoKey } | undefined> {
  const res = await fetch(`${base()}shared.json?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) return undefined;
  let env: Envelope;
  try {
    env = (await res.json()) as Envelope;
  } catch {
    return undefined;
  }
  if (env?.format !== "btp-enc-1") return undefined;
  const key = await deriveKey(pass, fromB64(env.salt));
  const plain = await open(key, fromB64(env.iv), fromB64(env.ct));
  const data = JSON.parse(new TextDecoder().decode(plain)) as SharedData;
  return { file: { version: env.version, data }, key };
}

/** 공유본 버전만 확인 (비밀번호 없이). */
export async function peekSharedVersion(): Promise<number | undefined> {
  try {
    const res = await fetch(`${base()}shared.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return undefined;
    const env = (await res.json()) as Envelope;
    return env?.format === "btp-enc-1" ? env.version : undefined;
  } catch {
    return undefined;
  }
}

/** 이 기기에 없는 사진을 내려받아 풀어서 저장한다. 받은 장수를 돌려준다. */
export async function syncPhotos(state: AppState, key: CryptoKey): Promise<number> {
  const ids = state.days.flatMap((d) => d.activities.flatMap((a) => (a.photos ?? []).map((p) => p.id)));
  let n = 0;
  for (const id of ids) {
    if (await getPhoto(id).catch(() => undefined)) continue;
    try {
      const res = await fetch(`${base()}p/${id}.bin`, { cache: "force-cache" });
      if (!res.ok) continue;
      const buf = new Uint8Array(await res.arrayBuffer());
      const plain = await open(key, buf.subarray(0, 12), buf.subarray(12));
      await putPhoto(id, new Blob([plain as BlobPart], { type: "image/jpeg" }));
      n++;
    } catch {
      /* 다음 확인 때 다시 시도 */
    }
  }
  return n;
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
  const mine = local.expenses.filter((e) => !sharedIds.has(e.id) && !prevIds.has(e.id));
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
  if (res.status === 401) throw new Error("GitHub 토큰이 올바르지 않거나 만료됐어요.");
  if (res.status === 403) throw new Error("토큰 권한이 부족해요. Contents 읽기/쓰기를 확인해 주세요.");
  if (!res.ok && res.status !== 404) throw new Error(`GitHub 요청 실패 (${res.status})`);
  return (res.status === 404 ? undefined : await res.json()) as T;
}

/** 공유본과 새 사진을 암호화해 한 번에 커밋한다. 진행 상황을 onStep 으로 알린다. */
export async function publishShared(
  s: AppState,
  token: string,
  pass: string,
  onStep?: (msg: string) => void,
): Promise<SharedFile> {
  const file: SharedFile = {
    version: Date.now(),
    data: { trip: s.trip, days: s.days, flights: s.flights, stays: s.stays, expenses: s.expenses, budgetKRW: s.budgetKRW, routeCache: s.routeCache },
  };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(pass, salt);

  // 이미 올라간 사진은 건너뛴다
  const existing = new Set(
    ((await gh<{ name: string }[] | undefined>(token, `/contents/${PHOTO_DIR}?ref=${BRANCH}`)) ?? []).map((x) => x.name),
  );
  const photoIds = s.days.flatMap((d) => d.activities.flatMap((a) => (a.photos ?? []).map((p) => p.id)));
  const toUpload = photoIds.filter((id) => !existing.has(`${id}.bin`));

  const blob = async (b64: string) =>
    (await gh<{ sha: string }>(token, "/git/blobs", { method: "POST", body: JSON.stringify({ content: b64, encoding: "base64" }) })).sha;

  const tree: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  let i = 0;
  for (const id of toUpload) {
    onStep?.(`사진 올리는 중 ${++i}/${toUpload.length}`);
    const b = await getPhoto(id).catch(() => undefined);
    if (!b) continue;
    const { iv, ct } = await seal(key, new Uint8Array(await b.arrayBuffer()));
    const packed = new Uint8Array(12 + ct.length);
    packed.set(iv);
    packed.set(ct, 12);
    tree.push({ path: `${PHOTO_DIR}/${id}.bin`, mode: "100644", type: "blob", sha: await blob(toB64(packed)) });
  }

  onStep?.("일정 올리는 중");
  const { iv, ct } = await seal(key, enc.encode(JSON.stringify(file.data)));
  const envlp: Envelope = { format: "btp-enc-1", version: file.version, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
  tree.push({ path: DATA_PATH, mode: "100644", type: "blob", sha: await blob(toB64(enc.encode(JSON.stringify(envlp)))) });

  const ref = await gh<{ object: { sha: string } }>(token, `/git/ref/heads/${BRANCH}`);
  const head = await gh<{ tree: { sha: string } }>(token, `/git/commits/${ref.object.sha}`);
  const newTree = await gh<{ sha: string }>(token, "/git/trees", {
    method: "POST",
    body: JSON.stringify({ base_tree: head.tree.sha, tree }),
  });
  const commit = await gh<{ sha: string }>(token, "/git/commits", {
    method: "POST",
    body: JSON.stringify({
      message: `가족 공유 업데이트 (${new Date(file.version).toLocaleString("ko-KR")}, 암호화됨)`,
      tree: newTree.sha,
      parents: [ref.object.sha],
    }),
  });
  await gh(token, `/git/refs/heads/${BRANCH}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha }) });
  return file;
}
