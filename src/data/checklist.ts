import type { CheckGroup, CheckPerson } from "../types";
import { uid } from "../lib/id";

export const PEOPLE = [
  { id: "mom", name: "엄마" },
  { id: "dad", name: "아빠" },
  { id: "eva", name: "표은빈" },
  { id: "sib", name: "동생" },
] as const;

/** only: "eva" 는 여행을 챙기는 사람(표은빈)만 하는 일 */
const DEFAULT: { title: string; items: (string | { text: string; only: "eva" })[] }[] = [
  {
    title: "출발 전 할 일",
    items: [
      "TDAC 입국신고서 제출 (도착 72시간 전부터)",
      "여권 유효기간 6개월 이상인지 확인",
      "여행자보험 가입",
      "eSIM 또는 로밍 준비",
      { text: "바트 환전 (20, 50, 100바트 소액권 포함)", only: "eva" },
      { text: "그랩(Grab) 앱 설치, 결제 카드 등록", only: "eva" },
      { text: "디너 크루즈 날짜 확인 후 경비 입력", only: "eva" },
      { text: "이 앱 백업 파일을 가족 폰에 공유", only: "eva" },
    ],
  },
  {
    title: "서류와 결제",
    items: ["여권", "항공 e티켓 캡처", { text: "호텔 예약 확인서 캡처", only: "eva" }, "해외 결제 되는 카드", "원화 현금 조금 (귀국용)"],
  },
  { title: "옷", items: ["얇은 겉옷 (실내 에어컨 대비)", "사원용 긴바지 또는 스카프", "수영복 (호텔 수영장)", "편한 신발", "모자, 선글라스", "우산 또는 우비"] },
  { title: "전자기기", items: ["휴대폰 충전기", "보조배터리 (기내에만 가지고 탈 수 있어요)", "멀티 어댑터"] },
  { title: "건강", items: ["상비약 (소화제, 지사제, 해열진통제)", "평소 먹는 약", "모기 기피제", "선크림"] },
  { title: "출국 당일", items: ["출발 3시간 전 공항 도착", "전자담배는 두고 가기 (태국 반입 불법)", "여권, 휴대폰, 지갑 마지막 확인"] },
];

export const defaultGroups = (personId: string): CheckGroup[] =>
  DEFAULT.map((g) => ({
    id: uid(),
    title: g.title,
    items: g.items
      .filter((i) => typeof i === "string" || i.only === personId)
      .map((i) => ({ id: uid(), text: typeof i === "string" ? i : i.text, done: false })),
  }));

/** 사람별 체크리스트. 예전 공용 체크리스트에 체크한 항목이 있으면 표은빈 탭으로 그대로 옮긴다. */
export const defaultPeople = (legacy?: CheckGroup[]): CheckPerson[] => {
  const keepLegacy = !!legacy?.some((g) => g.items.some((i) => i.done));
  return PEOPLE.map((p) => ({ id: p.id, name: p.name, groups: p.id === "eva" && keepLegacy ? legacy! : defaultGroups(p.id) }));
};
