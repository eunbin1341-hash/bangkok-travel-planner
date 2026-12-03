import { applyPrepaid } from "./prepaid";
import { defaultPeople } from "./checklist";
import type { Activity, AppState, Candidate, Day, Place } from "../types";
import { uid } from "../lib/id";

// 출처: Notion "[2026] 태국여행" > Bangkok 데이터베이스 (2026-12-03 확인)
// 좌표 규칙: 사용자가 준 Google Maps 링크에서 확인한 3곳만 좌표를 넣는다 (source: "link").
// 나머지는 이름과 검색어만 두고, 앱이 Places 검색으로 찾은 뒤 "자동 검색 위치"로 표시한다.

const p = (name: string, query?: string): Place => ({ name, query: query ?? `${name} Bangkok` });

const PLACES = {
  bkk: p("수완나품 국제공항 (BKK)", "Suvarnabhumi Airport"),
  benja: p("Royal Benja Hotel", "Royal Benja Hotel Sukhumvit Bangkok"),
  chatrium: p("Chatrium Sathon Bangkok", "Chatrium Residence Sathon Bangkok"),
  asiatique: p("아시아티크 더 리버프론트", "Asiatique The Riverfront Bangkok"),
  cruise: p("아시아티크 창고 3 (크루즈 체크인)", "Asiatique The Riverfront Warehouse 3 Bangkok"),
  robinson: p("로빈슨 백화점 (BTS 아속역)", "Robinson Department Store Asok Bangkok"),
  damnoen: p("담넌사두억 수상시장", "Damnoen Saduak Floating Market"),
  wara: p("WARA Massage Spa - Sathorn Narathiwat", "WARA Massage Spa Sathorn Narathiwat Bangkok"),
  brave: {
    name: "Brave Roasters / Siam Discovery",
    lat: 13.7463049,
    lng: 100.5316592,
    mapsUrl: "https://maps.app.goo.gl/SzAQiTr1Kie3NH1R7",
    source: "link",
  } as Place,
  erawan: {
    name: "에라완 사당",
    lat: 13.7443437,
    lng: 100.5404554,
    mapsUrl: "https://maps.app.goo.gl/qYmhGp7Fx6EJyqja8",
    source: "link",
  } as Place,
  bigc: {
    name: "빅씨 랏차담리점",
    lat: 13.7471417,
    lng: 100.5411994,
    mapsUrl: "https://maps.app.goo.gl/URBuG3vZBZbXzCaN8",
    source: "link",
  } as Place,
  suki: p("Youi Premium Suki Buffet (센트럴월드)", "Youi Premium Suki Buffet CentralWorld Bangkok"),
};

function act(
  title: string,
  start: string,
  end: string,
  opts: Partial<Omit<Activity, "id" | "title" | "start" | "end">> & { selectIndex?: number } = {},
): Activity {
  const { selectIndex, ...rest } = opts;
  const a: Activity = {
    id: uid(),
    title,
    start,
    end,
    description: "",
    memo: "",
    candidates: [],
    travelMode: "DRIVE",
    checklist: [],
    links: [],
    ...rest,
  };
  if (a.candidates.length) a.selectedCandidateId = a.candidates[selectIndex ?? 0].id;
  return a;
}

function cand(place: Place, description = ""): Candidate {
  return { id: uid(), place, description, memo: "" };
}

const nameOnly = (name: string): Place => ({ name });

function buildDays(): Day[] {
  const d1: Activity[] = [
    act("성남 → 인천공항", "13:30", "14:50", {
      description: "인천공항택시 에이스팀 (사전 예약), 10만원",
    }),
    act("인천 → 방콕 (ZE511)", "17:05", "21:25", {
      description: "이스타항공. 공항에서 할 일: 이심/유심 착용, 환전, 패딩 맡기기",
      place: PLACES.bkk,
      checklist: [
        { id: uid(), text: "이심/유심 착용", done: false },
        { id: uid(), text: "환전하기", done: false },
        { id: uid(), text: "패딩 맡기기", done: false },
      ],
    }),
    act("Royal Benja Hotel로 이동", "22:00", "", {
      description: "조식 포함 1박 (29~30일), 연결된 디럭스룸 2개",
      place: PLACES.benja,
    }),
    act("호텔 근처 간단한 식사", "23:00", "", {
      travelMode: "WALK",
      candidates: [
        cand(p("툭래디", "Took Lae Dee near Royal Benja Hotel Bangkok"), "간편식사 가능"),
        cand(nameOnly("편의점")),
        cand(nameOnly("배달")),
      ],
    }),
  ];

  const d2: Activity[] = [
    act("조식 + 준비", "07:30", "09:00", {
      description: "호텔 내에서 간단하게 조식 먹기 + 준비",
      place: PLACES.benja,
    }),
    act("Chatrium Sathon Bangkok으로 이동", "10:30", "11:00", {
      description: "볼트 앱 이용해서 이동 (18분 정도), 짐 맡기기",
      place: PLACES.chatrium,
    }),
    act("점심", "11:00", "12:30", {
      candidates: [
        cand(p("깝카우 깝쁠라 센트럴 팔람쌈점", "Kub Kao Kub Pla Central Rama 3 Bangkok")),
        cand(p("Ter Zaap Woey", "Ter Zaap Woey Bangkok"), "현지식당"),
        cand(p("Bangkok '78", "Bangkok 78 Chatrium Sathon Bangkok"), "호텔 식당"),
      ],
    }),
    act("마사지 및 체크인", "12:30", "14:30", {
      description: "체크인 진행, WARA Massage Spa (60분)",
      place: PLACES.wara,
    }),
    act("수영장 나들이", "14:30", "16:30", {
      description: "수영장에서 쉬기 + 간식 먹방",
      place: PLACES.chatrium,
    }),
    act("아시아티크 이동", "17:00", "17:30", { description: "택시로 20분 정도" }),
    act("아시아티크 + 대관람차", "17:30", "18:30", {
      description: "시장 구경 및 간단하게 식사",
      place: PLACES.asiatique,
    }),
    act("디너 크루즈", "18:30", "22:00", {
      description: "아시아티크 창고 3에서 체크인, 클룩으로 예약 진행",
      place: PLACES.cruise,
      travelMode: "WALK",
      links: [
        {
          label: "차오프라야 오퓰런스 디너 크루즈 (Notion 참고 링크)",
          url: "https://www.monkeytravel.com/th/ko/restaurant/bangkok/product/product_detail.php?product_id=1076867259",
        },
      ],
    }),
    act("숙소로 이동", "22:00", "22:30", {
      description: "택시로 20분 정도",
      place: PLACES.chatrium,
    }),
  ];

  const d3: Activity[] = [
    act("기상 및 준비", "06:00", "06:30"),
    act("아침 조식", "06:30", "07:15", {
      description: "조식 먹은 후 바로 이동",
      place: PLACES.chatrium,
    }),
    act("BTS 아속역 로빈슨 백화점으로 이동", "07:20", "07:50", {
      description: "택시로 이동. 차트리움 레지던스 사톤 방콕 → 로빈슨 백화점",
      place: PLACES.robinson,
    }),
    act("담넌사두억 수상시장 & 매끌렁 위험한 기찻길 반일 투어", "07:50", "13:40", {
      description: "투어 진행 후 아속역 백화점으로 복귀",
      place: PLACES.damnoen,
      links: [
        {
          label: "마이리얼트립: 담넌사두억 + 매끌렁 반일투어 (시암)",
          url: "https://experiences.myrealtrip.com/products/4887334",
        },
        {
          label: "몽키트래블: (아속 출발) 반일 투어",
          url: "https://www.monkeytravel.com/th/ko/tour/bangkok/product/product_detail.php?product_id=834770780&checkInDate=2026-12-31",
        },
      ],
    }),
    act("아속역 근처 점심 (간단하게)", "14:00", "15:30", {
      candidates: [
        cand(p("GAPOW TAPAE", "GAPOW TAPAE Asok Bangkok")),
        cand(p("Pier 21 푸드코트", "Pier 21 Food Terminal 21 Asok Bangkok")),
      ],
    }),
    act("시암역으로 이동", "15:30", "16:00", { travelMode: "TRANSIT" }),
    act("커피 마시기 & 잠시 휴식", "16:00", "16:40", {
      candidates: [cand(PLACES.brave)],
      travelMode: "WALK",
    }),
    act("에라완 사당 이동 및 구경", "16:40", "17:10", {
      place: PLACES.erawan,
      travelMode: "WALK",
    }),
    act("빅씨 슈퍼마켓 구경", "17:10", "18:30", {
      description: "빅씨 슈퍼마켓 장볼 거리 확인",
      place: PLACES.bigc,
      travelMode: "WALK",
      checklist: [{ id: uid(), text: "장볼 거리 목록 확인", done: false }],
    }),
    act("센트럴월드 스끼야끼", "18:30", "20:30", {
      description: "편하게 먹방하기, 엄마아빠 깔끔한 곳에서 식사",
      place: PLACES.suki,
      travelMode: "WALK",
      links: [
        {
          label: "Klook: Youi Premium Suki Buffet",
          url: "https://www.klook.com/ko/activity/17696-youi-premium-suki-buffet-bangkok/",
        },
      ],
    }),
    act("숙소로 복귀", "20:30", "", {
      description: "호텔 근처 바 혹은 이르게 쉬기",
      place: PLACES.chatrium,
    }),
  ];

  const d6: Activity[] = [
    act("방콕 → 인천 (ZE512)", "22:25", "", {
      description: "1월 4일 06:20 인천 도착 예정 (한국 시간)",
      place: PLACES.bkk,
    }),
  ];

  const dates = ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
  const acts = [d1, d2, d3, [], [], d6];
  return dates.map((date, i) => ({ id: uid(), date, activities: acts[i] }));
}

export function buildSeed(): AppState {
  return applyPrepaid({ ...buildBase(), checkPeople: defaultPeople() });
}

function buildBase(): AppState {
  const bookingRef = (import.meta.env.VITE_FLIGHT_BOOKING_REF as string | undefined) ?? "";
  return {
    schema: 1,
    seeded: true,
    seededAt: Date.now(),
    trip: {
      title: "방콕 가족여행",
      startDate: "2026-12-29",
      endDate: "2027-01-03",
      homeArrivalDate: "2027-01-04",
      bookingRef,
      bookingStatus: "결제 완료",
      memo: "",
    },
    days: buildDays(),
    flights: [
      {
        id: uid(),
        direction: "out",
        airline: "이스타항공",
        flightNo: "ZE511",
        departDate: "2026-12-29",
        departTime: "17:05",
        departAirport: "인천국제공항 (ICN)",
        departTz: "한국 시간",
        arriveDate: "2026-12-29",
        arriveTime: "21:25",
        arriveAirport: "방콕 수완나품 (BKK)",
        arriveTz: "방콕 시간",
        ticketNo: "",
        passengers: "",
        baggage: "",
        memo: "도착 시간은 Notion 일정 기재 기준이에요. 예약 화면에서 확인해 주세요.",
      },
      {
        id: uid(),
        direction: "back",
        airline: "이스타항공",
        flightNo: "ZE512",
        departDate: "2027-01-03",
        departTime: "22:25",
        departAirport: "방콕 수완나품 (BKK)",
        departTz: "방콕 시간",
        arriveDate: "2027-01-04",
        arriveTime: "06:20",
        arriveAirport: "인천국제공항 (ICN)",
        arriveTz: "한국 시간",
        ticketNo: "",
        passengers: "",
        baggage: "",
        memo: "도착 시간은 Notion 일정 기재 기준이에요. 예약 화면에서 확인해 주세요.",
      },
    ],
    stays: [
      {
        id: uid(),
        name: "Royal Benja Hotel",
        address: "",
        checkIn: "2026-12-29",
        checkOut: "2026-12-30",
        bookingRef: "",
        contact: "",
        memo: "조식 포함, 연결된 디럭스룸 2개",
      },
      {
        id: uid(),
        name: "Chatrium Sathon Bangkok",
        address: "",
        checkIn: "2026-12-30",
        checkOut: "2027-01-03",
        bookingRef: "",
        contact: "",
        memo: "",
      },
    ],
    expenses: [],
    budgetKRW: 0,
    favoritePhraseIds: [],
    savedPhrases: [],
    routeCache: {},
  };
}
