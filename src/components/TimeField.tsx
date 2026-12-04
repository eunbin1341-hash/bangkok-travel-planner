import { useState } from "react";
import { IconXmarkLine } from "@karrotmarket/react-monochrome-icon";

/** 오전/오후를 직접 고르는 시간 입력. 값은 24시간 "HH:MM" (비우면 ""). */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  const h24 = m ? Number(m[1]) : undefined;
  const min = m ? Number(m[2]) : undefined;
  const [pendingPm, setPendingPm] = useState(false);
  const pm = h24 !== undefined ? h24 >= 12 : pendingPm;
  const h12 = h24 !== undefined ? (h24 % 12 === 0 ? 12 : h24 % 12) : undefined;

  const emit = (isPm: boolean, hour12: number, minute: number) => {
    const h = (hour12 % 12) + (isPm ? 12 : 0);
    onChange(`${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
  };
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  if (min !== undefined && !minutes.includes(min)) minutes.push(min), minutes.sort((a, b) => a - b);

  return (
    <div className="field time-field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="time-row">
        <div className="ampm" role="radiogroup" aria-label={`${label} 오전 오후`}>
          {[false, true].map((isPm) => (
            <button
              key={String(isPm)}
              type="button"
              role="radio"
              aria-checked={pm === isPm}
              onClick={() => {
                setPendingPm(isPm);
                if (h12 !== undefined) emit(isPm, h12, min ?? 0);
              }}
            >
              {isPm ? "오후" : "오전"}
            </button>
          ))}
        </div>
        <select
          className="select"
          aria-label={`${label} 시`}
          value={h12 ?? ""}
          onChange={(e) => (e.target.value ? emit(pm, Number(e.target.value), min ?? 0) : onChange(""))}
        >
          <option value="">시</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
            <option key={h} value={h}>
              {h}시
            </option>
          ))}
        </select>
        <select
          className="select"
          aria-label={`${label} 분`}
          value={min ?? ""}
          disabled={h12 === undefined}
          onChange={(e) => h12 !== undefined && emit(pm, h12, Number(e.target.value))}
        >
          {h12 === undefined && <option value="">분</option>}
          {minutes.map((mm) => (
            <option key={mm} value={mm}>
              {String(mm).padStart(2, "0")}분
            </option>
          ))}
        </select>
        {value && (
          <button type="button" className="time-clear" aria-label={`${label} 지우기`} onClick={() => onChange("")}>
            <IconXmarkLine />
          </button>
        )}
      </div>
    </div>
  );
}
