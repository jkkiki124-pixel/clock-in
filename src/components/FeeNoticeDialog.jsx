// 수강료 안내 문구를 학생별로 만들어 복사하는 창 (카톡에 붙여넣기용)
import { useState } from "react";
import { C } from "../constants.js";
import { Dialog } from "./ui.jsx";

const STORAGE_KEY = "feeNoticeTemplate";
const DEFAULT_TEMPLATE =
  "안녕하세요, 학부모님.\n{이름} 학생의 {월}월 수강료 {금액}원 안내드립니다.\n확인 부탁드립니다. 감사합니다.";

const COUNT_STORAGE_KEY = "feeNoticeTemplateCount";
const DEFAULT_COUNT_TEMPLATE =
  "안녕하세요, 학부모님.\n{이름} 학생의 1회차가 시작되었습니다.\n수강료는 {금액}원입니다.\n확인 부탁드립니다. 감사합니다.";

export function loadTemplate(isCount = false) {
  const key = isCount ? COUNT_STORAGE_KEY : STORAGE_KEY;
  const fallback = isCount ? DEFAULT_COUNT_TEMPLATE : DEFAULT_TEMPLATE;
  try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
}

export function fillTemplate(tpl, name, month, amount) {
  return tpl
    .replaceAll("{이름}", name)
    .replaceAll("{월}", String(month))
    .replaceAll("{금액}", (amount || 0).toLocaleString());
}

export function FeeNoticeDialog({ students, monthKey, onClose }) {
  const month = Number(monthKey.slice(5, 7));
  // 재원 중인 학생만, 이번 달 수강료를 아직 안 낸 학생을 먼저 체크
  const list = students
    .filter((s) => s.status !== "withdrawn")
    .map((s) => {
      const p = (s.payments || []).find((x) => x.month === monthKey);
      return { id: s.id, name: s.name, isCount: s.type === "횟수제", paid: !!(p && p.paid), amount: p?.amount ?? s.fee };
    })
    .sort((a, b) => a.paid - b.paid || a.name.localeCompare(b.name, "ko"));

  const [template, setTemplate] = useState(() => loadTemplate(false));
  const [countTemplate, setCountTemplate] = useState(() => loadTemplate(true));
  const [checked, setChecked] = useState(list.filter((x) => !x.paid).map((x) => x.id));
  const [copiedId, setCopiedId] = useState(null);

  function changeTemplate(v) {
    setTemplate(v);
    try { localStorage.setItem(STORAGE_KEY, v); } catch { /* 저장 실패는 무시 */ }
  }

  function changeCountTemplate(v) {
    setCountTemplate(v);
    try { localStorage.setItem(COUNT_STORAGE_KEY, v); } catch { /* 저장 실패는 무시 */ }
  }

  function toggle(id) {
    setChecked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  async function copy(item) {
    await navigator.clipboard.writeText(fillTemplate(item.isCount ? countTemplate : template, item.name, month, item.amount));
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  const shown = list.filter((x) => checked.includes(x.id));

  return (
    <Dialog onClose={onClose}>
      <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 6 }}>💬 {month}월 수강료 안내 문구</div>
      <div style={{ fontSize: 12, color: C.inkMuted, marginBottom: 8 }}>
        {"{이름} {월} {금액}"} 자리에 학생별 내용이 들어갑니다. 문구를 고치면 자동 저장됩니다.
      </div>
      <textarea
        value={template}
        onChange={(e) => changeTemplate(e.target.value)}
        rows={5}
        style={{ width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 14, marginBottom: 10, fontFamily: "inherit" }}
      />
      <div style={{ fontSize: 12, color: C.inkMuted, marginBottom: 6 }}>횟수제 학생 문구</div>
      <textarea
        value={countTemplate}
        onChange={(e) => changeCountTemplate(e.target.value)}
        rows={4}
        style={{ width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 14, marginBottom: 10, fontFamily: "inherit" }}
      />
      <div style={{ fontSize: 12, color: C.inkMuted, marginBottom: 6 }}>안내할 학생 (미납 학생이 먼저 체크됩니다)</div>
      <div style={{ maxHeight: 130, overflowY: "auto", border: `1px solid ${C.border}`, borderRadius: 8, marginBottom: 10 }}>
        {list.map((c) => (
          <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", borderBottom: `1px solid ${C.border}`, fontSize: 14, cursor: "pointer" }}>
            <input type="checkbox" checked={checked.includes(c.id)} onChange={() => toggle(c.id)} />
            {c.name}
            <span style={{ marginLeft: "auto", fontSize: 12, color: c.paid ? C.inkMuted : C.accent }}>{c.paid ? "납부" : "미납"}</span>
          </label>
        ))}
      </div>
      <div style={{ maxHeight: 200, overflowY: "auto" }}>
        {shown.map((c) => (
          <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: `1px solid ${C.border}`, fontSize: 13 }}>
            <span style={{ flex: 1 }}>{c.name}{c.isCount ? " · 횟수제" : ` · ${(c.amount || 0).toLocaleString()}원`}</span>
            <button onClick={() => copy(c)} style={{ padding: "6px 12px", borderRadius: 8, border: "none", background: copiedId === c.id ? C.inkMuted : C.accent, color: "#fff", fontWeight: 600, fontSize: 13 }}>
              {copiedId === c.id ? "✅ 복사됨" : "복사"}
            </button>
          </div>
        ))}
        {shown.length === 0 && <div style={{ fontSize: 13, color: C.inkMuted, padding: 8 }}>선택된 학생이 없습니다.</div>}
      </div>
    </Dialog>
  );
}
