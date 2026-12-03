import type { AppState, Expense, ExpenseCategory } from "../types";
import { uid } from "../lib/id";

/** Google 시트 '여행 비용'의 사전 결제 항목 (2026-12-03 기준). 금액은 4인 합계, 원화 결제. 디너 크루즈는 eva 가 직접 입력. */
const PREPAID: { where: string; krw: number; category: ExpenseCategory; memo: string }[] = [
  { where: "왕복 항공권", krw: 2_747_200, category: "transport", memo: "686,800원 x 4명" },
  { where: "항공 부가서비스 (좌석 지정)", krw: 160_000, category: "transport", memo: "40,000원 x 4 (엄마, 아빠 좌석 지정)" },
  { where: "Royal Benja Hotel", krw: 193_387, category: "stay", memo: "12.29~12.30 1박" },
  { where: "Chatrium Sathon Bangkok", krw: 1_387_916, category: "stay", memo: "346,979원 x 4박 (12.30~01.03)" },
];

const V1 = "sheet-prepaid-v1";
const V2 = "sheet-prepaid-v2";
/** 환율 정보가 아직 없을 때 쓰는 값: Frankfurter 2026-12-02 기준 1 THB = 38.978 KRW */
const FALLBACK_RATE = 38.978;

/** 한 번만 실행되는 이관. 이미 했으면 같은 객체를 돌려준다 (사용자가 지워도 다시 생기지 않음). */
export function applyPrepaid(s: AppState): AppState {
  const done = s.migrations ?? [];
  if (done.includes(V2)) return s;

  // v1 을 이미 받은 기기: 사전 결제 항목을 '여행 준비 비용'으로 옮기고, 자동 등록한 크루즈는 뺀다
  if (done.includes(V1)) {
    const expenses = s.expenses
      .filter((e) => !(e.where === "디너 크루즈" && e.memo.startsWith("사전 결제")))
      .map((e) => (e.memo.startsWith("사전 결제") ? { ...e, prep: true, memo: e.memo.replace(/^사전 결제( \/ )?/, "") } : e));
    return { ...s, expenses, migrations: [...done, V2] };
  }

  const rate = s.rate?.thbToKrw ?? FALLBACK_RATE;
  const added: Expense[] = PREPAID.map((p, i) => ({
    id: uid(),
    amount: p.krw,
    currency: "KRW",
    rate,
    krw: p.krw,
    thb: Math.round((p.krw / rate) * 100) / 100,
    date: s.trip.startDate,
    category: p.category,
    where: p.where,
    memo: p.memo,
    prep: true,
    createdAt: Date.now() - i,
  }));
  return { ...s, expenses: [...s.expenses, ...added], migrations: [...done, V1, V2] };
}
