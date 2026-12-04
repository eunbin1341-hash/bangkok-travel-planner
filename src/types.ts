// 데이터 모델: Trip → Day → Activity → Candidate
export type TravelMode = "WALK" | "TRANSIT" | "DRIVE";

/** 위치 정보의 출처. 좌표를 지어내지 않기 위해 반드시 출처를 남긴다. */
export type PlaceSource =
  | "link" // 사용자가 준 Google Maps 링크에서 확인한 좌표
  | "picked" // 사용자가 장소 검색 결과에서 직접 고른 위치
  | "auto" // 장소 이름으로 자동 검색한 위치 (확인 필요)
  | "confirmed"; // 자동 검색 위치를 사용자가 맞다고 확인함

export interface Place {
  name: string;
  /** 자동 검색에 쓸 검색어. 좌표가 없을 때만 의미가 있다. */
  query?: string;
  address?: string;
  placeId?: string;
  lat?: number;
  lng?: number;
  mapsUrl?: string;
  website?: string;
  source?: PlaceSource;
  /** 자동 검색에서 Google 이 돌려준 장소 이름 (원래 이름과 다를 수 있음) */
  googleName?: string;
  /** 장소 종류 (예: 지하철역, 쇼핑몰). Google 검색 결과에서 받은 값 */
  kind?: string;
  /** 자동 검색에 실패함. 다시 자동 검색하지 않는다. */
  resolveFailed?: boolean;
}

export interface Candidate {
  id: string;
  place: Place;
  description: string;
  memo: string;
}

export interface CheckItem {
  id: string;
  text: string;
  done: boolean;
}

export interface CheckGroup {
  id: string;
  title: string;
  items: CheckItem[];
}

export interface CheckPerson {
  id: string;
  name: string;
  groups: CheckGroup[];
}

export interface LinkItem {
  label: string;
  url: string;
}

export interface Activity {
  id: string;
  title: string;
  start: string; // "HH:MM" 또는 ""
  end: string;
  description: string;
  memo: string;
  /** 후보가 없는 일정의 장소 */
  place?: Place;
  /** 후보 장소 그룹. 1개 이상이면 selectedCandidateId 가 대표 장소 */
  candidates: Candidate[];
  selectedCandidateId?: string;
  /** 이전 장소 → 이 장소 구간의 이동 수단 */
  travelMode: TravelMode;
  checklist: CheckItem[];
  links: LinkItem[];
  /** 사진 id 목록. 실제 이미지는 IndexedDB photos 저장소에 Blob 으로 있다. */
  photos?: PhotoRef[];
}

export interface PhotoRef {
  id: string;
  createdAt: number;
}

export interface Day {
  id: string;
  date: string; // YYYY-MM-DD (방콕 현지 날짜)
  activities: Activity[];
}

export type Currency = "THB" | "KRW";
export type ExpenseCategory = "food" | "transport" | "shopping" | "sight" | "stay" | "etc";

export interface Expense {
  id: string;
  amount: number;
  currency: Currency;
  /** 지출 당시 환율: 1 THB = rate KRW. 이후 최신 환율로 바뀌지 않는다. */
  rate: number;
  krw: number;
  thb: number;
  date: string;
  category: ExpenseCategory;
  where: string;
  memo: string;
  activityId?: string;
  /** 여행 준비 비용 (출발 전 결제: 항공, 숙소 등). 날짜별 통계에서 빠진다. */
  prep?: boolean;
  createdAt: number;
}

export interface Flight {
  id: string;
  direction: "out" | "back";
  airline: string;
  flightNo: string;
  departDate: string;
  departTime: string;
  departAirport: string;
  departTz: string;
  arriveDate: string;
  arriveTime: string;
  arriveAirport: string;
  arriveTz: string;
  ticketNo: string;
  passengers: string;
  baggage: string;
  memo: string;
}

export interface Stay {
  id: string;
  name: string;
  address: string;
  checkIn: string;
  checkOut: string;
  bookingRef: string;
  contact: string;
  memo: string;
}

export interface RateInfo {
  thbToKrw: number;
  /** 환율 기준일 (제공처 기준) */
  date: string;
  fetchedAt: number;
}

export interface SavedPhrase {
  id: string;
  from: "ko" | "th";
  source: string;
  result: string;
}

export interface RouteLeg {
  durationSec: number;
  distanceM: number;
  polyline: string;
  fetchedAt: number;
}

export interface AppState {
  schema: 1;
  /** 초기 데이터(Notion 일정) 등록 여부. true 이면 다시 시드하지 않는다. */
  seeded: boolean;
  seededAt: number;
  trip: {
    title: string;
    startDate: string;
    endDate: string;
    homeArrivalDate: string;
    bookingRef: string;
    bookingStatus: string;
    memo: string;
  };
  days: Day[];
  flights: Flight[];
  stays: Stay[];
  expenses: Expense[];
  budgetKRW: number;
  rate?: RateInfo;
  favoritePhraseIds: string[];
  savedPhrases: SavedPhrase[];
  /** 구간 경로 캐시: `${fromKey}|${toKey}|${mode}` */
  routeCache: Record<string, RouteLeg>;
  /** (이전 버전) 공용 체크리스트. checkPeople 로 옮겨진다. */
  checklist?: CheckGroup[];
  /** 사람별 여행 준비 체크리스트 */
  checkPeople?: CheckPerson[];
  /** 가족 공유: 마지막으로 받거나 보낸 공유 데이터 버전 (게시 시각 ms) */
  sharedVersion?: number;
  /** 가족 공유: 그 버전에 들어 있던 지출 id (공유본에서 지워진 지출을 구분하는 데 쓴다) */
  sharedExpenseIds?: string[];
  /** 적용된 일회성 데이터 추가 작업 (중복 등록 방지) */
  migrations?: string[];
}
