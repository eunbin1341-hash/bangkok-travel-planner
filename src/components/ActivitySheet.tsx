import { useState } from "react";
import { IconPlusLine, IconTrashcanLine } from "@karrotmarket/react-monochrome-icon";
import { Checkbox } from "seed-design/ui/checkbox";
import { findActivity, hasCoords, repPlace, useStore } from "../store";
import { fmtDate, fmtKRW, fmtMinutes, minutesBetween, placeMapsUrl } from "../lib/format";
import { uid } from "../lib/id";
import { MAPS_KEY } from "../lib/routes";
import { mutateActivity } from "./ActivityCard";
import { catLabel, type ExpenseDraft } from "./ExpenseSheet";
import { Sheet, useConfirm, useToast } from "./ui";
import { PhotoSection } from "./Photos";
import { TimeField } from "./TimeField";
import { deletePhoto } from "../lib/db";

export function ActivitySheet({
  activityId,
  num,
  onClose,
  onChangePlace,
  onAddCandidate,
  onAddExpense,
  onMoveDay,
}: {
  activityId?: string;
  num: number;
  onClose: () => void;
  onChangePlace: (id: string) => void;
  onAddCandidate: (id: string) => void;
  onAddExpense: (d: ExpenseDraft) => void;
  onMoveDay: (activityId: string, dayId: string) => void;
}) {
  const { state, update, saveStatus } = useStore();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [newTodo, setNewTodo] = useState("");
  const found = activityId ? findActivity(state, activityId) : undefined;
  const a = found?.activity;
  const place = a ? repPlace(a) : undefined;
  const expenses = a ? state.expenses.filter((e) => e.activityId === a.id) : [];
  const stay = a ? minutesBetween(a.start, a.end) : undefined;

  // 같은 장소(placeId)가 들어간 모든 일정, 후보에 한 번에 반영한다 (예: 호텔이 여러 일정에 나옴)
  const confirmPlace = (p: NonNullable<typeof place>) => {
    let count = 0;
    update((d) => {
      for (const day of d.days)
        for (const x of day.activities)
          for (const t of [x.place, ...x.candidates.map((c) => c.place)])
            if (t && t.source === "auto" && t.placeId && t.placeId === p.placeId) {
              t.source = "confirmed";
              count++;
            }
    });
    toast(count > 1 ? `같은 장소 ${count}곳을 확인했어요` : "위치를 확인했어요", "positive");
  };

  const set = (fn: (x: NonNullable<typeof a>) => void) => a && update((d) => mutateActivity(d, a.id, fn));

  const remove = async () => {
    if (!a) return;
    if (!(await confirm("일정을 삭제할까요?", `"${a.title}"과 메모, 체크리스트, 후보 장소가 함께 삭제돼요.`))) return;
    (a.photos ?? []).forEach((p) => deletePhoto(p.id).catch(() => undefined));
    update((d) => {
      for (const day of d.days) day.activities = day.activities.filter((x) => x.id !== a.id);
      d.expenses.forEach((e) => {
        if (e.activityId === a.id) e.activityId = undefined;
      });
    });
    toast("일정을 삭제했어요");
    onClose();
  };

  return (
    <>
      <Sheet open={!!a} onClose={onClose} title={a ? `${num}. ${a.title}` : ""} description={found ? fmtDate(found.day.date) : ""}>
        {a && (
          <div className="sheet-body">
            <section className="section">
              <h3>장소</h3>
              {place ? (
                <dl className="kv">
                  <dt>장소명</dt>
                  <dd>
                    {place.name}
                    {place.googleName && place.googleName !== place.name && (
                      <div className="hint">Google 검색 결과: {place.googleName}</div>
                    )}
                  </dd>
                  {place.address && (
                    <>
                      <dt>주소</dt>
                      <dd>{place.address}</dd>
                    </>
                  )}
                  <dt>위치</dt>
                  <dd>
                    {hasCoords(place) ? (
                      <>
                        {place.source === "link" && "Google 지도 링크로 확인한 위치"}
                        {place.source === "picked" && "장소 검색에서 고른 위치"}
                        {place.source === "confirmed" && "확인한 위치"}
                        {place.source === "auto" && (
                          <>
                            <span className="tag warn">이름으로 자동 검색한 위치 · 확인 필요</span>
                            <div className="cand-actions" style={{ marginTop: 8 }}>
                              <button className="btn" type="button" onClick={() => confirmPlace(place)}>
                                위치가 맞아요
                              </button>
                              <button className="btn ghost" type="button" onClick={() => onChangePlace(a.id)}>
                                다른 곳이에요
                              </button>
                            </div>
                          </>
                        )}
                      </>
                    ) : place.resolveFailed ? (
                      "자동 검색으로 위치를 찾지 못했어요"
                    ) : place.query ? (
                      MAPS_KEY ? "위치를 찾는 중이에요" : "API 키가 없어 아직 위치를 찾지 않았어요"
                    ) : (
                      "위치 정보 없음"
                    )}
                  </dd>
                  {place.website && (
                    <>
                      <dt>웹사이트</dt>
                      <dd>
                        <a href={place.website} target="_blank" rel="noreferrer">
                          {place.website.replace(/^https?:\/\//, "").slice(0, 40)}
                        </a>
                      </dd>
                    </>
                  )}
                </dl>
              ) : (
                <p className="muted">아직 장소가 없어요.</p>
              )}
              <div className="cand-actions" style={{ marginTop: 10 }}>
                {place && (
                  <a className="btn ghost" href={placeMapsUrl(place)} target="_blank" rel="noreferrer">
                    Google 지도에서 보기
                  </a>
                )}
                {a.candidates.length === 0 && (
                  <button className="btn ghost" type="button" onClick={() => onChangePlace(a.id)}>
                    {place ? "장소 변경" : "장소 추가"}
                  </button>
                )}
                <button className="btn ghost" type="button" onClick={() => onAddCandidate(a.id)}>
                  후보 장소 추가
                </button>
              </div>
              {a.candidates.length > 0 && (
                <p className="hint">후보 장소가 있는 일정이에요. 대표 장소는 카드의 후보 목록에서 바꿀 수 있어요.</p>
              )}
              {a.links.length > 0 && (
                <div className="linklist" style={{ marginTop: 10 }}>
                  {a.links.map((l) => (
                    <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
                      {l.label}
                    </a>
                  ))}
                </div>
              )}
            </section>

            <section className="section">
              <h3>일정</h3>
              <div className="edit-grid">
                <label className="field">
                  <span>일정명</span>
                  <input className="input" value={a.title} onChange={(e) => set((x) => void (x.title = e.target.value))} />
                </label>
                <TimeField label="시작" value={a.start} onChange={(v) => set((x) => void (x.start = v))} />
                <TimeField label="종료" value={a.end} onChange={(v) => set((x) => void (x.end = v))} />
                <label className="field">
                  <span>날짜 (바꾸면 그 날짜로 옮겨져요)</span>
                  <select
                    className="select"
                    value={found?.day.id ?? ""}
                    onChange={(e) => e.target.value !== found?.day.id && onMoveDay(a.id, e.target.value)}
                  >
                    {state.days.map((d, i) => (
                      <option key={d.id} value={d.id}>
                        Day {i + 1}, {fmtDate(d.date)}
                      </option>
                    ))}
                  </select>
                </label>
                <dl className="kv">
                  <dt>일정 순번</dt>
                  <dd>{num}번째</dd>
                  <dt>예상 체류</dt>
                  <dd>{stay != null ? fmtMinutes(stay) : "시작/종료 시간을 넣으면 계산돼요"}</dd>
                </dl>
                <label className="field">
                  <span>간단한 설명</span>
                  <input
                    className="input"
                    value={a.description}
                    onChange={(e) => set((x) => void (x.description = e.target.value))}
                  />
                </label>
              </div>
            </section>

            <section className="section">
              <h3>메모</h3>
              <textarea
                className="textarea"
                value={a.memo}
                placeholder="꼭 먹어야 하는 메뉴, 예약번호, 가족에게 전달할 정보, 방문 후기…"
                onChange={(e) => set((x) => void (x.memo = e.target.value))}
              />
              <div className="autosave" aria-live="polite">
                {saveStatus === "saving" ? "저장 중…" : saveStatus === "error" ? "저장 실패" : "자동 저장돼요"}
              </div>
            </section>

            <PhotoSection photos={a.photos ?? []} onChange={(next) => set((x) => void (x.photos = next))} />

            <section className="section">
              <h3>체크리스트</h3>
              {a.checklist.length === 0 && <p className="muted">예약 확인, 티켓 구매, 준비물 등을 추가해 보세요.</p>}
              {a.checklist.map((c) => (
                <div key={c.id} className="check-row">
                  <div className="grow">
                    <Checkbox
                      label={c.text}
                      checked={c.done}
                      onCheckedChange={(v) =>
                        set((x) => {
                          const t = x.checklist.find((y) => y.id === c.id);
                          if (t) t.done = !!v;
                        })
                      }
                    />
                  </div>
                  <button
                    className="mini-btn"
                    type="button"
                    aria-label={`${c.text} 삭제`}
                    onClick={() => set((x) => void (x.checklist = x.checklist.filter((y) => y.id !== c.id)))}
                  >
                    <IconTrashcanLine />
                  </button>
                </div>
              ))}
              <form
                className="inline-add"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTodo.trim()) return;
                  set((x) => void x.checklist.push({ id: uid(), text: newTodo.trim(), done: false }));
                  setNewTodo("");
                }}
              >
                <input className="input" value={newTodo} onChange={(e) => setNewTodo(e.target.value)} placeholder="할 일 추가" />
                <button className="btn" type="submit" disabled={!newTodo.trim()}>
                  <IconPlusLine /> 추가
                </button>
              </form>
              <div className="chips" style={{ marginTop: 8 }}>
                {["예약 확인", "티켓 구매", "준비물 챙기기"].map((t) => (
                  <button
                    key={t}
                    className="chip"
                    type="button"
                    onClick={() => set((x) => void x.checklist.push({ id: uid(), text: t, done: false }))}
                  >
                    + {t}
                  </button>
                ))}
              </div>
            </section>

            <section className="section">
              <h3>이 장소의 지출</h3>
              {expenses.length === 0 ? (
                <p className="muted">연결된 지출이 없어요.</p>
              ) : (
                <div>
                  {expenses.map((e) => (
                    <button key={e.id} className="exp" type="button" onClick={() => onAddExpense({ editId: e.id })}>
                      <span className="w">{e.where}</span>
                      <span className="a">{fmtKRW(e.krw)}</span>
                      <span className="s">
                        {catLabel(e.category)} · {e.currency === "THB" ? `฿${e.amount}` : fmtKRW(e.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <button
                className="btn"
                type="button"
                style={{ marginTop: 8 }}
                onClick={() =>
                  found && onAddExpense({ date: found.day.date, where: place?.name ?? a.title, activityId: a.id })
                }
              >
                <IconPlusLine /> 지출 등록
              </button>
            </section>

            <button className="btn danger" type="button" onClick={remove}>
              <IconTrashcanLine /> 일정 삭제
            </button>
          </div>
        )}
      </Sheet>
      {dialog}
    </>
  );
}
