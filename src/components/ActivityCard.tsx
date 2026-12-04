import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  IconChevronDownLine,
  IconChevronUpLine,
  IconChevronRightLine,
  IconHorizline3VerticalLine,
  IconMapLine,
  IconPlusLine,
} from "@karrotmarket/react-monochrome-icon";
import type { Activity, AppState, Candidate } from "../types";
import { hasCoords, repPlace, useStore } from "../store";
import { fmtTime, placeMapsUrl } from "../lib/format";
import { MAPS_KEY } from "../lib/routes";
import { useConfirm } from "./ui";

export function mutateActivity(draft: AppState, id: string, fn: (a: Activity) => void) {
  for (const d of draft.days) {
    const a = d.activities.find((x) => x.id === id);
    if (a) return fn(a);
  }
}

export function ActivityCard({
  activity,
  num,
  active,
  isFirst,
  isLast,
  onOpen,
  onFocus,
  onShowMap,
  onMove,
  onPreviewCandidate,
  onAddCandidate,
}: {
  activity: Activity;
  num: number;
  active: boolean;
  isFirst: boolean;
  isLast: boolean;
  onOpen: () => void;
  onFocus: () => void;
  onShowMap: () => void;
  onMove: (dir: -1 | 1) => void;
  onPreviewCandidate: (c: Candidate | undefined) => void;
  onAddCandidate: (replaceId?: string) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: activity.id,
  });
  const place = repPlace(activity);
  const located = hasCoords(place);
  const selected = activity.candidates.find((c) => c.id === activity.selectedCandidateId);
  const memoCount = activity.memo.trim() ? 1 : 0;
  const todo = activity.checklist.filter((c) => !c.done).length;

  return (
    <li
      ref={setNodeRef}
      id={`act-${activity.id}`}
      style={{ transform: CSS.Translate.toString(transform), transition, listStyle: "none" }}
    >
      <div
        className="card"
        data-active={active}
        data-dragging={isDragging}
        onClick={(e) => {
          // 카드 어디를 눌러도 반응: 처음 누르면 이 일정에 집중(지도 이동), 집중된 카드를 다시 누르면 상세 열기
          const t = e.target as HTMLElement;
          if (t.closest(".card-side, .cands, .add-cand, .card-actions, a, input, textarea")) return;
          if (active) onOpen();
          else onFocus();
        }}
      >
        <div className="num" data-located={located} aria-label={`${num}번 일정${located ? "" : ", 위치 없음"}`}>
          {num}
        </div>
        <div>
          <button type="button" className="card-main" aria-label={active ? `${activity.title} 상세 열기` : `${activity.title} 지도에서 보기`}>
            <p className="card-title">{activity.title}</p>
            <div className="card-meta">
              {(activity.start || activity.end) && (
                <span className="time">
                  {fmtTime(activity.start)}
                  {activity.end ? ` ~ ${fmtTime(activity.end)}` : activity.start ? " ~" : ""}
                </span>
              )}
              {place && <span>{selected ? `대표: ${place.name}` : place.name}</span>}
            </div>
            {activity.description && <div className="card-desc">{activity.description}</div>}
            <div className="tags">
              {place?.source === "auto" && <span className="tag warn">자동 검색 위치 · 확인 필요</span>}
              {place && !located && place.resolveFailed && <span className="tag warn">위치 못 찾음</span>}
              {memoCount > 0 && <span className="tag">메모 있음</span>}
              {(activity.photos?.length ?? 0) > 0 && <span className="tag">사진 {activity.photos!.length}</span>}
              {todo > 0 && <span className="tag">할 일 {todo}</span>}
              {activity.candidates.length > 0 && <span className="tag brand">후보 {activity.candidates.length}곳</span>}
            </div>
          </button>
          {active && (
            <div className="card-actions">
              <button className="btn ghost" type="button" onClick={onShowMap}>
                <IconMapLine /> 지도 보기
              </button>
              <button className="btn primary" type="button" onClick={onOpen}>
                상세 보기 <IconChevronRightLine />
              </button>
            </div>
          )}
          {activity.candidates.length > 0 && (
            <CandidateList activity={activity} onPreview={onPreviewCandidate} onAdd={onAddCandidate} />
          )}
        </div>
        <div className="card-side">
          <button
            ref={setActivatorNodeRef}
            className="handle"
            type="button"
            aria-label="끌어서 순서 바꾸기"
            {...attributes}
            {...listeners}
          >
            <IconHorizline3VerticalLine />
          </button>
          <button className="mini-btn" type="button" aria-label="위로" disabled={isFirst} onClick={() => onMove(-1)}>
            <IconChevronUpLine />
          </button>
          <button className="mini-btn" type="button" aria-label="아래로" disabled={isLast} onClick={() => onMove(1)}>
            <IconChevronDownLine />
          </button>
        </div>
      </div>
    </li>
  );
}

function CandidateList({
  activity,
  onPreview,
  onAdd,
}: {
  activity: Activity;
  onPreview: (c: Candidate | undefined) => void;
  onAdd: (replaceId?: string) => void;
}) {
  const { update } = useStore();
  const [openId, setOpenId] = useState<string>();
  const { confirm, dialog } = useConfirm();

  const toggle = (c: Candidate) => {
    const next = openId === c.id ? undefined : c.id;
    setOpenId(next);
    onPreview(next && hasCoords(c.place) ? c : undefined);
  };

  const move = (i: number, dir: -1 | 1) =>
    update((d) =>
      mutateActivity(d, activity.id, (a) => {
        const j = i + dir;
        if (j < 0 || j >= a.candidates.length) return;
        [a.candidates[i], a.candidates[j]] = [a.candidates[j], a.candidates[i]];
      }),
    );

  const remove = async (c: Candidate) => {
    if (!(await confirm("후보를 삭제할까요?", `"${c.place.name}" 후보와 메모가 삭제돼요.`))) return;
    update((d) =>
      mutateActivity(d, activity.id, (a) => {
        a.candidates = a.candidates.filter((x) => x.id !== c.id);
        if (a.selectedCandidateId === c.id) a.selectedCandidateId = a.candidates[0]?.id;
      }),
    );
    onPreview(undefined);
  };

  return (
    <>
      <ol className="cands" aria-label={`${activity.title} 후보 장소`}>
        {activity.candidates.map((c, i) => {
          const isSel = c.id === activity.selectedCandidateId;
          const open = openId === c.id;
          return (
            <li key={c.id} className="cand" data-selected={isSel}>
              <button type="button" className="cand-row" aria-expanded={open} onClick={() => toggle(c)}>
                <span className="cand-num">{i + 1}</span>
                <span className="cand-name">
                  {c.place.name}
                  {(c.description || c.place.address) && (
                    <span className="cand-sub">{c.description || c.place.address}</span>
                  )}
                </span>
                {isSel ? <span className="cand-badge">선택됨</span> : <span />}
              </button>
              {open && (
                <div className="cand-detail">
                  {c.place.address && <div>{c.place.address}</div>}
                  {!hasCoords(c.place) && (
                    <div className="hint">
                      {!c.place.query
                        ? "지도 위치가 없는 후보예요."
                        : !MAPS_KEY
                          ? "API 키가 없어 위치를 아직 찾지 않았어요."
                          : c.place.resolveFailed
                            ? "자동 검색으로 위치를 찾지 못했어요. 장소 변경으로 직접 골라 주세요."
                            : "위치를 찾는 중이에요."}
                    </div>
                  )}
                  {c.place.source === "auto" && (
                    <div className="hint">
                      이름으로 자동 검색한 위치예요. 지도에서 확인해 주세요.{" "}
                      <button
                        className="btn text"
                        type="button"
                        style={{ minHeight: 0, padding: 0 }}
                        onClick={() =>
                          update((d) =>
                            mutateActivity(d, activity.id, (a) => {
                              const t = a.candidates.find((x) => x.id === c.id);
                              if (t) t.place.source = "confirmed";
                            }),
                          )
                        }
                      >
                        위치가 맞아요
                      </button>
                    </div>
                  )}
                  <label className="field">
                    <span>후보 메모</span>
                    <textarea
                      className="textarea"
                      style={{ minHeight: 64 }}
                      value={c.memo}
                      placeholder="꼭 먹을 메뉴, 영업시간 등"
                      onChange={(e) =>
                        update((d) =>
                          mutateActivity(d, activity.id, (a) => {
                            const t = a.candidates.find((x) => x.id === c.id);
                            if (t) t.memo = e.target.value;
                          }),
                        )
                      }
                    />
                  </label>
                  <div className="cand-actions">
                    {!isSel && (
                      <button
                        className="btn primary"
                        type="button"
                        onClick={() =>
                          update((d) => mutateActivity(d, activity.id, (a) => void (a.selectedCandidateId = c.id)))
                        }
                      >
                        대표 장소로 선택
                      </button>
                    )}
                    {(hasCoords(c.place) || c.place.query) && (
                      <a className="btn ghost" href={placeMapsUrl(c.place)} target="_blank" rel="noreferrer">
                        Google 지도
                      </a>
                    )}
                    <button className="btn ghost" type="button" onClick={() => onAdd(c.id)}>
                      장소 변경
                    </button>
                    <button className="btn ghost" type="button" disabled={i === 0} onClick={() => move(i, -1)}>
                      위로
                    </button>
                    <button
                      className="btn ghost"
                      type="button"
                      disabled={i === activity.candidates.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      아래로
                    </button>
                    <button className="btn danger" type="button" onClick={() => remove(c)}>
                      삭제
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <button className="btn text add-cand" type="button" onClick={() => onAdd()}>
        <IconPlusLine /> 후보 추가
      </button>
      {dialog}
    </>
  );
}
