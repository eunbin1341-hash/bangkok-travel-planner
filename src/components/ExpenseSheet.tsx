import { useEffect, useState } from "react";
import type { Currency, Expense, ExpenseCategory } from "../types";
import { useStore } from "../store";
import { uid } from "../lib/id";
import { fmtKRW, fmtTHB } from "../lib/format";
import { fetchThbKrw } from "../lib/rates";
import { Sheet, useConfirm, useToast } from "./ui";

export const CATEGORIES: { id: ExpenseCategory; label: string }[] = [
  { id: "food", label: "식비" },
  { id: "transport", label: "교통" },
  { id: "shopping", label: "쇼핑" },
  { id: "sight", label: "관광/입장료" },
  { id: "stay", label: "숙박" },
  { id: "etc", label: "기타" },
];
export const catLabel = (id: ExpenseCategory) => CATEGORIES.find((c) => c.id === id)?.label ?? id;

export interface ExpenseDraft {
  editId?: string;
  date?: string;
  where?: string;
  activityId?: string;
  prep?: boolean;
}

export function ExpenseSheet({ draft, onClose }: { draft: ExpenseDraft | null; onClose: () => void }) {
  const { state, update } = useStore();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const editing = draft?.editId ? state.expenses.find((e) => e.id === draft.editId) : undefined;

  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>("THB");
  const [where, setWhere] = useState("");
  const [date, setDate] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [memo, setMemo] = useState("");
  const [prep, setPrep] = useState(false);
  const [rateText, setRateText] = useState("");
  const [rateNote, setRateNote] = useState("");

  useEffect(() => {
    if (!draft) return;
    if (editing) {
      setAmount(String(editing.amount));
      setCurrency(editing.currency);
      setWhere(editing.where);
      setDate(editing.date);
      setCategory(editing.category);
      setMemo(editing.memo);
      setPrep(!!editing.prep);
      setRateText(String(editing.rate));
      setRateNote("지출 당시 저장된 환율이에요.");
    } else {
      setAmount("");
      setCurrency("THB");
      setWhere(draft.where ?? "");
      setDate(draft.date ?? state.trip.startDate);
      setCategory("food");
      setMemo("");
      setPrep(!!draft.prep);
      if (state.rate) {
        setRateText(String(state.rate.thbToKrw));
        setRateNote(`${state.rate.date} 기준 환율`);
      } else {
        setRateText("");
        setRateNote("환율을 불러오는 중…");
        fetchThbKrw()
          .then((r) => {
            update((d) => void (d.rate = r));
            setRateText(String(r.thbToKrw));
            setRateNote(`${r.date} 기준 환율`);
          })
          .catch(() => setRateNote("환율을 불러오지 못했어요. 직접 입력해 주세요."));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const amt = parseFloat(amount.replace(/,/g, ""));
  const rate = parseFloat(rateText);
  const valid = amt > 0 && rate > 0 && !!date && !!where.trim();
  const krw = currency === "KRW" ? amt : amt * rate;
  const thb = currency === "THB" ? amt : amt / rate;

  const save = () => {
    if (!valid) return;
    const base: Omit<Expense, "id" | "createdAt"> = {
      amount: amt,
      currency,
      rate,
      krw: Math.round(krw),
      thb: Math.round(thb * 100) / 100,
      date,
      category,
      where: where.trim(),
      memo,
      activityId: editing?.activityId ?? draft?.activityId,
      prep: prep || undefined,
    };
    update((d) => {
      if (editing) {
        const e = d.expenses.find((x) => x.id === editing.id);
        if (e) Object.assign(e, base);
      } else {
        d.expenses.push({ ...base, id: uid(), createdAt: Date.now() });
      }
    });
    toast(editing ? "지출을 수정했어요" : "지출을 등록했어요", "positive");
    onClose();
  };

  const remove = async () => {
    if (!editing) return;
    if (!(await confirm("지출을 삭제할까요?", `${editing.where} ${fmtKRW(editing.krw)} 내역이 삭제돼요.`))) return;
    update((d) => void (d.expenses = d.expenses.filter((x) => x.id !== editing.id)));
    toast("지출을 삭제했어요");
    onClose();
  };

  const dates = state.days.map((d) => d.date);

  return (
    <>
      <Sheet
        open={!!draft}
        onClose={onClose}
        title={editing ? "지출 수정" : "지출 등록"}
        footer={
          <div style={{ display: "flex", gap: 8, width: "100%" }}>
            {editing && (
              <button className="btn danger" type="button" onClick={remove}>
                삭제
              </button>
            )}
            <button className="btn primary" type="button" style={{ flex: 1, minHeight: 48 }} disabled={!valid} onClick={save}>
              저장
            </button>
          </div>
        }
      >
        <div className="sheet-body" style={{ gap: 14 }}>
          <div className="row2">
            <label className="field">
              <span>금액</span>
              <input
                className="input"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </label>
            <label className="field">
              <span>통화</span>
              <select className="select" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
                <option value="THB">THB (바트)</option>
                <option value="KRW">KRW (원)</option>
              </select>
            </label>
          </div>
          <label className="field">
            <span>환율 (1 THB = ? 원)</span>
            <input className="input" inputMode="decimal" value={rateText} onChange={(e) => setRateText(e.target.value)} />
            <span className="hint">{rateNote} 저장하면 이 환율로 고정되고, 나중에 환율이 바뀌어도 다시 계산하지 않아요.</span>
          </label>
          {amt > 0 && rate > 0 && (
            <div className="result-box" style={{ fontSize: 16 }}>
              {currency === "THB" ? `≈ ${fmtKRW(krw)}` : `≈ ${fmtTHB(Math.round(thb * 100) / 100)}`}
            </div>
          )}
          <label className="field">
            <span>사용처</span>
            <input className="input" value={where} onChange={(e) => setWhere(e.target.value)} placeholder="예: 빅씨 슈퍼마켓" />
          </label>
          <div className="row2">
            <label className="field">
              <span>날짜</span>
              <select className="select" value={date} onChange={(e) => setDate(e.target.value)}>
                {!dates.includes(date) && date && <option value={date}>{date}</option>}
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
                <option value="2027-01-04">2027-01-04 (귀국)</option>
              </select>
            </label>
            <label className="field">
              <span>카테고리</span>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="check-row">
            <input type="checkbox" checked={prep} onChange={(e) => setPrep(e.target.checked)} />
            <span>
              여행 준비 비용 <span className="muted">(출발 전 결제, 날짜별 지출에서 제외)</span>
            </span>
          </label>
          <label className="field">
            <span>메모</span>
            <textarea className="textarea" style={{ minHeight: 64 }} value={memo} onChange={(e) => setMemo(e.target.value)} />
          </label>
          {!valid && (amount || where) && <p className="hint">금액, 환율, 사용처, 날짜를 모두 입력하면 저장할 수 있어요.</p>}
        </div>
      </Sheet>
      {dialog}
    </>
  );
}
