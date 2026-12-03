import { useEffect, useRef } from "react";
import type { AppState } from "../types";
import { useStore } from "../store";
import { fetchShared, mergeShared, syncPhotos } from "../lib/share";
import { useToast } from "./ui";

export type SyncResult = "none" | "latest" | "updated" | "error";

/** 공유본을 확인해 새 버전이면 반영하고, 이 기기에 없는 사진을 받는다. */
export async function syncNow(
  getState: () => AppState,
  update: (fn: (d: AppState) => void) => void,
): Promise<{ result: SyncResult; photos: number }> {
  try {
    const f = await fetchShared();
    if (!f) return { result: "none", photos: 0 };
    let result: SyncResult = "latest";
    let next = getState();
    if (f.version > (next.sharedVersion ?? 0)) {
      next = mergeShared(next, f);
      const merged = next;
      update((d) => void Object.assign(d, merged));
      result = "updated";
    }
    return { result, photos: await syncPhotos(next) };
  } catch {
    return { result: "error", photos: 0 };
  }
}

/** 앱을 열거나 다시 볼 때 자동으로 확인한다. */
export function SharedSync() {
  const { state, update } = useStore();
  const toastFn = useToast();
  const toast = useRef(toastFn);
  toast.current = toastFn;
  const ref = useRef(state);
  ref.current = state;
  const busy = useRef(false);

  useEffect(() => {
    const run = async () => {
      if (busy.current) return;
      busy.current = true;
      const r = await syncNow(() => ref.current, update);
      busy.current = false;
      if (r.result === "updated") toast.current("가족 공유 일정이 최신으로 업데이트됐어요", "positive");
      else if (r.photos > 0) toast.current(`공유 사진 ${r.photos}장을 받았어요`, "positive");
    };
    run();
    const onVis = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
