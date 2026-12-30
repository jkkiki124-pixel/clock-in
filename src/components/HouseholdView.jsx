// 개인 가계부 화면 — 월별 개인 지출(주유·식대·쇼핑 등) 입력과 분류별 합계, 현금출납부와 분리
import { useState } from "react";
import { C, TODAY } from "../constants.js";
import { Dialog, EmptyState } from "./ui.jsx";
import { useHousehold } from "../hooks/useHousehold.js";

const CATEGORIES = ["주유", "식대", "쇼핑", "통신비", "병원비", "현서학원비", "현도학원비", "기타"];

function pad(n) { return String(n).padStart(2, "0"); }

export function HouseholdView({ onBack }) {
  const { entries, addEntry, updateEntry, deleteEntry } = useHousehold();
  const [cursor, setCursor] = useState({ year: TODAY.getFullYear(), month: TODAY.getMonth() + 1 });
  const [formInfo, setFormInfo] = useState(null); // null | "new" | entry 객체(수정)
  const key = `${cursor.year}-${pad(cursor.month)}`;

  function moveMonth(delta) {
    setCursor((c) => {
      let m = c.month + delta;
      let y = c.year;
      if (m < 1) { m = 12; y -= 1; }
      if (m > 12) { m = 1; y += 1; }
      return { year: y, month: m };
    });
  }

  const rows = entries.filter((e) => e.date && e.date.slice(0, 7) === key);
  const total = rows.reduce((sum, r) => sum + (r.amount || 0), 0);

  // 분류별 합계 (금액 큰 순)
  const byCategory = [];
  rows.forEach((r) => {
    const found = byCategory.find((g) => g.name === r.category);
    if (found) { found.count += 1; found.sum += r.amount || 0; }
    else byCategory.push({ name: r.category, count: 1, sum: r.amount || 0 });
  });
  byCategory.sort((a, b) => b.sum - a.sum);

  const navBtn = { background: "none", border: `1px solid ${C.border}`, borderRadius: 8, padding: "6px 14px", color: C.inkMuted, fontSize: 18 };
  const th = { padding: "10px 10px", fontSize: 12, color: C.inkMuted, textAlign: "center", background: C.bg };
  const td = { padding: "8px 10px", fontSize: 13, borderTop: `1px solid ${C.border}` };

  return (
    <div>
      <button
        onClick={onBack}
        style={{ padding: "8px 14px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.inkMuted, fontWeight: 600, fontSize: 13, marginBottom: 10 }}
      >
        ← 현금출납부
      </button>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: C.surface, borderRadius: 12, padding: "12px 16px", border: `1px solid ${C.border}` }}>
        <button onClick={() => moveMonth(-1)} style={navBtn}>‹</button>
        <div style={{ fontWeight: 700, fontSize: 17 }}>{cursor.year}년 {cursor.month}월 가계부</div>
        <button onClick={() => moveMonth(1)} style={navBtn}>›</button>
      </div>

      <div style={{ margin: "10px 0" }}>
        <button
          onClick={() => setFormInfo("new")}
          style={{ padding: "10px 16px", borderRadius: 10, border: "none", background: C.accent, color: "#fff", fontWeight: 700, fontSize: 14 }}
        >
          + 입력
        </button>
      </div>

      {rows.length === 0 ? (
        <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}` }}>
          <EmptyState text="이 달 기록이 없습니다." />
        </div>
      ) : (
        <>
          <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ ...th, width: 56 }}>일 자</th>
                  <th style={th}>분 류</th>
                  <th style={th}>메 모</th>
                  <th style={th}>금 액</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} onClick={() => setFormInfo(r)} style={{ cursor: "pointer" }}>
                    <td style={{ ...td, textAlign: "center" }}>{i > 0 && rows[i - 1].date === r.date ? "" : Number(r.date.slice(8, 10))}</td>
                    <td style={{ ...td, textAlign: "center", fontWeight: 600 }}>{r.category}</td>
                    <td style={{ ...td, color: C.inkMuted }}>{r.memo}</td>
                    <td style={{ ...td, textAlign: "right", paddingRight: 28, fontWeight: 700, color: C.accent }}>{r.amount.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: C.bg }}>
                  <td colSpan={3} style={{ ...td, textAlign: "right", fontWeight: 700, borderTop: `2px solid ${C.border}` }}>합계</td>
                  <td style={{ ...td, textAlign: "right", paddingRight: 28, fontWeight: 700, color: C.accent, borderTop: `2px solid ${C.border}` }}>{total.toLocaleString()}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden", marginTop: 10 }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: "left" }}>분류별 합계</th>
                  <th style={{ ...th, width: 60 }}>건수</th>
                  <th style={{ ...th, width: 110 }}>금액(원)</th>
                </tr>
              </thead>
              <tbody>
                {byCategory.map((g) => (
                  <tr key={g.name}>
                    <td style={td}>{g.name}</td>
                    <td style={{ ...td, textAlign: "right", color: C.inkMuted }}>{g.count}건</td>
                    <td style={{ ...td, textAlign: "right", fontWeight: 700, color: C.accent }}>{g.sum.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {formInfo && (
        <EntryDialog
          entry={formInfo === "new" ? null : formInfo}
          defaultDate={`${key}-${pad(TODAY.getFullYear() === cursor.year && TODAY.getMonth() + 1 === cursor.month ? TODAY.getDate() : 1)}`}
          onClose={() => setFormInfo(null)}
          onSave={(data) => {
            if (formInfo === "new") addEntry(data);
            else updateEntry(formInfo.id, data);
            setFormInfo(null);
          }}
          onDelete={formInfo !== "new" ? () => { deleteEntry(formInfo.id); setFormInfo(null); } : null}
        />
      )}
    </div>
  );
}

function EntryDialog({ entry, defaultDate, onClose, onSave, onDelete }) {
  const [date, setDate] = useState(entry?.date || defaultDate);
  const [category, setCategory] = useState(entry?.category || "");
  const [amount, setAmount] = useState(entry?.amount ?? "");
  const [memo, setMemo] = useState(entry?.memo || "");

  const label = { fontSize: 13, fontWeight: 600, color: C.inkMuted, marginBottom: 6 };
  const inputStyle = { width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 14, outline: "none", background: C.bg, boxSizing: "border-box" };

  function handleSave() {
    if (!category || !amount) return;
    onSave({ date, category, amount: Number(amount), memo: memo.trim() });
  }

  return (
    <Dialog>
      <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 20 }}>{entry ? "가계부 항목 수정" : "가계부 항목 입력"}</div>

      <div style={{ marginBottom: 14 }}>
        <div style={label}>날짜</div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} onClick={(e) => e.target.showPicker?.()} style={{ ...inputStyle, cursor: "pointer" }} />
      </div>

      <div style={{ marginBottom: 14 }}>
        <div style={label}>분류</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {CATEGORIES.map((name) => {
            const active = category === name;
            return (
              <button
                key={name}
                onClick={() => setCategory(active ? "" : name)}
                style={{
                  padding: "8px 14px", borderRadius: 8,
                  border: "1px solid " + (active ? C.accent : C.border),
                  background: active ? C.accent : "transparent",
                  color: active ? "#fff" : C.inkMuted,
                  fontWeight: 600, fontSize: 13,
                }}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ marginBottom: 14 }}>
        <div style={label}>금액</div>
        <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} style={inputStyle} />
      </div>

      <div style={{ marginBottom: 22 }}>
        <div style={label}>메모 (선택)</div>
        <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 점심, 주유소 이름" style={inputStyle} />
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        {onDelete && (
          <button onClick={onDelete} style={{ flex: 1, padding: "12px", borderRadius: 10, border: `1px solid ${C.accent}`, background: "none", color: C.accent, fontWeight: 600, fontSize: 14 }}>삭제</button>
        )}
        <button onClick={onClose} style={{ flex: 1, padding: "12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.inkMuted, fontWeight: 600, fontSize: 14 }}>닫기</button>
        <button onClick={handleSave} style={{ flex: 1, padding: "12px", borderRadius: 10, border: "none", background: C.accent, color: "#fff", fontWeight: 700, fontSize: 14 }}>저장</button>
      </div>
    </Dialog>
  );
}
