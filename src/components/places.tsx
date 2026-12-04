import { useEffect, useRef, useState } from "react";
import { useMapsLibrary } from "@vis.gl/react-google-maps";
import type { AppState, Place } from "../types";
import { MAPS_KEY } from "../lib/routes";
import { Sheet } from "./ui";

const BANGKOK = { lat: 13.7563, lng: 100.5018 };

/** Places API (New) 텍스트 검색. 결과는 실제 Google 장소 데이터만 사용한다. */
export function usePlacesSearch() {
  // MAPS_KEY 는 빌드 시 고정값이라 훅 호출 순서가 바뀌지 않는다.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const lib = MAPS_KEY ? useMapsLibrary("places") : null;
  const search = async (textQuery: string, max = 8): Promise<Place[]> => {
    if (!lib) throw new Error("장소 검색을 아직 불러오는 중이에요.");
    const { places } = await lib.Place.searchByText({
      textQuery,
      fields: ["id", "displayName", "formattedAddress", "location", "googleMapsURI", "websiteURI", "primaryTypeDisplayName"],
      locationBias: BANGKOK,
      language: "ko",
      region: "th",
      maxResultCount: max,
    });
    return places
      .filter((p) => p.location)
      .map((p) => ({
        name: p.displayName ?? textQuery,
        address: p.formattedAddress ?? undefined,
        placeId: p.id,
        lat: p.location!.lat(),
        lng: p.location!.lng(),
        mapsUrl: p.googleMapsURI ?? undefined,
        website: p.websiteURI ?? undefined,
        kind: p.primaryTypeDisplayName ?? undefined,
        source: "picked" as const,
      }));
  };
  return { ready: !!lib, search };
}

/**
 * 좌표가 없는 초기 장소를 이름으로 한 번 검색해 위치를 채운다.
 * 결과는 source: "auto" 로 표시해 사용자가 확인할 수 있게 한다. 실패하면 resolveFailed 로 기록해 반복 호출하지 않는다.
 */
export function useAutoResolve(state: AppState, dayId: string, update: (fn: (d: AppState) => void) => void) {
  const { ready, search } = usePlacesSearch();
  const busy = useRef(false);

  useEffect(() => {
    if (!ready || busy.current) return;
    const day = state.days.find((d) => d.id === dayId);
    if (!day) return;
    type Target = { activityId: string; candidateId?: string; query: string };
    const targets: Target[] = [];
    for (const a of day.activities) {
      if (a.place && a.place.lat == null && a.place.query && !a.place.resolveFailed)
        targets.push({ activityId: a.id, query: a.place.query });
      for (const c of a.candidates)
        if (c.place.lat == null && c.place.query && !c.place.resolveFailed)
          targets.push({ activityId: a.id, candidateId: c.id, query: c.place.query });
    }
    if (!targets.length) return;
    busy.current = true;
    (async () => {
      for (const t of targets) {
        let found: Place | undefined;
        try {
          found = (await search(t.query, 1))[0];
        } catch {
          found = undefined;
        }
        update((draft) => {
          const a = draft.days.flatMap((d) => d.activities).find((x) => x.id === t.activityId);
          if (!a) return;
          const target = t.candidateId ? a.candidates.find((c) => c.id === t.candidateId)?.place : a.place;
          if (!target || target.lat != null) return;
          if (found) {
            Object.assign(target, {
              address: found.address,
              placeId: found.placeId,
              lat: found.lat,
              lng: found.lng,
              mapsUrl: target.mapsUrl ?? found.mapsUrl,
              website: target.website ?? found.website,
              source: "auto",
              googleName: found.name,
            });
          } else {
            target.resolveFailed = true;
          }
        });
      }
      busy.current = false;
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, dayId, state.days]);
}

export function PlaceSearchSheet({
  open,
  onClose,
  title,
  onPick,
  allowNameOnly,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  onPick: (place: Place) => void;
  /** 지도 위치 없이 이름만 등록 (예: 편의점, 배달) */
  allowNameOnly?: boolean;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "empty">("idle");
  const [err, setErr] = useState("");
  const { search } = usePlacesSearch();

  useEffect(() => {
    if (!open) {
      setQ("");
      setResults([]);
      setStatus("idle");
    }
  }, [open]);

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!q.trim()) return;
    if (!MAPS_KEY) {
      setStatus("error");
      setErr("Google Maps API 키가 없어서 장소 검색을 쓸 수 없어요. 이름만 등록할 수 있어요.");
      return;
    }
    setStatus("loading");
    try {
      const r = await search(q.trim());
      setResults(r);
      setStatus(r.length ? "idle" : "empty");
    } catch (e) {
      setStatus("error");
      setErr(e instanceof Error ? e.message : "검색에 실패했어요.");
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={title} description="Google 지도 검색 결과예요. 방콕 근처를 먼저 보여 줘요.">
      <form onSubmit={run} className="inline-add" style={{ marginTop: 0 }}>
        <input
          className="input"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="예: 왓 아룬, 아이콘시암"
          enterKeyHint="search"
          aria-label="장소 검색어"
        />
        <button className="btn primary" type="submit" disabled={!q.trim() || status === "loading"}>
          검색
        </button>
      </form>
      {status === "loading" && <p className="muted">검색 중…</p>}
      {status === "error" && <p className="err">{err}</p>}
      {status === "empty" && <p className="muted">검색 결과가 없어요. 다른 이름이나 영어로 검색해 보세요.</p>}
      <ul className="results">
        {results.map((r) => (
          <li key={r.placeId}>
            <button
              type="button"
              onClick={() => {
                onPick(r);
                onClose();
              }}
            >
              <b>
                {r.name}
                {r.kind && <span className="tag" style={{ marginLeft: 6, verticalAlign: "middle" }}>{r.kind}</span>}
              </b>
              <span>{r.address}</span>
            </button>
          </li>
        ))}
      </ul>
      {allowNameOnly && q.trim() && (
        <button
          className="btn text"
          type="button"
          style={{ marginTop: 8 }}
          onClick={() => {
            onPick({ name: q.trim() });
            onClose();
          }}
        >
          위치 없이 "{q.trim()}" 이름만 등록
        </button>
      )}
    </Sheet>
  );
}
