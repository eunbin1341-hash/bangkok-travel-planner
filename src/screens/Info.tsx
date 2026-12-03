import { IconChevronLeftLine } from "@karrotmarket/react-monochrome-icon";
import type { AppState, Flight, Stay } from "../types";
import { isValidState, useStore } from "../store";
import { fmtDate, gmapsSearchUrl, parseYmd } from "../lib/format";
import { useConfirm, useToast } from "../components/ui";
import { getPhoto, putPhoto } from "../lib/db";
import { fmtDateTime } from "../lib/format";
import { getPass, getToken, publishShared, setPass, setToken, REPO } from "../lib/share";
import { syncNow, type SyncResult } from "../components/SharedSync";
import { useRef, useState } from "react";

export function Info({ onClose }: { onClose: () => void }) {
  const { state, update, replaceAll, resetToSeed } = useStore();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);

  const setFlight = (id: string, patch: Partial<Flight>) =>
    update((d) => {
      const f = d.flights.find((x) => x.id === id);
      if (f) Object.assign(f, patch);
    });
  const setStay = (id: string, patch: Partial<Stay>) =>
    update((d) => {
      const s = d.stays.find((x) => x.id === id);
      if (s) Object.assign(s, patch);
    });

  const exportJson = async () => {
    // 사진은 data URL 로 바꿔 한 파일에 담는다
    const photos: Record<string, string> = {};
    for (const p of state.days.flatMap((d) => d.activities).flatMap((a) => a.photos ?? [])) {
      const b = await getPhoto(p.id).catch(() => undefined);
      if (b)
        photos[p.id] = await new Promise<string>((res) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.readAsDataURL(b);
        });
    }
    const blob = new Blob([JSON.stringify({ ...state, photoData: photos }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bangkok-trip-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("백업 파일을 저장했어요", "positive");
  };

  const importJson = async (file: File) => {
    try {
      const { photoData, ...data } = JSON.parse(await file.text()) as AppState & { photoData?: Record<string, string> };
      if (!isValidState(data)) throw new Error("invalid");
      if (!(await confirm("백업을 불러올까요?", "지금 기기에 있는 일정, 메모, 사진, 지출이 백업 파일 내용으로 바뀌어요.", "불러오기"))) return;
      for (const [id, url] of Object.entries(photoData ?? {})) {
        const b = await (await fetch(url)).blob();
        await putPhoto(id, b);
      }
      replaceAll({ ...data, seeded: true });
      toast("백업을 불러왔어요", "positive");
    } catch {
      toast("올바른 백업 파일이 아니에요", "critical");
    }
  };

  const reset = async () => {
    if (!(await confirm("처음 상태로 되돌릴까요?", "수정한 일정, 메모, 사진, 지출, 예산이 모두 지워지고 Notion 초기 일정으로 다시 시작해요. 먼저 백업을 내보내는 걸 권해요.", "초기화"))) return;
    await resetToSeed();
    toast("초기 일정으로 되돌렸어요");
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="여행 정보">
      <header className="topbar" style={{ borderBottom: "1px solid var(--c-hairline-soft)" }}>
        <button className="icon-btn soft" type="button" aria-label="닫기" onClick={onClose}>
          <IconChevronLeftLine />
        </button>
        <h1 className="grow">여행 정보</h1>
      </header>
      <div className="scroll">
        <div className="page">
          <section className="panel">
            <h2>{state.trip.title}</h2>
            <dl className="kv">
              <dt>여행지</dt>
              <dd>태국 방콕 (Asia/Bangkok, 한국보다 2시간 느림)</dd>
              <dt>여행 기간</dt>
              <dd>
                {fmtDate(state.trip.startDate)} ~ {fmtDate(state.trip.endDate)}
              </dd>
              <dt>한국 도착</dt>
              <dd>{fmtDate(state.trip.homeArrivalDate)}</dd>
              <dt>통화</dt>
              <dd>KRW / THB</dd>
            </dl>
          </section>

          <section className="panel">
            <h2>항공편</h2>
            <dl className="kv">
              <dt>예약 상태</dt>
              <dd>{state.trip.bookingStatus}</dd>
              <dt>예약번호</dt>
              <dd>
                <input
                  className="input"
                  value={state.trip.bookingRef}
                  placeholder="예약번호 입력"
                  onChange={(e) => update((d) => void (d.trip.bookingRef = e.target.value))}
                  style={{ minHeight: 40, padding: "6px 10px" }}
                  aria-label="항공 예약번호"
                />
              </dd>
            </dl>
            {state.flights.map((f) => (
              <FlightCard key={f.id} f={f} onChange={(p) => setFlight(f.id, p)} />
            ))}
          </section>

          <section className="panel">
            <h2>숙소</h2>
            {state.stays.map((s) => (
              <StayCard key={s.id} s={s} onChange={(p) => setStay(s.id, p)} />
            ))}
          </section>

          <section className="panel">
            <h2>예약 관련 메모</h2>
            <textarea
              className="textarea"
              value={state.trip.memo}
              placeholder="픽업 예약, 투어 바우처, 연락처 등"
              onChange={(e) => update((d) => void (d.trip.memo = e.target.value))}
            />
          </section>

          <FamilyShare />

          <section className="panel">
            <h2>데이터 백업</h2>
            <p className="muted">
              데이터는 이 기기의 브라우저에만 저장돼요. 브라우저 데이터를 지우기 전이나 다른 가족 폰으로 옮길 때 백업 파일을 쓰세요.
            </p>
            <div className="cand-actions">
              <button className="btn" type="button" onClick={exportJson}>
                JSON 내보내기
              </button>
              <button className="btn" type="button" onClick={() => fileRef.current?.click()}>
                JSON 불러오기
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importJson(f);
                  e.target.value = "";
                }}
              />
            </div>
            <button className="btn danger" type="button" onClick={reset}>
              초기 일정으로 되돌리기
            </button>
          </section>
        </div>
      </div>
      {dialog}
    </div>
  );
}

function FlightCard({ f, onChange }: { f: Flight; onChange: (p: Partial<Flight>) => void }) {
  const dayDiff = f.arriveDate !== f.departDate;
  const dep = parseYmd(f.departDate);
  const arr = parseYmd(f.arriveDate);
  return (
    <div className="panel" style={{ background: "var(--c-surface-soft)", border: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <strong>{f.direction === "out" ? "출국편" : "귀국편"}</strong>
        <span className="muted">
          {f.airline} {f.flightNo}
        </span>
      </div>
      <div className="flight">
        <div>
          <div className="time">{f.departTime}</div>
          <div className="ap">{f.departAirport}</div>
          <div className="ap">
            {dep.md} ({dep.dow}) · {f.departTz}
          </div>
        </div>
        <div className="mid">→</div>
        <div className="end">
          <div className="time">
            {f.arriveTime}
            {dayDiff && <span className="plus1">+1</span>}
          </div>
          <div className="ap">{f.arriveAirport}</div>
          <div className="ap">
            {arr.md} ({arr.dow}) · {f.arriveTz}
          </div>
        </div>
      </div>
      {dayDiff && <p className="hint">출발일과 도착일이 달라요. {arr.md}({arr.dow}) 아침 한국 도착이에요.</p>}
      {f.memo && <p className="hint">{f.memo}</p>}
      <details className="edit">
        <summary>항공편 정보 수정</summary>
        <div className="edit-grid">
          <div className="row2">
            <Field label="항공사" value={f.airline} onChange={(v) => onChange({ airline: v })} />
            <Field label="편명" value={f.flightNo} onChange={(v) => onChange({ flightNo: v })} />
          </div>
          <div className="row2">
            <Field label="출발일" type="date" value={f.departDate} onChange={(v) => onChange({ departDate: v })} />
            <Field label="출발 시각 (현지)" type="time" value={f.departTime} onChange={(v) => onChange({ departTime: v })} />
          </div>
          <div className="row2">
            <Field label="도착일" type="date" value={f.arriveDate} onChange={(v) => onChange({ arriveDate: v })} />
            <Field label="도착 시각 (현지)" type="time" value={f.arriveTime} onChange={(v) => onChange({ arriveTime: v })} />
          </div>
          <Field label="항공권 번호" value={f.ticketNo} onChange={(v) => onChange({ ticketNo: v })} />
          <Field label="탑승객" value={f.passengers} onChange={(v) => onChange({ passengers: v })} placeholder="이름만 (여권 정보는 넣지 마세요)" />
          <Field label="수하물" value={f.baggage} onChange={(v) => onChange({ baggage: v })} placeholder="예: 위탁 15kg" />
          <Field label="메모" value={f.memo} onChange={(v) => onChange({ memo: v })} />
        </div>
      </details>
    </div>
  );
}

function StayCard({ s, onChange }: { s: Stay; onChange: (p: Partial<Stay>) => void }) {
  const ci = parseYmd(s.checkIn);
  const co = parseYmd(s.checkOut);
  const nights = Math.round((new Date(co.y, co.m - 1, co.d).getTime() - new Date(ci.y, ci.m - 1, ci.d).getTime()) / 86400000);
  return (
    <div className="panel" style={{ background: "var(--c-surface-soft)", border: 0 }}>
      <strong>{s.name}</strong>
      <dl className="kv">
        <dt>체크인</dt>
        <dd>
          {ci.md} ({ci.dow})
        </dd>
        <dt>체크아웃</dt>
        <dd>
          {co.md} ({co.dow}) · {nights}박
        </dd>
        <dt>주소</dt>
        <dd>
          <a href={gmapsSearchUrl(s.address || `${s.name} Bangkok`)} target="_blank" rel="noreferrer">
            {s.address || "Google 지도에서 숙소 찾기"}
          </a>
        </dd>
        {s.bookingRef && (
          <>
            <dt>예약번호</dt>
            <dd>{s.bookingRef}</dd>
          </>
        )}
        {s.contact && (
          <>
            <dt>연락처</dt>
            <dd>{s.contact}</dd>
          </>
        )}
        {s.memo && (
          <>
            <dt>메모</dt>
            <dd>{s.memo}</dd>
          </>
        )}
      </dl>
      <details className="edit">
        <summary>숙소 정보 수정</summary>
        <div className="edit-grid">
          <Field label="숙소명" value={s.name} onChange={(v) => onChange({ name: v })} />
          <Field label="주소" value={s.address} onChange={(v) => onChange({ address: v })} />
          <div className="row2">
            <Field label="체크인" type="date" value={s.checkIn} onChange={(v) => onChange({ checkIn: v })} />
            <Field label="체크아웃" type="date" value={s.checkOut} onChange={(v) => onChange({ checkOut: v })} />
          </div>
          <Field label="예약번호" value={s.bookingRef} onChange={(v) => onChange({ bookingRef: v })} />
          <Field label="연락처" value={s.contact} onChange={(v) => onChange({ contact: v })} />
          <Field label="메모" value={s.memo} onChange={(v) => onChange({ memo: v })} />
        </div>
      </details>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input className="input" type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function FamilyShare() {
  const { state, update } = useStore();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [token, setTok] = useState(getToken);
  const [pass, setPw] = useState(getPass);
  const [tokenInput, setTokenInput] = useState("");
  const [passInput, setPassInput] = useState("");
  const [busy, setBusy] = useState("");
  const v = state.sharedVersion;
  const latest = useRef(state);
  latest.current = state;

  const check = async () => {
    setBusy("확인 중…");
    const r = await syncNow(() => latest.current, update);
    setBusy("");
    const msg: Record<SyncResult, string> = {
      none: "아직 공유된 일정이 없어요",
      latest: r.photos ? `공유 사진 ${r.photos}장을 받았어요` : "이미 최신 일정이에요",
      updated: "최신 일정으로 업데이트했어요",
      nopass: "가족 비밀번호를 먼저 저장해 주세요",
      wrongpass: "가족 비밀번호가 맞지 않아요",
      error: "업데이트를 확인하지 못했어요. 인터넷 연결을 확인해 주세요.",
    };
    toast(msg[r.result], r.result === "updated" ? "positive" : r.result === "wrongpass" || r.result === "error" ? "critical" : undefined);
  };

  const send = async () => {
    if (
      !(await confirm(
        "가족에게 업데이트를 보낼까요?",
        "이 기기의 일정, 메모, 사진, 항공, 숙소(예약번호, 연락처 포함), 경비를 가족 비밀번호로 암호화해서 보내요. 1~2분 뒤 가족이 앱을 열면 받아져요.",
        "보내기",
      ))
    )
      return;
    setBusy("준비 중…");
    try {
      const f = await publishShared(latest.current, token, pass, setBusy);
      update((d) => {
        d.sharedVersion = f.version;
        d.sharedExpenseIds = f.data.expenses.map((e) => e.id);
      });
      toast("보냈어요. 1~2분 뒤 가족 폰에 반영돼요", "positive");
    } catch (e) {
      toast(e instanceof Error ? e.message : "보내지 못했어요", "critical");
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="panel">
      <h2>가족 공유</h2>
      <p className="muted">
        앱을 열 때마다 eva가 보낸 최신 일정을 자동으로 받아요. 사람별 체크리스트와 이 폰에서 등록한 지출, 사진은 그대로 남아요.
      </p>
      <dl className="kv nowrap">
        <dt>받은 일정</dt>
        <dd>{v ? `${fmtDateTime(v)} 업데이트` : "아직 없음"}</dd>
        <dt>가족 비밀번호</dt>
        <dd>{pass ? "저장됨" : "없음"}</dd>
      </dl>

      {pass ? (
        <button className="btn" type="button" onClick={check} disabled={!!busy}>
          {busy && !token ? busy : "지금 업데이트 확인"}
        </button>
      ) : (
        <form
          className="inline-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (passInput.trim().length < 8) return;
            setPass(passInput.trim());
            setPw(passInput.trim());
            setPassInput("");
            toast("가족 비밀번호를 저장했어요", "positive");
          }}
        >
          <input
            className="input"
            type="password"
            autoComplete="off"
            value={passInput}
            onChange={(e) => setPassInput(e.target.value)}
            placeholder="가족 비밀번호 (8자 이상)"
            aria-label="가족 비밀번호"
          />
          <button className="btn" type="submit" disabled={passInput.trim().length < 8}>
            저장
          </button>
        </form>
      )}

      {token ? (
        <>
          <button className="btn primary" type="button" onClick={send} disabled={!!busy || !pass} style={{ minHeight: 48 }}>
            {busy || "가족에게 업데이트 보내기"}
          </button>
          {!pass && <p className="hint">보내려면 가족 비밀번호를 먼저 저장해 주세요.</p>}
        </>
      ) : (
        <details className="edit">
          <summary>관리자 설정 (일정을 보내는 사람만)</summary>
          <div className="edit-grid">
            <p className="hint">
              GitHub에서 {REPO} 레포의 Contents 읽기/쓰기 권한만 있는 fine-grained 토큰을 만들어 붙여 넣으세요. 토큰은 이 기기에만 저장되고 백업 파일에도 들어가지 않아요.
            </p>
            <input
              className="input"
              type="password"
              autoComplete="off"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="github_pat_..."
              aria-label="GitHub 토큰"
            />
            <button
              className="btn"
              type="button"
              disabled={!tokenInput.trim()}
              onClick={() => {
                setToken(tokenInput.trim());
                setTok(tokenInput.trim());
                setTokenInput("");
                toast("관리자 토큰을 저장했어요", "positive");
              }}
            >
              저장
            </button>
          </div>
        </details>
      )}
      {(token || pass) && (
        <button
          className="btn text"
          type="button"
          onClick={() => {
            setToken("");
            setTok("");
            setPass("");
            setPw("");
            toast("이 기기에서 비밀번호와 토큰을 지웠어요");
          }}
        >
          이 기기에서 비밀번호, 토큰 지우기
        </button>
      )}
      {dialog}
    </section>
  );
}
