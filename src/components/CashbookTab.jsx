// 현금출납부 탭 — 월별 수입(수강료 자동 연동)·지출(재료비 등 수기 입력) 통합 장부, 인쇄 지원
import { useState } from "react";
import { C, TODAY } from "../constants.js";
import { Dialog, EmptyState } from "./ui.jsx";

const METHODS = ["카드", "상품권", "입금", "제로페이", "현금", "현금영수증", "기타"];

// 현금영수증 건 (결제방법이 현금영수증이거나, 예전처럼 비고에 적어둔 건)
function isCashReceipt(r) {
  return r.method === "현금영수증" || (r.note || "").includes("현금영수증");
}

// 카드·제로페이·현금영수증 건 (입금 등 나머지는 제외)
function isProofPayment(r) {
  return r.method === "카드" || r.method === "제로페이" || isCashReceipt(r);
}

function pad(n) { return String(n).padStart(2, "0"); }
function monthKey(year, month) { return `${year}-${pad(month)}`; }
// 그 달(currentKey) 표에 들어있지만 실제 결제일이 다른 달인 경우, "11/18"처럼 월/일로 표시
function formatDateCell(dateStr, currentKey) {
  const day = Number(dateStr.slice(8, 10));
  if (dateStr.slice(0, 7) === currentKey) return String(day);
  const month = Number(dateStr.slice(5, 7));
  return `${month}/${day}`;
}

export function CashbookTab({ students, entries, addEntry, updateEntry, deleteEntry, onSelectStudent }) {
  const [cursor, setCursor] = useState({ year: TODAY.getFullYear(), month: TODAY.getMonth() + 1 });
  const [filter, setFilter] = useState("all"); // "all" | "proof" | "receipt"
  const [formInfo, setFormInfo] = useState(null); // null | "new" | entry 객체(수정)
  const key = monthKey(cursor.year, cursor.month);

  function moveMonth(delta) {
    setCursor((c) => {
      let m = c.month + delta;
      let y = c.year;
      if (m < 1) { m = 12; y -= 1; }
      if (m > 12) { m = 1; y += 1; }
      return { year: y, month: m };
    });
  }

  // 수강료 탭에서 결제 완료 처리된 내역을 수입 행으로 자동 변환
  const paymentRows = [];
  students.forEach((s) => {
    (s.payments || []).forEach((p) => {
      if (p.month === key && p.paid) {
        paymentRows.push({
          id: `pay-${s.id}-${p.month}`,
          date: p.paidAt || `${key}-01`,
          item: "수강료",
          student: s.name,
          type: "income",
          amount: p.amount ?? s.fee,
          method: p.method || "",
          note: p.note || "",
          source: "payment",
          studentId: s.id,
        });
      }
    });
  });

  const manualRows = entries
    .filter((e) => e.date && e.date.slice(0, 7) === key)
    .map((e) => ({ ...e, student: "", source: "manual" }));

  const rows = [...paymentRows, ...manualRows]
    .filter((r) => filter === "all" || (filter === "proof" ? isProofPayment(r) : isCashReceipt(r)))
    .sort((a, b) => a.date.localeCompare(b.date));

  const totalIncome = rows.filter((r) => r.type === "income").reduce((sum, r) => sum + (r.amount || 0), 0);
  const totalExpense = rows.filter((r) => r.type === "expense").reduce((sum, r) => sum + (r.amount || 0), 0);

  return (
    <div className="cashbook-print-area">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .cashbook-print-area, .cashbook-print-area * { visibility: visible; }
          .cashbook-print-area { position: absolute; left: 0; top: 0; width: 100%; }
          .cashbook-no-print { display: none !important; }
          .cashbook-print-header { display: block !important; }
          .cashbook-table, .cashbook-table th, .cashbook-table td {
            border: 1px solid #000 !important;
            color: #000 !important;
            background: #fff !important;
          }
          .cashbook-table th { font-weight: 700 !important; }
        }
      `}</style>

      {/* 교육청 제출용 서식 — 화면에는 숨기고 인쇄할 때만 표시 */}
      <div className="cashbook-print-header" style={{ display: "none", marginBottom: 14 }}>
        <div style={{ fontSize: 14 }}>{cursor.year} - {pad(cursor.month)}</div>
        <div style={{ fontSize: 22, fontWeight: 700, textAlign: "center", marginTop: 4 }}>현금출납부</div>
        {filter !== "all" && (
          <div style={{ fontSize: 12, textAlign: "center", marginTop: 2 }}>
            {filter === "proof" ? "(카드·제로페이·현금영수증 결제분)" : "(현금영수증 결제분)"}
          </div>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: C.surface, borderRadius: 12, padding: "12px 16px", border: `1px solid ${C.border}` }}>
        <button className="cashbook-no-print" onClick={() => moveMonth(-1)} style={{ background: "none", border: `1px solid ${C.border}`, borderRadius: 8, padding: "6px 14px", color: C.inkMuted, fontSize: 18 }}>‹</button>
        <div style={{ fontWeight: 700, fontSize: 17 }}>{cursor.year}년 {cursor.month}월 현금출납부</div>
        <button className="cashbook-no-print" onClick={() => moveMonth(1)} style={{ background: "none", border: `1px solid ${C.border}`, borderRadius: 8, padding: "6px 14px", color: C.inkMuted, fontSize: 18 }}>›</button>
      </div>

      <div className="cashbook-no-print" style={{ display: "flex", gap: 8, margin: "10px 0" }}>
        <button
          onClick={() => setFormInfo("new")}
          style={{ padding: "10px 16px", borderRadius: 10, border: "none", background: C.accent, color: "#fff", fontWeight: 700, fontSize: 14 }}
        >
          + 입력
        </button>
        <button
          onClick={() => window.print()}
          style={{ padding: "10px 16px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.inkMuted, fontWeight: 600, fontSize: 14 }}
        >
          🖨️ 인쇄
        </button>
      </div>

      <div className="cashbook-no-print" style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
        {[{ v: "all", label: "전체" }, { v: "proof", label: "카드·제로페이·현금영수증" }, { v: "receipt", label: "현금영수증만" }].map((opt) => (
          <button
            key={opt.v}
            onClick={() => setFilter(opt.v)}
            style={{
              padding: "8px 14px", borderRadius: 20,
              border: "1px solid " + (filter === opt.v ? C.accent : C.border),
              background: filter === opt.v ? C.accent : "transparent",
              color: filter === opt.v ? "#fff" : C.inkMuted,
              fontWeight: 600, fontSize: 13,
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}` }}>
          <EmptyState text={filter === "all" ? "이 달 기록이 없습니다." : "이 달 해당 결제 내역이 없습니다."} />
        </div>
      ) : (
        <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden" }}>
          <table className="cashbook-table" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: C.bg, borderBottom: `2px solid ${C.border}` }}>
                <th style={{ padding: "10px 4px", fontSize: 12, color: C.inkMuted, width: 48, textAlign: "center" }}>일 자</th>
                <th style={{ padding: "10px 4px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>품 목</th>
                <th style={{ padding: "10px 4px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>수강생</th>
                <th style={{ padding: "10px 4px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>수 입</th>
                <th style={{ padding: "10px 4px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>지 출</th>
                <th style={{ padding: "10px 4px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>비 고</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => {
                    if (r.source === "payment") {
                      const student = students.find((s) => s.id === r.studentId);
                      if (student) onSelectStudent(student);
                    } else {
                      setFormInfo(r);
                    }
                  }}
                  style={{ borderBottom: `1px solid ${C.border}`, cursor: "pointer" }}
                >
                  <td style={{ padding: "8px 4px", textAlign: "center", fontSize: 13 }}>{formatDateCell(r.date, key)}</td>
                  <td style={{ padding: "8px 4px", fontSize: 13 }}>{r.item}</td>
                  <td style={{ padding: "8px 4px", fontSize: 13, color: C.inkMuted }}>{r.student}</td>
                  <td style={{ padding: "8px 4px", fontSize: 13, color: C.green, textAlign: "right" }}>{r.type === "income" ? r.amount.toLocaleString() : ""}</td>
                  <td style={{ padding: "8px 4px", fontSize: 13, color: C.accent, textAlign: "right" }}>{r.type === "expense" ? r.amount.toLocaleString() : ""}</td>
                  <td style={{ padding: "8px 4px", fontSize: 12, color: C.inkMuted }}>{[r.method, r.note].filter(Boolean).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ background: C.bg, borderTop: `2px solid ${C.border}` }}>
                <td colSpan={3} style={{ padding: "10px 4px", fontSize: 13, fontWeight: 700, textAlign: "right" }}>합계</td>
                <td style={{ padding: "10px 4px", fontSize: 13, fontWeight: 700, color: C.green, textAlign: "right" }}>{totalIncome.toLocaleString()}</td>
                <td style={{ padding: "10px 4px", fontSize: 13, fontWeight: 700, color: C.accent, textAlign: "right" }}>{totalExpense.toLocaleString()}</td>
                <td style={{ padding: "10px 4px", fontSize: 12, fontWeight: 700 }}>순이익 {(totalIncome - totalExpense).toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>
        </div>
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
  const [type, setType] = useState(entry?.type || "expense");
  const [item, setItem] = useState(entry?.item || "");
  const [amount, setAmount] = useState(entry?.amount ?? "");
  const [method, setMethod] = useState(entry?.method || "");
  const [note, setNote] = useState(entry?.note || "");

  const inputStyle = { width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 14, outline: "none", background: C.bg, boxSizing: "border-box" };

  function handleSave() {
    if (!item.trim() || !amount) return;
    onSave({ date, type, item: item.trim(), amount: Number(amount), method, note: note.trim() });
  }

  return (
    <Dialog>
      <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 20 }}>{entry ? "현금출납부 항목 수정" : "현금출납부 항목 입력"}</div>

      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {[{ v: "expense", label: "지출" }, { v: "income", label: "수입" }].map((opt) => (
          <button
            key={opt.v}
            onClick={() => setType(opt.v)}
            style={{
              flex: 1, padding: "10px", borderRadius: 8,
              border: "1px solid " + (type === opt.v ? C.accent : C.border),
              background: type === opt.v ? C.accent : "transparent",
              color: type === opt.v ? "#fff" : C.inkMuted,
              fontWeight: 700, fontSize: 14,
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.inkMuted, marginBottom: 6 }}>날짜</div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} onClick={(e) => e.target.showPicker?.()} style={{ ...inputStyle, cursor: "pointer" }} />
      </div>

      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.inkMuted, marginBottom: 6 }}>품목</div>
        <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="예: 수채화 물감, 월세, 보조요원 급여" style={inputStyle} />
      </div>

      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.inkMuted, marginBottom: 6 }}>금액</div>
        <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} style={inputStyle} />
      </div>

      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.inkMuted, marginBottom: 6 }}>결제 방법 (선택)</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {METHODS.map((mth) => {
            const active = method === mth;
            return (
              <button
                key={mth}
                onClick={() => setMethod(active ? "" : mth)}
                style={{
                  padding: "8px 14px", borderRadius: 8,
                  border: "1px solid " + (active ? C.accent : C.border),
                  background: active ? C.accent : "transparent",
                  color: active ? "#fff" : C.inkMuted,
                  fontWeight: 600, fontSize: 13,
                }}
              >
                {mth}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: C.inkMuted, marginBottom: 6 }}>비고 (선택)</div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="상세 메모" style={inputStyle} />
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        {onDelete && (
          <button onClick={onDelete} style={{ flex: 1, padding: "12px", borderRadius: 10, border: `1px solid ${C.accent}`, background: "none", color: C.accent, fontWeight: 600, fontSize: 14 }}>
            삭제
          </button>
        )}
        <button onClick={onClose} style={{ flex: 1, padding: "12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.inkMuted, fontWeight: 600, fontSize: 14 }}>
          닫기
        </button>
        <button onClick={handleSave} style={{ flex: 1, padding: "12px", borderRadius: 10, border: "none", background: C.accent, color: "#fff", fontWeight: 700, fontSize: 14 }}>
          저장
        </button>
      </div>
    </Dialog>
  );
}
