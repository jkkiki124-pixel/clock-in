// 현금출납부 탭 — 월별 수입(수강료 자동 연동)·지출(재료비 등 수기 입력) 통합 장부, 인쇄 지원
import { useState } from "react";
import { C, TODAY } from "../constants.js";
import { Dialog, EmptyState } from "./ui.jsx";
import { HouseholdView } from "./HouseholdView.jsx";
import { FeeNoticeDialog } from "./FeeNoticeDialog.jsx";

// 지출 입력 시 바로 고를 수 있는 품목 (그 외 품목은 직접 입력)
const EXPENSE_ITEMS = ["월세", "전기세", "수도세", "국민연금", "의료보험", "현서학원비", "현도학원비"];
const METHODS = ["카드", "상품권", "입금", "제로페이", "현금", "기타"];

// 카드·제로페이 결제이거나 비고에 현금영수증이 적힌 건 (입금 등 나머지는 제외)
function isProofPayment(r) {
  return r.method === "카드" || r.method === "제로페이" || (r.note || "").includes("현금영수증");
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
  const [filter, setFilter] = useState("all"); // "all" | "proof"
  const [selectedIds, setSelectedIds] = useState(null); // null(전체) | 선택한 학생 id 배열
  const [pickerOpen, setPickerOpen] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState("ledger"); // "ledger" | "household"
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
    .filter((r) => filter === "all" || isProofPayment(r))
    .filter((r) => selectedIds === null || (r.source === "payment" && selectedIds.includes(r.studentId)))
    .sort((a, b) => a.date.localeCompare(b.date));

  const totalIncome = rows.filter((r) => r.type === "income").reduce((sum, r) => sum + (r.amount || 0), 0);
  const totalExpense = rows.filter((r) => r.type === "expense").reduce((sum, r) => sum + (r.amount || 0), 0);

  // 표를 한글·엑셀에 붙여넣을 수 있게 HTML 표 + 탭 구분 텍스트로 클립보드에 복사
  async function copyTable() {
    const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const notes = [];
    if (selectedIds !== null) notes.push(`(발췌본 — 선택한 학생 ${selectedIds.length}명, 전체 장부 아님)`);
    if (filter === "proof") notes.push("(카드·제로페이·현금영수증 결제분)");
    const head = ["일 자", "품 목", "수강생", "수 입", "지 출", "비 고"];
    const body = rows.map((r, i) => [
      i > 0 && rows[i - 1].date === r.date ? "" : formatDateCell(r.date, key), r.item, r.student,
      r.type === "income" ? r.amount.toLocaleString() : "",
      r.type === "expense" ? r.amount.toLocaleString() : "",
      [r.method, r.note].filter(Boolean).join(" · "),
    ]);
    const foot = ["", "합계", "", totalIncome.toLocaleString(), totalExpense.toLocaleString(), `순이익 ${(totalIncome - totalExpense).toLocaleString()}`];
    const cell = (tag, v) => `<${tag} style="border:1px solid #000;padding:4px 8px;text-align:center">${esc(v)}</${tag}>`;
    const tr = (cells, tag = "td") => `<tr>${cells.map((c) => cell(tag, c)).join("")}</tr>`;
    const html =
      `<p>${cursor.year} - ${pad(cursor.month)}</p>` +
      `<p style="text-align:center;font-size:18pt;font-weight:bold">현금출납부</p>` +
      notes.map((n) => `<p style="text-align:center">${esc(n)}</p>`).join("") +
      `<table style="border-collapse:collapse;border:1px solid #000">${tr(head, "th")}${body.map((b) => tr(b)).join("")}${tr(foot)}</table>`;
    const text = [`${cursor.year} - ${pad(cursor.month)}`, "현금출납부", ...notes, head.join("\t"), ...body.map((b) => b.join("\t")), foot.join("\t")].join("\n");

    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("표 복사 실패:", e);
      alert("복사에 실패했습니다. 브라우저의 클립보드 권한을 확인해주세요.");
    }
  }

  if (view === "household") return <HouseholdView onBack={() => setView("ledger")} />;

  return (
    <div className="cashbook-print-area">
      <style>{`
        .cashbook-table td + td, .cashbook-table th + th { border-left: 1px solid ${C.border}; }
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
        {selectedIds !== null && (
          <div style={{ fontSize: 12, textAlign: "center", marginTop: 2 }}>(발췌본 — 선택한 학생 {selectedIds.length}명, 전체 장부 아님)</div>
        )}
        {filter === "proof" && (
          <div style={{ fontSize: 12, textAlign: "center", marginTop: 2 }}>(카드·제로페이·현금영수증 결제분)</div>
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
        <button
          onClick={copyTable}
          style={{ padding: "10px 16px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.inkMuted, fontWeight: 600, fontSize: 14 }}
        >
          {copied ? "✅ 복사됨" : "📋 표 복사"}
        </button>
        <button
          onClick={() => setPickerOpen(true)}
          style={{ padding: "10px 16px", borderRadius: 10, border: `1px solid ${selectedIds === null ? C.border : C.accent}`, background: selectedIds === null ? C.surface : C.accent, color: selectedIds === null ? C.inkMuted : "#fff", fontWeight: 600, fontSize: 14 }}
        >
          👥 {selectedIds === null ? "학생 선택" : `선택 ${selectedIds.length}명`}
        </button>
        <button
          onClick={() => setNoticeOpen(true)}
          style={{ padding: "10px 16px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.inkMuted, fontWeight: 600, fontSize: 14 }}
        >
          💬 안내 문구
        </button>
        <button
          onClick={() => setView("household")}
          style={{ padding: "10px 16px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.inkMuted, fontWeight: 600, fontSize: 14 }}
        >
          📒 가계부
        </button>
      </div>

      <div className="cashbook-no-print" style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {[{ v: "all", label: "전체" }, { v: "proof", label: "카드·제로페이·현금영수증" }].map((opt) => (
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
                <th style={{ padding: "10px 10px", fontSize: 12, color: C.inkMuted, width: 48, textAlign: "center" }}>일 자</th>
                <th style={{ padding: "10px 10px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>품 목</th>
                <th style={{ padding: "10px 10px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>수강생</th>
                <th style={{ padding: "10px 10px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>수 입</th>
                <th style={{ padding: "10px 10px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>지 출</th>
                <th style={{ padding: "10px 10px", fontSize: 12, color: C.inkMuted, textAlign: "center" }}>비 고</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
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
                  <td style={{ padding: "8px 10px", textAlign: "center", fontSize: 13 }}>{i > 0 && rows[i - 1].date === r.date ? "" : formatDateCell(r.date, key)}</td>
                  <td style={{ padding: "8px 10px", fontSize: 13, textAlign: "center" }}>{r.item}</td>
                  <td style={{ padding: "8px 10px", fontSize: 13, color: C.inkMuted, textAlign: "center" }}>{r.student}</td>
                  <td style={{ padding: "8px 28px 8px 10px", fontSize: 13, color: C.green, fontWeight: 700, textAlign: "right", background: "rgba(46,125,50,0.07)" }}>{r.type === "income" ? r.amount.toLocaleString() : ""}</td>
                  <td style={{ padding: "8px 28px 8px 10px", fontSize: 13, color: C.accent, fontWeight: 700, textAlign: "right", background: "rgba(200,60,20,0.07)" }}>{r.type === "expense" ? r.amount.toLocaleString() : ""}</td>
                  <td style={{ padding: "8px 10px 8px 22px", fontSize: 12, color: C.inkMuted }}>{[r.method, r.note].filter(Boolean).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ background: C.bg, borderTop: `2px solid ${C.border}` }}>
                <td colSpan={3} style={{ padding: "10px 10px", fontSize: 13, fontWeight: 700, textAlign: "right" }}>합계</td>
                <td style={{ padding: "10px 28px 10px 10px", fontSize: 13, fontWeight: 700, color: C.green, textAlign: "right" }}>{totalIncome.toLocaleString()}</td>
                <td style={{ padding: "10px 28px 10px 10px", fontSize: 13, fontWeight: 700, color: C.accent, textAlign: "right" }}>{totalExpense.toLocaleString()}</td>
                <td style={{ padding: "10px 10px 10px 22px", fontSize: 12, fontWeight: 700 }}>순이익 {(totalIncome - totalExpense).toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {rows.length > 0 && (
        <SummaryTable rows={rows} totalIncome={totalIncome} totalExpense={totalExpense} />
      )}

      {pickerOpen && (
        <StudentPickerDialog
          candidates={paymentRows.map((r) => ({ id: r.studentId, name: r.student }))}
          selectedIds={selectedIds}
          onClose={() => setPickerOpen(false)}
          onApply={(ids) => { setSelectedIds(ids); setPickerOpen(false); }}
        />
      )}

      {noticeOpen && (
        <FeeNoticeDialog students={students} monthKey={key} onClose={() => setNoticeOpen(false)} />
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
        {type === "expense" && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {EXPENSE_ITEMS.map((name) => {
              const active = item === name;
              return (
                <button
                  key={name}
                  onClick={() => setItem(active ? "" : name)}
                  style={{
                    padding: "7px 12px", borderRadius: 8,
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
        )}
        <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="위에서 고르거나 직접 입력 (예: 수채화 물감)" style={inputStyle} />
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

// 출력할 학생을 고르는 창 — 이번 달에 수강료 기록이 있는 학생 목록에서 선택
function StudentPickerDialog({ candidates, selectedIds, onClose, onApply }) {
  const unique = candidates.filter((c, i) => candidates.findIndex((x) => x.id === c.id) === i);
  const [checked, setChecked] = useState(selectedIds === null ? unique.map((c) => c.id) : selectedIds);

  function toggle(id) {
    setChecked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  return (
    <Dialog onClose={onClose}>
      <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 6 }}>출력할 학생 선택</div>
      <div style={{ fontSize: 12, color: C.inkMuted, marginBottom: 12 }}>선택한 학생의 수강료만 표와 인쇄물에 나옵니다. 인쇄물에는 "발췌본"으로 표시됩니다.</div>
      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        <button onClick={() => setChecked(unique.map((c) => c.id))} style={{ flex: 1, padding: "8px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent", color: C.inkMuted, fontSize: 13 }}>전체 선택</button>
        <button onClick={() => setChecked([])} style={{ flex: 1, padding: "8px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent", color: C.inkMuted, fontSize: 13 }}>전체 해제</button>
      </div>
      <div style={{ maxHeight: 320, overflowY: "auto", border: `1px solid ${C.border}`, borderRadius: 8, marginBottom: 16 }}>
        {unique.map((c) => (
          <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderBottom: `1px solid ${C.border}`, fontSize: 14, cursor: "pointer" }}>
            <input type="checkbox" checked={checked.includes(c.id)} onChange={() => toggle(c.id)} />
            {c.name}
          </label>
        ))}
        {unique.length === 0 && <div style={{ padding: 16, fontSize: 13, color: C.inkMuted }}>이 달 수강료 기록이 없습니다.</div>}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={() => onApply(unique.every((c) => checked.includes(c.id)) ? null : checked)} style={{ flex: 1, padding: "12px", borderRadius: 10, border: "none", background: C.accent, color: "#fff", fontWeight: 700, fontSize: 14 }}>적용</button>
      </div>
    </Dialog>
  );
}

// 월 요약 — 수입(결제방법별)과 지출(품목별)을 좌우로 나란히 보여주는 화면 전용 표
function SummaryTable({ rows, totalIncome, totalExpense }) {
  function group(type, keyOf) {
    const map = new Map();
    rows.filter((r) => r.type === type).forEach((r) => {
      const k = keyOf(r) || "미지정";
      const cur = map.get(k) || { name: k, count: 0, sum: 0 };
      cur.count += 1;
      cur.sum += r.amount || 0;
      map.set(k, cur);
    });
    return [...map.values()].sort((a, b) => b.sum - a.sum);
  }
  const net = totalIncome - totalExpense;

  const box = { background: C.surface, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden" };
  const cell = { padding: "8px 12px", fontSize: 13, borderTop: `1px solid ${C.border}` };

  function Side({ title, tint, color, groups, total, emptyText }) {
    const count = groups.reduce((n, g) => n + g.count, 0);
    return (
      <div style={box}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: tint }}>
              <th style={{ padding: "9px 12px", fontSize: 13, textAlign: "left", color }}>{title}</th>
              <th style={{ padding: "9px 12px", fontSize: 12, textAlign: "right", color: C.inkMuted, width: 56 }}>건수</th>
              <th style={{ padding: "9px 12px", fontSize: 12, textAlign: "right", color: C.inkMuted, width: 100 }}>금액(원)</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.name}>
                <td style={cell}>{g.name}</td>
                <td style={{ ...cell, textAlign: "right", color: C.inkMuted }}>{g.count}건</td>
                <td style={{ ...cell, textAlign: "right", color }}>{g.sum.toLocaleString()}</td>
              </tr>
            ))}
            {groups.length === 0 && (
              <tr><td style={{ ...cell, color: C.inkMuted }} colSpan={3}>{emptyText}</td></tr>
            )}
          </tbody>
          <tfoot>
            <tr style={{ background: tint }}>
              <td style={{ ...cell, fontWeight: 700, borderTop: `2px solid ${C.border}` }}>합계</td>
              <td style={{ ...cell, textAlign: "right", fontWeight: 700, borderTop: `2px solid ${C.border}` }}>{count}건</td>
              <td style={{ ...cell, textAlign: "right", fontWeight: 700, color, borderTop: `2px solid ${C.border}` }}>{total.toLocaleString()}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    );
  }

  return (
    <div className="cashbook-no-print" style={{ marginTop: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 10, alignItems: "start" }}>
        <Side title="수입" tint="rgba(46,125,50,0.07)" color={C.green} groups={group("income", (r) => r.method)} total={totalIncome} emptyText="수입 없음" />
        <Side title="지출" tint="rgba(200,60,20,0.07)" color={C.accent} groups={group("expense", (r) => r.item)} total={totalExpense} emptyText="지출 없음" />
      </div>
      <div style={{ ...box, marginTop: 10, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", background: C.bg }}>
        <span style={{ fontWeight: 700, fontSize: 14 }}>순이익 (수입 − 지출)</span>
        <span style={{ fontWeight: 700, fontSize: 16, color: net < 0 ? C.accent : C.green }}>{net.toLocaleString()}원</span>
      </div>
    </div>
  );
}
