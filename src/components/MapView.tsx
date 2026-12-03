import { useEffect, useRef } from "react";
import { AdvancedMarker, Map, useMap } from "@vis.gl/react-google-maps";
import { MAPS_KEY } from "../lib/routes";

export interface MapPoint {
  id: string;
  num: number;
  lat: number;
  lng: number;
  title: string;
}
export interface MapLeg {
  key: string;
  path: { lat: number; lng: number }[];
  /** true: 실제 경로 / false: 순서만 잇는 점선 (경로 미계산) */
  routed: boolean;
}
export interface MapPreview {
  lat: number;
  lng: number;
  name: string;
}

const BANGKOK = { lat: 13.7563, lng: 100.5018 };

export function MapView({
  points,
  legs,
  activeId,
  onSelect,
  preview,
  fitKey,
  unlocatedCount,
}: {
  points: MapPoint[];
  legs: MapLeg[];
  activeId?: string;
  onSelect: (id: string) => void;
  preview?: MapPreview;
  /** 이 값이 바뀌면 전체 핀이 보이도록 화면을 맞춘다 (날짜 변경 등) */
  fitKey: string;
  unlocatedCount: number;
}) {
  if (!MAPS_KEY) {
    return (
      <div className="map-empty">
        <div>
          <b>지도를 표시할 수 없어요</b>
          Google Maps API 키가 설정되지 않았어요.
          <br />
          프로젝트의 <code>.env.local</code> 파일에 <code>VITE_GOOGLE_MAPS_API_KEY</code>를 넣어 주세요.
        </div>
      </div>
    );
  }
  return (
    <>
      <Map
        mapId="DEMO_MAP_ID"
        defaultCenter={BANGKOK}
        defaultZoom={12}
        gestureHandling="cooperative"
        disableDefaultUI
        clickableIcons={false}
        style={{ width: "100%", height: "100%" }}
      >
        {points.map((p) => (
          <AdvancedMarker
            key={p.id}
            position={{ lat: p.lat, lng: p.lng }}
            title={`${p.num}. ${p.title}`}
            zIndex={p.id === activeId ? 100 : p.num}
            onClick={() => onSelect(p.id)}
          >
            <div className="pin" data-active={p.id === activeId}>
              {p.num}
            </div>
          </AdvancedMarker>
        ))}
        {preview && (
          <AdvancedMarker position={preview} title={`후보: ${preview.name}`} zIndex={200}>
            <div className="pin candidate">후보 · {preview.name}</div>
          </AdvancedMarker>
        )}
        <Polylines legs={legs} />
        <Camera points={points} activeId={activeId} preview={preview} fitKey={fitKey} />
      </Map>
      {points.length === 0 ? (
        <div className="map-overlay-note">이 날짜에는 지도에 표시할 장소가 없어요</div>
      ) : unlocatedCount > 0 ? (
        <div className="map-overlay-note">위치가 없는 일정 {unlocatedCount}개는 지도에 표시되지 않아요</div>
      ) : null}
    </>
  );
}

function Polylines({ legs }: { legs: MapLeg[] }) {
  const map = useMap();
  const lines = useRef<google.maps.Polyline[]>([]);
  useEffect(() => {
    if (!map) return;
    lines.current.forEach((l) => l.setMap(null));
    lines.current = legs.map((leg) =>
      leg.routed
        ? new google.maps.Polyline({
            map,
            path: leg.path,
            strokeColor: "#ff385c",
            strokeOpacity: 0.9,
            strokeWeight: 5,
          })
        : new google.maps.Polyline({
            map,
            path: leg.path,
            strokeOpacity: 0,
            icons: [
              {
                icon: { path: "M 0,-1 0,1", strokeOpacity: 0.7, strokeColor: "#222222", scale: 3 },
                offset: "0",
                repeat: "14px",
              },
            ],
          }),
    );
    return () => {
      lines.current.forEach((l) => l.setMap(null));
      lines.current = [];
    };
  }, [map, legs]);
  return null;
}

function Camera({
  points,
  activeId,
  preview,
  fitKey,
}: {
  points: MapPoint[];
  activeId?: string;
  preview?: MapPreview;
  fitKey: string;
}) {
  const map = useMap();
  const lastFit = useRef("");

  // 날짜가 바뀌거나 핀 구성이 바뀌면 전체가 보이게 맞춘다
  const sig = fitKey + points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join("|");
  useEffect(() => {
    if (!map || sig === lastFit.current) return;
    lastFit.current = sig;
    if (points.length === 0) {
      map.setCenter(BANGKOK);
      map.setZoom(12);
    } else if (points.length === 1) {
      map.panTo(points[0]);
      map.setZoom(15);
    } else {
      const b = new google.maps.LatLngBounds();
      points.forEach((p) => b.extend(p));
      map.fitBounds(b, 48);
    }
  }, [map, sig, points]);

  useEffect(() => {
    if (!map || !activeId) return;
    const p = points.find((x) => x.id === activeId);
    if (p) {
      map.panTo(p);
      if ((map.getZoom() ?? 0) < 14) map.setZoom(15);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, activeId]);

  useEffect(() => {
    if (!map || !preview) return;
    map.panTo(preview);
    if ((map.getZoom() ?? 0) < 14) map.setZoom(15);
  }, [map, preview]);

  return null;
}
