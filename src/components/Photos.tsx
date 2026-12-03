import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconPlusLine, IconTrashcanLine, IconXmarkLine } from "@karrotmarket/react-monochrome-icon";
import type { PhotoRef } from "../types";
import { deletePhoto, getPhoto, putPhoto } from "../lib/db";
import { uid } from "../lib/id";
import { useConfirm, useToast } from "./ui";

const MAX_SIDE = 1600;

/** 폰 사진(수 MB)을 긴 변 1600px JPEG 로 줄여 저장 공간을 아낀다. */
async function compress(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("이미지 변환 실패"))), "image/jpeg", 0.82),
  );
}

function usePhotoUrls(ids: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const made = useRef<Record<string, string>>({});
  const key = ids.join(",");
  useEffect(() => {
    let alive = true;
    (async () => {
      for (const id of ids) {
        if (made.current[id]) continue;
        const blob = await getPhoto(id).catch(() => undefined);
        if (!alive || !blob) continue;
        made.current[id] = URL.createObjectURL(blob);
        setUrls({ ...made.current });
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(
    () => () => {
      Object.values(made.current).forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );
  return urls;
}

export function PhotoSection({ photos, onChange }: { photos: PhotoRef[]; onChange: (next: PhotoRef[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [viewId, setViewId] = useState<string>();
  const urls = usePhotoUrls(photos.map((p) => p.id));
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const add = async (files: FileList) => {
    setBusy(true);
    const added: PhotoRef[] = [];
    let failed = 0;
    for (const f of Array.from(files)) {
      try {
        const id = uid();
        await putPhoto(id, await compress(f));
        added.push({ id, createdAt: Date.now() });
      } catch {
        failed++;
      }
    }
    if (added.length) onChange([...photos, ...added]);
    setBusy(false);
    if (failed) toast(`사진 ${failed}장을 저장하지 못했어요`, "critical");
    else toast(`사진 ${added.length}장을 추가했어요`, "positive");
  };

  const remove = async (id: string) => {
    if (!(await confirm("사진을 삭제할까요?", "이 기기에서 사진이 삭제돼요."))) return;
    await deletePhoto(id).catch(() => undefined);
    onChange(photos.filter((p) => p.id !== id));
    setViewId(undefined);
  };

  return (
    <section className="section">
      <h3>사진</h3>
      <div className="photo-grid">
        {photos.map((p) => (
          <button key={p.id} type="button" className="photo-thumb" onClick={() => setViewId(p.id)} aria-label="사진 크게 보기">
            {urls[p.id] ? <img src={urls[p.id]} alt="" /> : <span className="muted">…</span>}
          </button>
        ))}
        <button type="button" className="photo-add" onClick={() => input.current?.click()} disabled={busy}>
          <IconPlusLine />
          <span>{busy ? "저장 중…" : "사진 추가"}</span>
        </button>
      </div>
      <p className="hint">메뉴판, 예약 확인 화면, 방문 사진 등을 남겨 두세요. 사진은 이 기기에만 저장되고, JSON 백업에 함께 들어가요.</p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) add(e.target.files);
          e.target.value = "";
        }}
      />
      {viewId &&
        createPortal(
        <div className="photo-viewer" role="dialog" aria-modal="true" aria-label="사진 보기" onClick={() => setViewId(undefined)}>
          {urls[viewId] && <img src={urls[viewId]} alt="" onClick={(e) => e.stopPropagation()} />}
          <div className="photo-viewer-bar">
            <button type="button" className="icon-btn" aria-label="닫기" onClick={() => setViewId(undefined)}>
              <IconXmarkLine />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="사진 삭제"
              onClick={(e) => {
                e.stopPropagation();
                remove(viewId);
              }}
            >
              <IconTrashcanLine />
            </button>
          </div>
        </div>,
          document.body,
        )}
      {dialog}
    </section>
  );
}
