// Open-Meteo (무료, 키 불필요). 방콕 좌표 기준, 최대 16일 예보.
export interface Weather {
  current: { temp: number; code: number; time: string };
  daily: { date: string; max: number; min: number; rain: number | null; code: number }[];
  fetchedAt: number;
}

export async function fetchBangkokWeather(): Promise<Weather> {
  const url =
    "https://api.open-meteo.com/v1/forecast?latitude=13.7563&longitude=100.5018" +
    "&current=temperature_2m,weather_code" +
    "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code" +
    "&timezone=Asia%2FBangkok&forecast_days=16";
  const res = await fetch(url);
  if (!res.ok) throw new Error(`날씨 API 오류 (${res.status})`);
  const j = await res.json();
  const d = j.daily;
  return {
    current: { temp: j.current.temperature_2m, code: j.current.weather_code, time: j.current.time },
    daily: d.time.map((date: string, i: number) => ({
      date,
      max: d.temperature_2m_max[i],
      min: d.temperature_2m_min[i],
      rain: d.precipitation_probability_max[i],
      code: d.weather_code[i],
    })),
    fetchedAt: Date.now(),
  };
}

/** WMO 날씨 코드 → 한국어 */
export function weatherLabel(code: number): string {
  if (code === 0) return "맑음";
  if (code <= 2) return "구름 조금";
  if (code === 3) return "흐림";
  if (code === 45 || code === 48) return "안개";
  if (code >= 51 && code <= 57) return "이슬비";
  if (code >= 61 && code <= 67) return "비";
  if (code >= 71 && code <= 77) return "눈";
  if (code >= 80 && code <= 82) return "소나기";
  if (code >= 95) return "뇌우";
  return "알 수 없음";
}
