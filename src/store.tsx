import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Activity, AppState, Place } from "./types";
import { loadState, saveState, clearState, clearPhotos } from "./lib/db";
import { buildSeed } from "./data/seed";
import { applyPrepaid } from "./data/prepaid";
import { dedupeExpenses } from "./lib/share";
import { defaultPeople } from "./data/checklist";

type SaveStatus = "idle" | "saving" | "saved" | "error";

interface Store {
  state: AppState;
  /** draft 를 직접 수정하는 방식. 내부에서 복사본을 만들어 넘기므로 원본은 안전하다. */
  update: (fn: (draft: AppState) => void) => void;
  replaceAll: (next: AppState) => void;
  resetToSeed: () => Promise<void>;
  saveStatus: SaveStatus;
  lastSavedAt?: number;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("StoreProvider missing");
  return s;
}

/** 저장된 데이터가 우리 형식인지 최소한으로 검사한다. */
export function isValidState(x: unknown): x is AppState {
  const s = x as AppState;
  return (
    !!s &&
    typeof s === "object" &&
    s.schema === 1 &&
    Array.isArray(s.days) &&
    s.days.every((d) => typeof d.date === "string" && Array.isArray(d.activities)) &&
    Array.isArray(s.expenses) &&
    Array.isArray(s.flights) &&
    Array.isArray(s.stays)
  );
}

function normalize(s: AppState): AppState {
  return {
    ...s,
    favoritePhraseIds: s.favoritePhraseIds ?? [],
    savedPhrases: s.savedPhrases ?? [],
    routeCache: s.routeCache ?? {},
    budgetKRW: s.budgetKRW ?? 0,
    checkPeople: s.checkPeople ?? defaultPeople(s.checklist),
    checklist: undefined,
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<number>();
  const timer = useRef<number | undefined>(undefined);
  const skipNextSave = useRef(true);

  useEffect(() => {
    let alive = true;
    loadState<AppState>()
      .then(async (saved) => {
        if (!alive) return;
        if (saved && isValidState(saved) && saved.seeded) {
          // 한 번만 도는 데이터 이관 (시트 사전 결제 경비 등). 바뀌면 자동 저장이 이어서 저장한다.
          const base = normalize(saved);
          const next = dedupeExpenses(applyPrepaid(base));
          if (next !== base) skipNextSave.current = false;
          setState(next);
        } else {
          if (saved && !isValidState(saved)) setLoadError("저장된 데이터가 손상되어 초기 일정으로 시작했어요.");
          // 최초 1회만 초기 데이터 등록. 이후에는 seeded 플래그 때문에 다시 실행되지 않는다.
          const seed = buildSeed();
          await saveState(seed);
          if (alive) setState(seed);
        }
      })
      .catch(() => alive && setState(buildSeed()));
    return () => {
      alive = false;
    };
  }, []);

  // 자동 저장: 350ms 디바운스, 변경이 계속 이어져도 최대 1초 안에는 저장한다
  const pendingSince = useRef<number | undefined>(undefined);
  const latest = useRef<AppState | null>(null);
  latest.current = state;
  useEffect(() => {
    if (!state) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    setSaveStatus("saving");
    window.clearTimeout(timer.current);
    pendingSince.current ??= Date.now();
    const wait = Math.max(0, Math.min(350, 1000 - (Date.now() - pendingSince.current)));
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      pendingSince.current = undefined;
      saveState(state)
        .then(() => {
          setSaveStatus("saved");
          setLastSavedAt(Date.now());
        })
        .catch(() => setSaveStatus("error"));
    }, wait);
  }, [state]);

  // 앱이 백그라운드로 가거나 탭을 닫을 때 대기 중인 저장을 즉시 실행
  useEffect(() => {
    const flush = () => {
      if (latest.current && timer.current) {
        window.clearTimeout(timer.current);
        timer.current = undefined;
        pendingSince.current = undefined;
        saveState(latest.current);
      }
    };
    const onVis = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const update = useCallback((fn: (draft: AppState) => void) => {
    setState((prev) => {
      if (!prev) return prev;
      const draft = structuredClone(prev);
      fn(draft);
      return draft;
    });
  }, []);

  const replaceAll = useCallback((next: AppState) => setState(normalize(next)), []);

  const resetToSeed = useCallback(async () => {
    await clearState();
    await clearPhotos().catch(() => undefined);
    const seed = buildSeed();
    await saveState(seed);
    skipNextSave.current = true;
    setState(seed);
  }, []);

  if (!state) {
    return (
      <div className="boot" role="status">
        여행 데이터를 불러오는 중…
      </div>
    );
  }

  return (
    <Ctx.Provider value={{ state, update, replaceAll, resetToSeed, saveStatus, lastSavedAt }}>
      {loadError && <div className="boot-error">{loadError}</div>}
      {children}
    </Ctx.Provider>
  );
}

// ---------- 선택자 ----------

/** 일정의 대표 장소: 후보가 있으면 선택된 후보, 없으면 일정 자체의 장소 */
export function repPlace(a: Activity): Place | undefined {
  if (a.candidates.length) {
    return a.candidates.find((c) => c.id === a.selectedCandidateId)?.place;
  }
  return a.place;
}

export const hasCoords = (p?: Place): p is Place & { lat: number; lng: number } =>
  !!p && typeof p.lat === "number" && typeof p.lng === "number";

export const placeKey = (p: Place & { lat: number; lng: number }) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

export function findActivity(state: AppState, id: string) {
  for (const d of state.days) {
    const i = d.activities.findIndex((a) => a.id === id);
    if (i >= 0) return { day: d, activity: d.activities[i], index: i };
  }
  return undefined;
}
