import { useEffect, useRef, useState } from "react";
import type { AppState } from "../types";
import { useStore } from "../store";
import { fetchShared, getPass, mergeShared, peekSharedVersion, setPass, syncPhotos, WrongPassError } from "../lib/share";
import { useToast } from "./ui";

export type SyncResult = "none" | "latest" | "updated" | "wrongpass" | "nopass" | "error";

/** 공유본을 확인해 새 버전이면 반영하고, 이 기기에 없는 사진을 받는다. */
export async function syncNow(
  getState: () => AppState,
  update: (fn: (d: AppState) => void) => void,
  pass = getPass(),
): Promise<{ result: SyncResult; photos: number }> {
  try {
    if (!pass) {
      const v = await peekSharedVersion();
      if (!v) return { result: "none", photos: 0 };
      return { result: v > (getState().sharedVersion ?? 0) ? "nopass" : "latest", photos: 0 };
    }
    const got = await fetchShared(pass);
    if (!got) return { result: "none", photos: 0 };
    let result: SyncResult = "latest";
    let next = getState();
    if (got.file.version > (next.sharedVersion ?? 0)) {
      next = mergeShared(next, got.file);
      const merged = next;
      update((d) => void Object.assign(d, merged));
      result = "updated";
    }
    const photos = await syncPhotos(next, got.key);
    return { result, photos };
  } catch (e) {
    return { result: e instanceof WrongPassError ? "wrongpass" : "error", photos: 0 };
  }
}

/** 앱을 열거나 다시 볼 때 자동으로 확인한다. 비밀번호가 필요하면 상단에 입력 배너를 띄운다. */
export function SharedSync() {
  const { state, update } = useStore();
  const toast = useToast();
  const ref = useRef(state);
  ref.current = state;
  const [ask, setAsk] = useState<"" | "nopass" | "wrongpass">("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (pass?: string) => {
    if (busy) return;
    setBusy(true);
    const r = await syncNow(() => ref.current, update, pass);
    setBusy(false);
    if (r.result === "nopass" || r.result === "wrongpass") {
      setAsk(r.result);
      if (pass) setPass("");
      return;
    }
    setAsk("");
    if (r.result === "updated") toast("가족 공유 일정이 최신으로 업데이트됐어요", "positive");
    else if (r.photos > 0) toast(`공유 사진 ${r.photos}장을 받았어요`, "positive");
  };

  useEffect(() => {
    run();
    const onVis = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ask) return null;
  return (
    <form
      className="pass-banner"
      onSubmit={(e) => {
        e.preventDefault();
        if (!input.trim()) return;
        setPass(input.trim());
        run(input.trim());
        setInput("");
      }}
    >
      <strong>{ask === "wrongpass" ? "비밀번호가 맞지 않아요" : "새 가족 일정이 있어요"}</strong>
      <span className="muted">eva에게 받은 가족 비밀번호를 한 번만 입력하면 자동으로 받아요.</span>
      <div className="inline-add">
        <input
          className="input"
          type="password"
          autoComplete="off"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="가족 비밀번호"
          aria-label="가족 비밀번호"
        />
        <button className="btn primary" type="submit" disabled={!input.trim() || busy}>
          {busy ? "확인 중…" : "확인"}
        </button>
      </div>
      <button className="btn text" type="button" onClick={() => setAsk("")}>
        나중에
      </button>
    </form>
  );
}
