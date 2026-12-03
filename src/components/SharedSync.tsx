import { useEffect } from "react";
import { useStore } from "../store";
import { fetchShared, mergeShared } from "../lib/share";
import { useToast } from "./ui";

/** 앱을 열거나 다시 볼 때 eva 가 올린 공유본을 확인해 새 버전이면 반영한다. */
export function SharedSync() {
  const { update } = useStore();
  const toast = useToast();
  useEffect(() => {
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const f = await fetchShared();
        if (!f) return;
        let applied = false;
        update((d) => {
          if (f.version > (d.sharedVersion ?? 0)) {
            Object.assign(d, mergeShared(d, f));
            applied = true;
          }
        });
        // update 는 다음 렌더에서 실행되므로 잠깐 뒤에 알린다
        setTimeout(() => applied && toast("가족 공유 일정이 최신으로 업데이트됐어요", "positive"), 50);
      } catch {
        /* 오프라인이거나 공유본이 아직 없음 */
      } finally {
        busy = false;
      }
    };
    check();
    const onVis = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [update, toast]);
  return null;
}
