import type { RouteLeg, TravelMode } from "../types";

export const MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? "";

export class RouteError extends Error {
  kind: "no-key" | "no-route" | "http";
  constructor(kind: RouteError["kind"], message: string) {
    super(message);
    this.kind = kind;
  }
}

type LatLng = { lat: number; lng: number };

/** Google Routes API (computeRoutes) 로 한 구간을 계산한다. 대중교통도 구간 단위로 요청한다. */
export async function computeLeg(from: LatLng, to: LatLng, mode: TravelMode, signal?: AbortSignal): Promise<RouteLeg> {
  if (!MAPS_KEY) throw new RouteError("no-key", "Google Maps API 키가 설정되지 않았어요.");
  const body: Record<string, unknown> = {
    origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
    destination: { location: { latLng: { latitude: to.lat, longitude: to.lng } } },
    travelMode: mode,
    languageCode: "ko",
    units: "METRIC",
  };
  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": MAPS_KEY,
      "X-Goog-FieldMask": "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = `경로 API 오류 (${res.status})`;
    try {
      const j = await res.json();
      if (j?.error?.message) msg = j.error.message;
    } catch {
      /* noop */
    }
    throw new RouteError("http", msg);
  }
  const j = await res.json();
  const r = j?.routes?.[0];
  if (!r) throw new RouteError("no-route", "이 이동 수단으로는 경로를 찾지 못했어요.");
  return {
    durationSec: parseInt(String(r.duration ?? "0").replace("s", ""), 10) || 0,
    distanceM: r.distanceMeters ?? 0,
    polyline: r.polyline?.encodedPolyline ?? "",
    fetchedAt: Date.now(),
  };
}

/** Google encoded polyline 디코더 */
export function decodePolyline(str: string): LatLng[] {
  const out: LatLng[] = [];
  let index = 0,
    lat = 0,
    lng = 0;
  while (index < str.length) {
    let b,
      shift = 0,
      result = 0;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    shift = 0;
    result = 0;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    out.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return out;
}
