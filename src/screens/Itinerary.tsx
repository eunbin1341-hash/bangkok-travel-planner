import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { IconDocumentLine, IconMapLine, IconPlusLine } from "@karrotmarket/react-monochrome-icon";
import type { Activity, Candidate, Place, TravelMode } from "../types";
import { hasCoords, placeKey, repPlace, useStore } from "../store";
import { directionsUrl, fmtDistance, fmtDuration, parseYmd } from "../lib/format";
import { computeLeg, decodePolyline, MAPS_KEY } from "../lib/routes";
import { uid } from "../lib/id";
import { MapView, type MapLeg, type MapPoint, type MapPreview } from "../components/MapView";
import { ActivityCard, mutateActivity } from "../components/ActivityCard";
import { ActivitySheet } from "../components/ActivitySheet";
import { PlaceSearchSheet, useAutoResolve } from "../components/places";
import { ExpenseSheet, type ExpenseDraft } from "../components/ExpenseSheet";
import { useConfirm, useToast } from "../components/ui";

type PickTarget =
  | { mode: "new" }
  | { mode: "place"; activityId: string }
  | { mode: "cand"; activityId: string; replaceId?: string };

const MODES: { id: TravelMode; label: string }[] = [
  { id: "WALK", label: "도보" },
  { id: "TRANSIT", label: "대중교통" },
  { id: "DRIVE", label: "자동차" },
];

interface LegInfo {
  toId: string;
  from: Place & { lat: number; lng: number };
  to: Place & { lat: number; lng: number };
  mode: TravelMode;
  key: string;
}

export function Itinerary({ onOpenInfo }: { onOpenInfo: () => void }) {
  const { state, update, saveStatus } = useStore();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [dayId, setDayId] = useState(() => {
    // 여행 중이면 오늘 날짜, 아니면 1일차
    const today = new Date();
    const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    return (state.days.find((d) => d.date === ymd) ?? state.days[0]).id;
  });
  const [activeId, setActiveId] = useState<string>();
  const [sheetId, setSheetId] = useState<string>();
  const [preview, setPreview] = useState<MapPreview>();
  const [pick, setPick] = useState<PickTarget | null>(null);
  const [expenseDraft, setExpenseDraft] = useState<ExpenseDraft | null>(null);
  const [mapOpen, setMapOpen] = useState(true);
  const [routeErr, setRouteErr] = useState<Record<string, string>>({});
  const inflight = useRef(new Set<string>());

  const day = state.days.find((d) => d.id === dayId) ?? state.days[0];
  const acts = day.activities;

  useAutoResolve(state, day.id, update);

  // ----- 지도 데이터 -----
  const { points, legs, unlocated } = useMemo(() => {
    const points: MapPoint[] = [];
    const legs: LegInfo[] = [];
    let prev: (Place & { lat: number; lng: number }) | undefined;
    let unlocated = 0;
    acts.forEach((a, i) => {
      const p = repPlace(a);
      if (!hasCoords(p)) {
        if (p) unlocated++;
        return;
      }
      points.push({ id: a.id, num: i + 1, lat: p.lat, lng: p.lng, title: a.title });
      if (prev && placeKey(prev) !== placeKey(p)) {
        legs.push({ toId: a.id, from: prev, to: p, mode: a.travelMode, key: `${placeKey(prev)}|${placeKey(p)}|${a.travelMode}` });
      }
      prev = p;
    });
    return { points, legs, unlocated };
  }, [acts]);

  const mapLegs: MapLeg[] = useMemo(
    () =>
      legs.map((l) => {
        const cached = state.routeCache[l.key];
        return cached?.polyline
          ? { key: l.key, path: decodePolyline(cached.polyline), routed: true }
          : { key: l.key, path: [l.from, l.to], routed: false };
      }),
    [legs, state.routeCache],
  );

  // ----- 경로 계산 (구간별, 캐시) -----
  useEffect(() => {
    if (!MAPS_KEY) return;
    for (const l of legs) {
      if (state.routeCache[l.key] || inflight.current.has(l.key) || routeErr[l.key]) continue;
      inflight.current.add(l.key);
      computeLeg(l.from, l.to, l.mode)
        .then((leg) => update((d) => void (d.routeCache[l.key] = leg)))
        .catch((e: Error) => setRouteErr((r) => ({ ...r, [l.key]: e.message })))
        .finally(() => inflight.current.delete(l.key));
    }
  }, [legs, state.routeCache, routeErr, update]);

  const legByTo = new Map(legs.map((l) => [l.toId, l]));

  // ----- 정렬 -----
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const reorder = (from: number, to: number) =>
    update((d) => {
      const dd = d.days.find((x) => x.id === day.id)!;
      dd.activities = arrayMove(dd.activities, from, to);
    });
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = acts.findIndex((a) => a.id === e.active.id);
    const to = acts.findIndex((a) => a.id === e.over!.id);
    reorder(from, to);
  };

  const select = (id: string) => {
    setActiveId(id);
    setPreview(undefined);
    document.getElementById(`act-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const scrollRef = useRef<HTMLDivElement>(null);
  const focusCard = (a: Activity) => {
    setActiveId(a.id);
    setPreview(undefined);
  };
  const showOnMap = (a: Activity) => {
    focusCard(a);
    setMapOpen(true);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  // 다른 날짜로 옮기기: 시작 시간이 있으면 그 날 시간 순서에 맞춰 끼우고, 없으면 맨 뒤에 둔다
  const moveToDay = (activityId: string, targetDayId: string) => {
    const targetIdx = state.days.findIndex((d) => d.id === targetDayId);
    update((d) => {
      const from = d.days.find((x) => x.activities.some((a) => a.id === activityId));
      const to = d.days.find((x) => x.id === targetDayId);
      if (!from || !to || from === to) return;
      const a = from.activities.find((x) => x.id === activityId)!;
      from.activities = from.activities.filter((x) => x.id !== activityId);
      const at = a.start ? to.activities.findIndex((x) => x.start && x.start > a.start) : -1;
      if (at >= 0) to.activities.splice(at, 0, a);
      else to.activities.push(a);
      for (const e of d.expenses) if (e.activityId === activityId && !e.prep) e.date = to.date;
    });
    setSheetId(undefined);
    setDayId(targetDayId);
    setActiveId(activityId);
    const p = parseYmd(state.days[targetIdx].date);
    toast(`Day ${targetIdx + 1} (${p.md} ${p.dow})로 옮겼어요`, "positive");
    setTimeout(() => document.getElementById(`act-${activityId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
  };

  const openCard = (a: Activity) => {
    setActiveId(a.id);
    setPreview(undefined);
    setSheetId(a.id);
  };

  const previewCandidate = (c: Candidate | undefined) =>
    setPreview(c && hasCoords(c.place) ? { lat: c.place.lat, lng: c.place.lng, name: c.place.name } : undefined);

  // ----- 장소 선택 결과 처리 -----
  const onPick = (place: Place) => {
    if (!pick) return;
    if (pick.mode === "new") {
      const a: Activity = {
        id: uid(),
        title: place.name,
        start: "",
        end: "",
        description: "",
        memo: "",
        place,
        candidates: [],
        travelMode: "DRIVE",
        checklist: [],
        links: [],
      };
      update((d) => void d.days.find((x) => x.id === day.id)!.activities.push(a));
      setActiveId(a.id);
      toast(`${parseYmd(day.date).md} 일정에 추가했어요`, "positive");
      setTimeout(() => document.getElementById(`act-${a.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    } else if (pick.mode === "place") {
      // 후보가 있는 일정은 지금 대표로 보이는 후보의 장소를 바꾼다
      update((d) =>
        mutateActivity(d, pick.activityId, (a) => {
          const sel = a.candidates.find((c) => c.id === a.selectedCandidateId) ?? a.candidates[0];
          if (sel) {
            sel.place = place;
            a.selectedCandidateId = sel.id;
          } else a.place = place;
        }),
      );
      toast("장소를 바꿨어요", "positive");
    } else {
      update((d) =>
        mutateActivity(d, pick.activityId, (a) => {
          if (pick.replaceId) {
            const c = a.candidates.find((x) => x.id === pick.replaceId);
            if (c) c.place = place;
            return;
          }
          // 후보가 없던 일정이면 기존 장소를 1번 후보로 옮긴다
          if (a.candidates.length === 0 && a.place) {
            a.candidates.push({ id: uid(), place: a.place, description: "", memo: "" });
            a.place = undefined;
          }
          a.candidates.push({ id: uid(), place, description: "", memo: "" });
          if (!a.selectedCandidateId) a.selectedCandidateId = a.candidates[0].id;
        }),
      );
      toast(pick.replaceId ? "후보 장소를 바꿨어요" : "후보를 추가했어요");
    }
  };

  const dayIdx = state.days.findIndex((d) => d.id === day.id);
  const canDeleteDay = acts.length === 0 && state.days.length > 1 && (dayIdx === 0 || dayIdx === state.days.length - 1);
  const deleteDay = async () => {
    const p = parseYmd(day.date);
    if (!(await confirm(`Day ${dayIdx + 1} (${p.md} ${p.dow})를 지울까요?`, "일정이 없는 날짜라 여행 기간에서 빠져요.", "지우기"))) return;
    const removedId = day.id;
    update((d) => {
      d.days = d.days.filter((x) => x.id !== removedId);
      d.trip.startDate = d.days[0].date;
      d.trip.endDate = d.days[d.days.length - 1].date;
      if (d.trip.homeArrivalDate > d.trip.endDate) d.trip.homeArrivalDate = d.trip.endDate;
      const dateOf = new Map(d.days.flatMap((x) => x.activities.map((a) => [a.id, x.date] as const)));
      for (const e of d.expenses) if (!e.prep && e.activityId && dateOf.has(e.activityId)) e.date = dateOf.get(e.activityId)!;
    });
    const next = state.days[dayIdx === 0 ? 1 : dayIdx - 1];
    setDayId(next.id);
    setActiveId(undefined);
    toast("날짜를 지웠어요", "positive");
  };

  const sheetNum = sheetId ? acts.findIndex((a) => a.id === sheetId) + 1 : 0;
  const { md, dow } = parseYmd(day.date);
  const saveLabel = saveStatus === "saving" ? "저장 중…" : saveStatus === "saved" ? "저장됨" : saveStatus === "error" ? "저장 실패" : "";

  return (
    <div className="screen">
      <header className="topbar">
        <div className="grow">
          <h1>{state.trip.title}</h1>
          <div className="sub">
            {state.trip.startDate.replaceAll("-", ".")} ~ {state.trip.endDate.slice(5).replace("-", ".")} · 귀국{" "}
            {state.trip.homeArrivalDate.slice(5).replace("-", ".")}
          </div>
        </div>
        <span className="save-pill" data-status={saveStatus} aria-live="polite">
          {saveLabel}
        </span>
        <button className="icon-btn soft" type="button" aria-label={mapOpen ? "지도 접기" : "지도 펼치기"} onClick={() => setMapOpen((v) => !v)}>
          <IconMapLine />
        </button>
        <button className="icon-btn" type="button" aria-label="여행 정보 (항공, 숙소)" onClick={onOpenInfo}>
          <IconDocumentLine />
        </button>
      </header>

      <div className="day-tabs" role="tablist" aria-label="여행 날짜">
        {state.days.map((d, i) => {
          const p = parseYmd(d.date);
          return (
            <button
              key={d.id}
              className="day-tab"
              role="tab"
              aria-selected={d.id === day.id}
              onClick={() => {
                setDayId(d.id);
                setActiveId(undefined);
                setPreview(undefined);
              }}
            >
              Day {i + 1}
              <small>
                {p.md} {p.dow}
              </small>
            </button>
          );
        })}
      </div>

      <div className="scroll" ref={scrollRef}>
        <div className={`map-wrap${mapOpen ? "" : " collapsed"}`}>
          {mapOpen && (
            <MapView
              points={points}
              legs={mapLegs}
              activeId={activeId}
              onSelect={select}
              preview={preview}
              fitKey={day.id}
              unlocatedCount={unlocated}
            />
          )}
        </div>

        <div className="list">
          <div className="list-head">
            <h2>
              {md} ({dow})
            </h2>
            <span>일정 {acts.length}개</span>
          </div>

          {acts.length === 0 ? (
            <div className="empty">
              <b>아직 일정이 없어요</b>
              아래 장소 추가 버튼으로 가고 싶은 곳을 검색해 넣어 보세요.
              {canDeleteDay && (
                <button className="btn ghost danger empty-del" type="button" onClick={deleteDay}>
                  이 날짜 지우기
                </button>
              )}
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} modifiers={[restrictToVerticalAxis]}>
              <SortableContext items={acts.map((a) => a.id)} strategy={verticalListSortingStrategy}>
                <ol className="timeline">
                  {acts.map((a, i) => {
                    const leg = legByTo.get(a.id);
                    return (
                      <FragmentWithLeg key={a.id} leg={leg} cache={leg ? state.routeCache[leg.key] : undefined} err={leg ? routeErr[leg.key] : undefined}
                        onMode={(m) => update((d) => mutateActivity(d, a.id, (x) => void (x.travelMode = m)))}
                        onRetry={() => leg && setRouteErr((r) => { const n = { ...r }; delete n[leg.key]; return n; })}
                      >
                        <ActivityCard
                          activity={a}
                          num={i + 1}
                          active={a.id === activeId}
                          isFirst={i === 0}
                          isLast={i === acts.length - 1}
                          onOpen={() => openCard(a)}
                          onFocus={() => focusCard(a)}
                          onShowMap={() => showOnMap(a)}
                          onMove={(dir) => reorder(i, i + dir)}
                          onPreviewCandidate={(c) => {
                            setActiveId(a.id);
                            previewCandidate(c);
                          }}
                          onAddCandidate={(replaceId) => setPick({ mode: "cand", activityId: a.id, replaceId })}
                        />
                      </FragmentWithLeg>
                    );
                  })}
                </ol>
              </SortableContext>
            </DndContext>
          )}
        </div>
      </div>

      {!sheetId && !pick && !expenseDraft && (
        <button className="fab" type="button" onClick={() => setPick({ mode: "new" })}>
          <IconPlusLine /> 장소 추가
        </button>
      )}

      <ActivitySheet
        activityId={sheetId}
        num={sheetNum}
        onClose={() => setSheetId(undefined)}
        onChangePlace={(id) => setPick({ mode: "place", activityId: id })}
        onAddCandidate={(id) => setPick({ mode: "cand", activityId: id })}
        onAddExpense={(d) => setExpenseDraft(d)}
        onMoveDay={moveToDay}
      />
      <PlaceSearchSheet
        open={!!pick}
        onClose={() => setPick(null)}
        title={pick?.mode === "new" ? `Day ${state.days.indexOf(day) + 1}에 장소 추가` : pick?.mode === "cand" ? (pick.replaceId ? "후보 장소 변경" : "후보 장소 추가") : "장소 변경"}
        onPick={onPick}
        allowNameOnly
      />
      <ExpenseSheet draft={expenseDraft} onClose={() => setExpenseDraft(null)} />
      {dialog}
    </div>
  );
}

function FragmentWithLeg({
  leg,
  cache,
  err,
  onMode,
  onRetry,
  children,
}: {
  leg?: LegInfo;
  cache?: { durationSec: number; distanceM: number };
  err?: string;
  onMode: (m: TravelMode) => void;
  onRetry: () => void;
  children: React.ReactNode;
}) {
  return (
    <>
      {leg && (
        <li className="leg" aria-label="이동 구간">
          <span className="leg-line" />
          <div className="leg-body">
            <div className="mode-group" role="group" aria-label="이동 수단">
              {MODES.map((m) => (
                <button key={m.id} type="button" aria-pressed={leg.mode === m.id} onClick={() => onMode(m.id)}>
                  {m.label}
                </button>
              ))}
            </div>
            {!MAPS_KEY ? (
              <span>API 키가 없어 경로를 계산하지 않았어요</span>
            ) : cache ? (
              <span className="leg-info">
                {fmtDuration(cache.durationSec)} · {fmtDistance(cache.distanceM)}
              </span>
            ) : err ? (
              <>
                <span className="leg-err">경로 계산 실패</span>
                <button className="btn text" type="button" onClick={onRetry} style={{ minHeight: 0, padding: 0 }}>
                  다시 시도
                </button>
              </>
            ) : (
              <span>계산 중…</span>
            )}
            <a href={directionsUrl(leg.from, leg.to, leg.mode)} target="_blank" rel="noreferrer">
              길찾기
            </a>
          </div>
        </li>
      )}
      {children}
    </>
  );
}
