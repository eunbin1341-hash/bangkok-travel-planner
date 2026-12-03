import { useEffect, useState } from "react";
import { IconArrowRightArrowLeftLine, IconSquare2StackedLine, IconStarFill, IconStarLine } from "@karrotmarket/react-monochrome-icon";
import { useStore } from "../store";
import { translate, type Lang } from "../lib/translate";
import { fetchThbKrw } from "../lib/rates";
import { fetchBangkokWeather, weatherLabel, type Weather } from "../lib/weather";
import { fmtDateTime, fmtKRW, fmtTHB, parseYmd } from "../lib/format";
import { uid } from "../lib/id";
import { EMERGENCY_NUMBERS, PHRASES, SITUATION_EXAMPLES } from "../data/phrases";
import { copyText, useToast } from "../components/ui";

type Tab = "translate" | "rate" | "phrase" | "weather";
const TABS: { id: Tab; label: string }[] = [
  { id: "translate", label: "번역" },
  { id: "rate", label: "환율" },
  { id: "phrase", label: "회화" },
  { id: "weather", label: "날씨" },
];

export function Tools() {
  const [tab, setTab] = useState<Tab>("translate");
  return (
    <div className="screen">
      <header className="topbar">
        <h1 className="grow">여행 도구</h1>
      </header>
      <div className="seg" role="tablist" aria-label="여행 도구">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="scroll" key={tab} style={{ paddingTop: 16 }}>
        {tab === "translate" && <Translator />}
        {tab === "rate" && <RateCalc />}
        {tab === "phrase" && <Phrasebook />}
        {tab === "weather" && <WeatherView />}
      </div>
    </div>
  );
}

// ---------------- 번역 ----------------
/** MyMemory 무료(익명) 한도: 하루 5,000자, 요청 1회 500바이트. 횟수가 아니라 글자 수 기준. */
const MAX_BYTES = 500;
const byteLen = (t: string) => new TextEncoder().encode(t).length;

function Translator() {
  const { state, update } = useStore();
  const toast = useToast();
  const [from, setFrom] = useState<Lang>("ko");
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [err, setErr] = useState("");
  const to: Lang = from === "ko" ? "th" : "ko";
  const bytes = byteLen(text.trim());
  const tooLong = bytes > MAX_BYTES;

  const run = async (input = text) => {
    if (!input.trim()) return;
    if (byteLen(input.trim()) > MAX_BYTES) {
      setStatus("error");
      setErr("한 번에 500바이트까지만 번역돼요. 문장을 나눠서 번역해 주세요.");
      return;
    }
    setStatus("loading");
    setResult("");
    try {
      setResult(await translate(input.trim(), from, to));
      setStatus("idle");
    } catch (e) {
      setStatus("error");
      setErr(e instanceof Error ? e.message : "번역에 실패했어요.");
    }
  };

  const swap = () => {
    setFrom(to);
    if (result) {
      setText(result);
      setResult(text);
    }
  };

  const saved = state.savedPhrases;
  const isSaved = saved.some((s) => s.source === text.trim() && s.result === result);

  return (
    <div className="page">
      <section className="panel">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <strong>{from === "ko" ? "한국어" : "태국어"}</strong>
          <button className="icon-btn" type="button" aria-label="번역 방향 바꾸기" onClick={swap}>
            <IconArrowRightArrowLeftLine />
          </button>
          <strong>{to === "ko" ? "한국어" : "태국어"}</strong>
        </div>
        <textarea
          className="textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={from === "ko" ? "번역할 한국어를 입력하세요" : "ใส่ข้อความภาษาไทย"}
          lang={from}
        />
        <div className="hint" style={{ display: "flex", justifyContent: "space-between", color: tooLong ? "var(--c-error)" : undefined }}>
          <span>{tooLong ? "너무 길어요. 문장을 나눠 주세요." : "한 번에 500바이트까지 (한글 약 160자)"}</span>
          <span>
            {bytes} / {MAX_BYTES}
          </span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn primary" type="button" style={{ flex: 1, minHeight: 44 }} disabled={!text.trim() || tooLong || status === "loading"} onClick={() => run()}>
            {status === "loading" ? "번역 중…" : "번역하기"}
          </button>
          <button
            className="btn ghost"
            type="button"
            onClick={() => {
              setText("");
              setResult("");
              setStatus("idle");
            }}
          >
            지우기
          </button>
        </div>
        {status === "error" && <p className="err">{err}</p>}
        {result && (
          <>
            <div className="result-box" lang={to}>
              {result}
            </div>
            <div className="cand-actions">
              <button
                className="btn ghost"
                type="button"
                onClick={async () => toast((await copyText(result)) ? "번역 결과를 복사했어요" : "복사하지 못했어요")}
              >
                <IconSquare2StackedLine /> 복사
              </button>
              <button
                className="btn ghost"
                type="button"
                disabled={isSaved}
                onClick={() => {
                  update((d) => void d.savedPhrases.unshift({ id: uid(), from, source: text.trim(), result }));
                  toast("자주 쓰는 표현에 저장했어요", "positive");
                }}
              >
                <IconStarLine /> {isSaved ? "저장됨" : "표현 저장"}
              </button>
            </div>
            {to === "th" && (
              <p className="hint">
                자유 번역에는 태국어 발음 표기를 제공하지 않아요. 발음이 필요하면 회화 탭의 표현을 이용해 주세요.
              </p>
            )}
          </>
        )}
        <div className="hint">
          <p>
            <strong>무료 사용 한도: 하루 5,000자</strong> (횟수가 아니라 번역한 글자 수 기준이에요). 20자짜리 문장이면 하루 약 250번이에요.
          </p>
          <p>요청 1번당 최대 500바이트, 한글로 약 160자예요. 태국어도 비슷해요.</p>
        </div>
      </section>

      <section className="panel">
        <h3>상황별 예시</h3>
        <div className="chips">
          {SITUATION_EXAMPLES.map((s) => (
            <button
              key={s}
              className="chip"
              type="button"
              onClick={() => {
                setFrom("ko");
                setText(s);
                setResult("");
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h3>자주 쓰는 표현</h3>
        {saved.length === 0 ? (
          <p className="muted">번역 결과에서 "표현 저장"을 누르면 여기에 모여요.</p>
        ) : (
          saved.map((s) => (
            <div key={s.id} className="phrase">
              <div className="ko">{s.source}</div>
              <div className="th" lang={s.from === "ko" ? "th" : "ko"}>
                {s.result}
              </div>
              <div className="acts">
                <button className="mini-btn" type="button" aria-label="복사" onClick={async () => toast((await copyText(s.result)) ? "복사했어요" : "복사하지 못했어요")}>
                  <IconSquare2StackedLine />
                </button>
                <button
                  className="mini-btn"
                  type="button"
                  aria-label="저장 해제"
                  onClick={() => update((d) => void (d.savedPhrases = d.savedPhrases.filter((x) => x.id !== s.id)))}
                >
                  <IconStarFill />
                </button>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

// ---------------- 환율 ----------------
function RateCalc() {
  const { state, update } = useStore();
  const toast = useToast();
  const [dir, setDir] = useState<"THB" | "KRW">("THB");
  const [amount, setAmount] = useState("100");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  const refresh = async () => {
    setStatus("loading");
    try {
      const r = await fetchThbKrw();
      update((d) => void (d.rate = r));
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rate = state.rate?.thbToKrw;
  const amt = parseFloat(amount.replace(/,/g, "")) || 0;
  const out = rate ? (dir === "THB" ? amt * rate : amt / rate) : 0;
  const outText = dir === "THB" ? fmtKRW(out) : fmtTHB(Math.round(out * 100) / 100);

  return (
    <div className="page">
      <section className="panel">
        <label className="field">
          <span>{dir === "THB" ? "바트 (THB)" : "원 (KRW)"}</span>
          <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ fontSize: 22 }} />
        </label>
        <button className="btn ghost" type="button" onClick={() => setDir(dir === "THB" ? "KRW" : "THB")}>
          <IconArrowRightArrowLeftLine /> {dir === "THB" ? "THB → KRW" : "KRW → THB"}
        </button>
        {rate ? (
          <>
            <div className="big-num" aria-live="polite">
              {outText}
            </div>
            <button
              className="btn ghost"
              type="button"
              onClick={async () => toast((await copyText(outText)) ? "결과를 복사했어요" : "복사하지 못했어요")}
            >
              <IconSquare2StackedLine /> 결과 복사
            </button>
          </>
        ) : (
          <p className="muted">{status === "loading" ? "환율을 불러오는 중…" : "환율 정보가 없어요."}</p>
        )}
      </section>
      <section className="panel">
        <h3>환율 정보</h3>
        {state.rate ? (
          <dl className="kv">
            <dt>기준 환율</dt>
            <dd>1 THB = {state.rate.thbToKrw.toFixed(3)}원</dd>
            <dt>기준일</dt>
            <dd>{state.rate.date} (유럽중앙은행 고시 기준)</dd>
            <dt>불러온 시각</dt>
            <dd>{fmtDateTime(state.rate.fetchedAt)}</dd>
          </dl>
        ) : null}
        {status === "error" && (
          <p className="err">
            최신 환율을 불러오지 못했어요.{state.rate ? " 위 값은 마지막으로 정상 수신한 환율이에요." : ""}
          </p>
        )}
        <p className="hint">실제 환전소, 카드 결제 환율과는 차이가 있어요.</p>
        <button className="btn" type="button" onClick={refresh} disabled={status === "loading"}>
          새로고침
        </button>
      </section>
    </div>
  );
}

// ---------------- 회화 ----------------
function Phrasebook() {
  const { state, update } = useStore();
  const toast = useToast();
  const [cat, setCat] = useState<string>("fav");
  const favs = PHRASES.flatMap((c) => c.items).filter((p) => state.favoritePhraseIds.includes(p.id));
  const items = cat === "fav" ? favs : PHRASES.find((c) => c.id === cat)?.items ?? [];

  return (
    <div className="page">
      <div className="chips">
        <button className="chip" type="button" aria-pressed={cat === "fav"} onClick={() => setCat("fav")}>
          ★ 즐겨찾기 {favs.length ? favs.length : ""}
        </button>
        {PHRASES.map((c) => (
          <button key={c.id} className="chip" type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <section className="panel" style={{ gap: 0 }}>
        {items.length === 0 && <p className="muted">별표를 누른 표현이 여기에 모여요.</p>}
        {items.map((p) => {
          const fav = state.favoritePhraseIds.includes(p.id);
          return (
            <div key={p.id} className="phrase">
              <div className="ko">{p.ko}</div>
              <div className="th" lang="th">
                {p.th}
              </div>
              <div className="pron">{p.pron}</div>
              <div className="acts">
                <button className="mini-btn" type="button" aria-label={`${p.ko} 태국어 복사`} onClick={async () => toast((await copyText(p.th)) ? "태국어를 복사했어요" : "복사하지 못했어요")}>
                  <IconSquare2StackedLine />
                </button>
                <button
                  className="mini-btn star"
                  type="button"
                  aria-pressed={fav}
                  aria-label={fav ? "즐겨찾기 해제" : "즐겨찾기"}
                  onClick={() =>
                    update((d) => {
                      d.favoritePhraseIds = fav ? d.favoritePhraseIds.filter((x) => x !== p.id) : [...d.favoritePhraseIds, p.id];
                    })
                  }
                >
                  {fav ? <IconStarFill /> : <IconStarLine />}
                </button>
              </div>
            </div>
          );
        })}
      </section>
      <p className="hint">존댓말 끝맺음: 남성은 크랍(ครับ), 여성은 카(ค่ะ). 발음은 한국어 근사 표기예요.</p>
      {(cat === "sos" || cat === "fav") && (
        <section className="panel">
          <h3>긴급 연락처</h3>
          <dl className="kv nowrap">
            {EMERGENCY_NUMBERS.map((n) => (
              <div key={n.number} style={{ display: "contents" }}>
                <dt>{n.label}</dt>
                <dd>
                  <a href={`tel:${n.number.replace(/[^+\d]/g, "")}`}>{n.number}</a>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

// ---------------- 날씨 ----------------
function WeatherView() {
  const { state } = useStore();
  const [w, setW] = useState<Weather>();
  const [status, setStatus] = useState<"loading" | "idle" | "error">("loading");

  const load = () => {
    setStatus("loading");
    fetchBangkokWeather()
      .then((x) => {
        setW(x);
        setStatus("idle");
      })
      .catch(() => setStatus("error"));
  };
  useEffect(load, []);

  const tripDates = new Set(state.days.map((d) => d.date));
  const covered = w?.daily.some((d) => tripDates.has(d.date));
  const lastDay = w?.daily[w.daily.length - 1]?.date;

  return (
    <div className="page">
      {status === "error" && (
        <section className="panel">
          <p className="err">날씨 정보를 불러오지 못했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.</p>
          <button className="btn" type="button" onClick={load}>
            다시 시도
          </button>
        </section>
      )}
      {status === "loading" && !w && <p className="muted">방콕 날씨를 불러오는 중…</p>}
      {w && (
        <>
          <section className="panel">
            <div className="muted">방콕 지금</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
              <span className="big-num">{Math.round(w.current.temp)}°</span>
              <span style={{ fontSize: 18 }}>{weatherLabel(w.current.code)}</span>
            </div>
            <div className="muted">
              관측 {w.current.time.replace("T", " ")} (방콕 시간) · 업데이트 {fmtDateTime(w.fetchedAt)}
            </div>
          </section>
          <section className="panel">
            <h3>날짜별 예보</h3>
            {!covered && lastDay && (
              <p className="hint">
                예보는 최대 16일 뒤({lastDay})까지만 나와요. 여행 날짜(12.29~01.03) 예보는 출발 2주 전쯤부터 보여요.
              </p>
            )}
            <div className="weather-days">
              {w.daily.map((d) => {
                const p = parseYmd(d.date);
                return (
                  <div key={d.date} className="wday" data-trip={tripDates.has(d.date)}>
                    <span>
                      {p.md} ({p.dow})
                    </span>
                    <span>
                      {weatherLabel(d.code)}
                      {d.rain != null && <span className="muted"> · 강수 {d.rain}%</span>}
                    </span>
                    <span className="t">
                      {Math.round(d.min)}° / <b>{Math.round(d.max)}°</b>
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="hint">날씨: Open-Meteo</p>
          </section>
        </>
      )}
    </div>
  );
}
