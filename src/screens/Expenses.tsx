import { useMemo, useState } from "react";
import { IconPlusLine } from "@karrotmarket/react-monochrome-icon";
import type { ExpenseCategory } from "../types";
import { useStore } from "../store";
import { fmtKRW, fmtTHB, parseYmd } from "../lib/format";
import { CATEGORIES, catLabel, ExpenseSheet, type ExpenseDraft } from "../components/ExpenseSheet";

export function Expenses() {
  const { state, update } = useStore();
  const [draft, setDraft] = useState<ExpenseDraft | null>(null);
  const [filter, setFilter] = useState<ExpenseCategory | "all" | "prep">("all");
  const [budgetText, setBudgetText] = useState(state.budgetKRW ? String(state.budgetKRW) : "");
  const [editBudget, setEditBudget] = useState(!state.budgetKRW);

  const ex = state.expenses;
  const totalKRW = ex.reduce((s, e) => s + e.krw, 0);
  const totalTHB = ex.reduce((s, e) => s + e.thb, 0);
  const budget = state.budgetKRW;
  const used = budget ? totalKRW / budget : 0;

  const byCat = useMemo(
    () =>
      CATEGORIES.map((c) => ({ ...c, krw: ex.filter((e) => e.category === c.id).reduce((s, e) => s + e.krw, 0) })).sort(
        (a, b) => b.krw - a.krw,
      ),
    [ex],
  );
  const byDate = useMemo(() => {
    const dates = Array.from(new Set([...state.days.map((d) => d.date), ...ex.map((e) => e.date)])).sort();
    // 여행 준비 비용(출발 전 결제)은 날짜별 통계에서 뺀다
    const local = ex.filter((e) => !e.prep);
    return dates.map((d) => ({ date: d, krw: local.filter((e) => e.date === d).reduce((s, e) => s + e.krw, 0) }));
  }, [ex, state.days]);
  const prepKRW = ex.filter((e) => e.prep).reduce((s, e) => s + e.krw, 0);
  const maxCat = Math.max(1, ...byCat.map((c) => c.krw));
  const maxDate = Math.max(1, ...byDate.map((d) => d.krw));

  const list = ex.filter((e) => filter === "all" || (filter === "prep" ? e.prep : e.category === filter));
  const local = list.filter((e) => !e.prep);
  const prepItems = list.filter((e) => e.prep).sort((a, b) => b.krw - a.krw);
  const groups: { key: string; title: string; items: typeof list }[] = [
    ...Array.from(new Set(local.map((e) => e.date)))
      .sort()
      .reverse()
      .map((date) => {
        const p = parseYmd(date);
        return { key: date, title: `${p.md} (${p.dow})`, items: local.filter((e) => e.date === date).sort((a, b) => b.createdAt - a.createdAt) };
      }),
    ...(prepItems.length ? [{ key: "prep", title: "여행 준비 비용", items: prepItems }] : []),
  ];

  const saveBudget = () => {
    const v = parseInt(budgetText.replace(/[^\d]/g, ""), 10) || 0;
    update((d) => void (d.budgetKRW = v));
    setEditBudget(false);
  };

  return (
    <div className="screen">
      <header className="topbar">
        <h1 className="grow">경비</h1>
      </header>
      <div className="scroll">
        <div className="page" style={{ paddingBottom: 120 }}>
          <section className="panel">
            <div className="muted">가족 전체 누적 지출</div>
            <div className="big-num">{fmtKRW(totalKRW)}</div>
            <div className="muted">{fmtTHB(Math.round(totalTHB * 100) / 100)} · 지출 {ex.length}건 · 지출 당시 환율 기준</div>

            {editBudget ? (
              <form
                className="inline-add"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveBudget();
                }}
              >
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder="전체 여행 예산 (원)"
                  value={budgetText}
                  onChange={(e) => setBudgetText(e.target.value)}
                  aria-label="전체 여행 예산"
                />
                <button className="btn" type="submit">
                  설정
                </button>
              </form>
            ) : (
              <>
                <div className="meter" data-over={used > 1} role="meter" aria-valuenow={Math.round(used * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="예산 사용률">
                  <i style={{ width: `${Math.min(100, used * 100)}%` }} />
                </div>
                <div className="stat-grid">
                  <div className="stat">
                    <div className="l">예산</div>
                    <div className="v">{fmtKRW(budget)}</div>
                  </div>
                  <div className="stat">
                    <div className="l">{budget - totalKRW >= 0 ? "남은 예산" : "초과"}</div>
                    <div className="v" style={{ color: budget - totalKRW < 0 ? "var(--c-error)" : undefined }}>
                      {fmtKRW(Math.abs(budget - totalKRW))}
                    </div>
                  </div>
                  <div className="stat">
                    <div className="l">사용률</div>
                    <div className="v">{used > 0 && used < 0.01 ? "1% 미만" : `${Math.round(used * 100)}%`}</div>
                  </div>
                  <div className="stat">
                    <button className="btn text" type="button" onClick={() => setEditBudget(true)}>
                      예산 수정
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          <section className="panel">
            <h3>카테고리별 지출</h3>
            {totalKRW === 0 ? (
              <p className="muted">지출을 등록하면 카테고리별 비율이 보여요.</p>
            ) : (
              <div className="bars">
                {byCat.map((c) => (
                  <div key={c.id} className="bar-row">
                    <span>{c.label}</span>
                    <div className="bar">
                      <i style={{ width: `${(c.krw / maxCat) * 100}%` }} />
                    </div>
                    <span className="v">
                      {fmtKRW(c.krw)} <span className="muted">{Math.round((c.krw / totalKRW) * 100)}%</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <h3>날짜별 지출</h3>
            {prepKRW > 0 && <p className="hint">여행 준비 비용 {fmtKRW(prepKRW)}은 빼고 현지에서 쓴 돈만 보여요.</p>}
            <div className="bars">
              {byDate.map((d) => {
                const p = parseYmd(d.date);
                return (
                  <div key={d.date} className="bar-row">
                    <span>
                      {p.md} ({p.dow})
                    </span>
                    <div className="bar">
                      <i style={{ width: `${(d.krw / maxDate) * 100}%`, background: "var(--c-primary)" }} />
                    </div>
                    <span className="v">{fmtKRW(d.krw)}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel">
            <h3>지출 내역</h3>
            <div className="chips">
              <button className="chip" type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
                전체
              </button>
              <button className="chip" type="button" aria-pressed={filter === "prep"} onClick={() => setFilter("prep")}>
                여행 준비 비용
              </button>
              {CATEGORIES.map((c) => (
                <button key={c.id} className="chip" type="button" aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
            {groups.length === 0 ? (
              <p className="muted">{ex.length ? filter === "prep" ? "여행 준비 비용이 없어요. 지출 등록에서 '여행 준비 비용'을 체크하면 여기에 모여요." : "이 카테고리의 지출이 없어요." : "아직 등록한 지출이 없어요."}</p>
            ) : (
              groups.map((g) => {
                return (
                  <div key={g.key} className="exp-day">
                    <h3>
                      <span>{g.title}</span>
                      <span>{fmtKRW(g.items.reduce((s, e) => s + e.krw, 0))}</span>
                    </h3>
                    {g.items.map((e) => (
                      <button key={e.id} className="exp" type="button" onClick={() => setDraft({ editId: e.id })}>
                        <span className="w">{e.where}</span>
                        <span className="a">{e.currency === "THB" ? fmtTHB(e.amount) : fmtKRW(e.amount)}</span>
                        <span className="s">
                          {catLabel(e.category)}
                          {e.memo ? ` · ${e.memo}` : ""}
                        </span>
                        <span className="s" style={{ textAlign: "right" }}>
                          {e.currency === "THB" ? `≈ ${fmtKRW(e.krw)}` : `≈ ${fmtTHB(e.thb)}`}
                        </span>
                      </button>
                    ))}
                  </div>
                );
              })
            )}
          </section>
        </div>
      </div>
      {!draft && (
        <button className="fab" type="button" onClick={() => setDraft({})}>
          <IconPlusLine /> 지출 등록
        </button>
      )}
      <ExpenseSheet draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}
