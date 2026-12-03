import { useState } from "react";
import { IconPlusLine, IconTrashcanLine } from "@karrotmarket/react-monochrome-icon";
import { Checkbox } from "seed-design/ui/checkbox";
import type { AppState, CheckGroup, CheckPerson } from "../types";
import { useStore } from "../store";
import { uid } from "../lib/id";
import { parseYmd } from "../lib/format";
import { useConfirm } from "../components/ui";

export function Checklist() {
  const { state, update } = useStore();
  const { confirm, dialog } = useConfirm();
  const [hideDone, setHideDone] = useState(false);
  const [newGroup, setNewGroup] = useState("");
  const people = state.checkPeople ?? [];
  const [personId, setPersonId] = useState(people.find((p) => p.id === "eva")?.id ?? people[0]?.id);
  const person = people.find((p) => p.id === personId) ?? people[0];
  const groups = person?.groups ?? [];
  const isPlanner = person?.id === "eva";
  const stat = (p: CheckPerson) => {
    const items = p.groups.flatMap((g) => g.items);
    return { done: items.filter((i) => i.done).length, total: items.length };
  };

  // 일정 바텀시트에서 만든 할 일도 함께 모아 보여 준다
  const actTodos = state.days.flatMap((d) =>
    d.activities.flatMap((a) => a.checklist.map((c) => ({ ...c, day: d, activity: a }))),
  );

  // 일정별 할 일은 여행을 챙기는 표은빈 탭에서만 함께 센다
  const all = [...groups.flatMap((g) => g.items), ...(isPlanner ? actTodos : [])];
  const done = all.filter((c) => c.done).length;
  const pct = all.length ? done / all.length : 0;

  const setGroups = (fn: (groups: CheckGroup[]) => CheckGroup[] | void) =>
    update((d) => {
      const p = d.checkPeople?.find((x) => x.id === person?.id);
      if (!p) return;
      const r = fn(p.groups);
      if (r) p.groups = r;
    });
  const setGroup = (id: string, fn: (g: CheckGroup) => void) =>
    setGroups((gs) => {
      const g = gs.find((x) => x.id === id);
      if (g) fn(g);
    });

  const toggleActTodo = (activityId: string, itemId: string, v: boolean) =>
    update((d: AppState) => {
      for (const day of d.days)
        for (const a of day.activities)
          if (a.id === activityId) {
            const t = a.checklist.find((x) => x.id === itemId);
            if (t) t.done = v;
          }
    });

  return (
    <div className="screen">
      <header className="topbar">
        <h1 className="grow">체크리스트</h1>
      </header>
      <div className="seg" role="tablist" aria-label="가족별 체크리스트">
        {people.map((p) => {
          const st = stat(p);
          return (
            <button key={p.id} role="tab" aria-selected={p.id === person?.id} onClick={() => setPersonId(p.id)} className="seg-person">
              <span>{p.name}</span>
              <small>{st.total ? Math.round((st.done / st.total) * 100) : 0}%</small>
            </button>
          );
        })}
      </div>
      <div className="scroll" key={person?.id} style={{ paddingTop: 12 }}>
        <div className="page" style={{ paddingBottom: 32 }}>
          <section className="panel">
            <div className="muted">{person?.name} 준비 진행률</div>
            <div className="big-num">
              {done} / {all.length}
            </div>
            <div className="meter" role="meter" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="체크리스트 진행률">
              <i style={{ width: `${pct * 100}%` }} />
            </div>
            <label className="check-row" style={{ minHeight: 36 }}>
              <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
              <span>완료한 항목 숨기기</span>
            </label>
          </section>

          {groups.map((g) => (
            <GroupPanel
              key={g.id}
              group={g}
              hideDone={hideDone}
              onToggle={(itemId, v) =>
                setGroup(g.id, (x) => {
                  const t = x.items.find((i) => i.id === itemId);
                  if (t) t.done = v;
                })
              }
              onAdd={(text) => setGroup(g.id, (x) => void x.items.push({ id: uid(), text, done: false }))}
              onRemoveItem={(itemId) => setGroup(g.id, (x) => void (x.items = x.items.filter((i) => i.id !== itemId)))}
              onRemoveGroup={async () => {
                if (!(await confirm(`'${g.title}' 묶음을 삭제할까요?`, `안에 있는 항목 ${g.items.length}개도 함께 삭제돼요.`))) return;
                setGroups((gs) => gs.filter((x) => x.id !== g.id));
              }}
            />
          ))}

          {isPlanner && actTodos.length > 0 && (
            <section className="panel">
              <h3>
                일정별 할 일{" "}
                <span className="muted" style={{ fontWeight: 400 }}>
                  {actTodos.filter((t) => t.done).length}/{actTodos.length}
                </span>
              </h3>
              <p className="hint">일정 카드의 체크리스트에서 추가한 항목이에요.</p>
              {actTodos
                .filter((t) => !hideDone || !t.done)
                .map((t) => {
                  const p = parseYmd(t.day.date);
                  return (
                    <div key={t.id} className="check-row">
                      <div className="grow">
                        <Checkbox label={t.text} checked={t.done} onCheckedChange={(v) => toggleActTodo(t.activity.id, t.id, !!v)} />
                        <div className="muted" style={{ fontSize: 12, paddingLeft: 32 }}>
                          {p.md} ({p.dow}) {t.activity.title}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </section>
          )}

          <form
            className="inline-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newGroup.trim()) return;
              setGroups((gs) => [...gs, { id: uid(), title: newGroup.trim(), items: [] }]);
              setNewGroup("");
            }}
          >
            <input className="input" value={newGroup} onChange={(e) => setNewGroup(e.target.value)} placeholder="새 묶음 이름 (예: 면세점 쇼핑)" aria-label="새 묶음 이름" />
            <button className="btn" type="submit" disabled={!newGroup.trim()}>
              <IconPlusLine /> 묶음 추가
            </button>
          </form>
        </div>
      </div>
      {dialog}
    </div>
  );
}

function GroupPanel({
  group,
  hideDone,
  onToggle,
  onAdd,
  onRemoveItem,
  onRemoveGroup,
}: {
  group: CheckGroup;
  hideDone: boolean;
  onToggle: (itemId: string, v: boolean) => void;
  onAdd: (text: string) => void;
  onRemoveItem: (itemId: string) => void;
  onRemoveGroup: () => void;
}) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const doneCount = group.items.filter((i) => i.done).length;
  const visible = group.items.filter((i) => !hideDone || !i.done);
  return (
    <section className="panel">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <h3 style={{ margin: 0, flex: 1 }}>
          {group.title}{" "}
          <span className="muted" style={{ fontWeight: 400 }}>
            {doneCount}/{group.items.length}
          </span>
        </h3>
        {editing && (
          <button className="mini-btn" type="button" aria-label={`${group.title} 묶음 삭제`} onClick={onRemoveGroup}>
            <IconTrashcanLine />
          </button>
        )}
        <button className="group-edit" type="button" aria-pressed={editing} onClick={() => setEditing((x) => !x)}>
          {editing ? "완료" : "편집"}
        </button>
      </div>
      {group.items.length > 0 && visible.length === 0 && <p className="muted">모두 완료했어요.</p>}
      {visible.map((i) => (
        <div key={i.id} className="check-row">
          <div className="grow">
            <Checkbox label={i.text} checked={i.done} onCheckedChange={(v) => onToggle(i.id, !!v)} />
          </div>
          {editing && (
            <button className="mini-btn" type="button" aria-label={`${i.text} 삭제`} onClick={() => onRemoveItem(i.id)}>
              <IconTrashcanLine />
            </button>
          )}
        </div>
      ))}
      <form
        className="inline-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onAdd(text.trim());
          setText("");
        }}
      >
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="항목 추가" aria-label={`${group.title}에 항목 추가`} />
        <button className="btn" type="submit" disabled={!text.trim()}>
          <IconPlusLine /> 추가
        </button>
      </form>
    </section>
  );
}
