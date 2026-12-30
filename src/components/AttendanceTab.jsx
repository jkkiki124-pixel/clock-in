// 출석부 탭 — 주간 그리드 뷰 + 달력 뷰 (보강 체크 지원, 요일/성인반 분류 필터, 달력 상세는 2열 그리드)
// ★ 요일 판정은 day_config_history 이력 기반(getDaysAt)으로 계산 — 과거 요일 변경/퇴원 이후에도 그 시점 기준 정확히 표시
import { useState, useMemo, Fragment } from "react";
import { C, TODAY, CLASS_FILTERS, timeLabel, fmtDate, fmtFullDate, getWeekDates, KR_HOLIDAYS_2026 } from "../constants.js";
import { SummaryCard, EmptyState } from "./ui.jsx";

// 학년 문자열을 정렬 가능한 숫자로 변환 (나이순 → 초등 → 중고등 → 기타)
function gradeSortKey(grade) {
  const se = grade.match(/^(\d+)세$/);
  if (se) return Number(se[1]);
  const cho = grade.match(/^초(\d+)/);
  if (cho) return 100 + Number(cho[1]);
  const jung = grade.match(/^중(\d+)/);
  if (jung) return 200 + Number(jung[1]);
  const go = grade.match(/^고(\d+)/);
  if (go) return 300 + Number(go[1]);
  return 400;
}

// 주간 출석부 요일 분류 탭
const DAY_FILTERS = CLASS_FILTERS;

function matchesDayFilter(student, filterId) {
  if (filterId === "전체") return true;
  if (filterId === "토요일") return student.classType !== "성인반" && student.days.includes("토");
  return (student.classType || "초등부") === filterId;
}

// 재원 시작일(activeFrom)/퇴원일(withdrawnAt) 기준으로 특정 날짜에 출석부 표시 대상인지 판정
function isActiveOnDate(student, dateStr) {
  if (student.status === "withdrawn") {
    // 퇴원한 경우, 퇴원일까지의 기록만 표시. 퇴원일이 없으면(구버전 데이터) 표시 안 함
    return !!student.withdrawnAt && dateStr <= student.withdrawnAt;
  }
  return !student.activeFrom || dateStr >= student.activeFrom;
}

export function AttendanceTab({ students, weekDates, weekOffset, setWeekOffset, toggleAttendance, onSelectStudent, notes, addNote, updateNote, deleteNote, getDaysAt }) {
  const [viewMode, setViewMode] = useState("week");
  const [calMonth, setCalMonth] = useState({ year: TODAY.getFullYear(), month: TODAY.getMonth() });
  // 주간 출석부는 재원생만, 달력 보기는 퇴원생 포함(과거 출석 기록 보존)
  const sortedStudents = [...students].filter((s) => s.status !== "withdrawn").sort((a, b) => gradeSortKey(a.grade) - gradeSortKey(b.grade));
  const sortedAllStudents = [...students].sort((a, b) => gradeSortKey(a.grade) - gradeSortKey(b.grade));

  return (
    <div>
      <div style={{ position: "sticky", top: 100, zIndex: 30, background: C.bg, paddingBottom: 8 }}>
        <div style={{ display: "flex", background: C.surface, borderRadius: 10, padding: 4, border: `1px solid ${C.border}`, gap: 4 }}>
          {[{ id: "week", label: "📋 주간 출석부" }, { id: "calendar", label: "📅 달력 보기" }].map((v) => (
            <button
              key={v.id}
              onClick={() => setViewMode(v.id)}
              style={{
                flex: 1, padding: "9px 8px", borderRadius: 7, border: "none",
                background: viewMode === v.id ? C.accent : "transparent",
                color: viewMode === v.id ? "#fff" : C.inkMuted,
                fontWeight: viewMode === v.id ? 700 : 500, fontSize: 14, transition: "all 0.15s",
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        {viewMode === "week" && (
          <WeekView
            students={sortedStudents}
            weekDates={weekDates}
            weekOffset={weekOffset}
            setWeekOffset={setWeekOffset}
            toggleAttendance={toggleAttendance}
            onSelectStudent={onSelectStudent}
            getDaysAt={getDaysAt}
          />
        )}
        {viewMode === "calendar" && (
          <CalendarView
            students={sortedAllStudents}
            calMonth={calMonth}
            setCalMonth={setCalMonth}
            toggleAttendance={toggleAttendance}
            onSelectStudent={onSelectStudent}
            notes={notes}
            addNote={addNote}
            updateNote={updateNote}
            deleteNote={deleteNote}
            getDaysAt={getDaysAt}
          />
        )}
      </div>
    </div>
  );
}

function WeekView({ students, weekDates, weekOffset, setWeekOffset, toggleAttendance, onSelectStudent, getDaysAt }) {
  const todayStr = fmtFullDate(TODAY);
  const weekLabel = `${weekDates[0].getMonth() + 1}/${weekDates[0].getDate()} ~ ${weekDates[6].getMonth() + 1}/${weekDates[6].getDate()}`;
  const DAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"];
  const [dayFilter, setDayFilter] = useState("전체");
  const [sortMode, setSortMode] = useState("age"); // "age" 나이순 | "time" 시간순
  const filteredStudents = students
    .filter((s) => matchesDayFilter(s, dayFilter))
    .filter((s) => weekDates.some((d) => isActiveOnDate(s, fmtFullDate(d))));
  // 시간순: 수업 시간이 있는 학생을 빠른 순으로 먼저, 시간이 없는 학생은 뒤로 (같으면 기존 나이순 유지)
  // 기준 요일: 토요일 버튼을 눌렀거나 오늘이 토요일이면 토요일 시간, 아니면 평일 시간
  const useSat = dayFilter === "토요일" || (dayFilter === "전체" && TODAY.getDay() === 6);
  const timeOf = (s) => (useSat ? s.classTimeSat : s.classTime);
  if (sortMode === "time") {
    filteredStudents.sort((a, b) => (timeOf(a) ?? 99) - (timeOf(b) ?? 99));
  }

  return (
    <div>
      <div style={{ position: "sticky", top: 150, zIndex: 20, background: C.bg, paddingBottom: 8 }}>
        <NavBar
          label={weekLabel}
          subLabel={weekOffset === 0 ? "이번 주" : null}
          onPrev={() => setWeekOffset((w) => w - 1)}
          onNext={() => setWeekOffset((w) => w + 1)}
          onReset={weekOffset !== 0 ? () => setWeekOffset(0) : null}
          resetLabel="이번 주로"
        />

        <div style={{ display: "flex", gap: 6, overflowX: "auto", marginTop: 8, paddingBottom: 2 }}>
          {DAY_FILTERS.map((f) => {
            const active = dayFilter === f;
            return (
              <button
                key={f}
                onClick={() => setDayFilter(f)}
                style={{
                  padding: "8px 14px", borderRadius: 20, whiteSpace: "nowrap",
                  border: "1px solid " + (active ? C.accent : C.border),
                  background: active ? C.accent : C.surface,
                  color: active ? "#fff" : C.inkMuted,
                  fontWeight: 600, fontSize: 13, flexShrink: 0,
                }}
              >
                {f}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, margin: "12px 0 12px 4px", fontSize: 13, color: C.inkMuted }}>
        <span>💡 수업 요일이 아닌 칸을 클릭하면 <b style={{ color: C.yellow }}>보강</b>으로 표시됩니다</span>
        <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
          {[{ id: "age", label: "나이순" }, { id: "time", label: "시간순" }].map((o) => (
            <button
              key={o.id}
              onClick={() => setSortMode(o.id)}
              style={{
                padding: "5px 12px", borderRadius: 14, fontSize: 12, fontWeight: 600,
                border: "1px solid " + (sortMode === o.id ? C.accent : C.border),
                background: sortMode === o.id ? C.accent : C.surface,
                color: sortMode === o.id ? "#fff" : C.inkMuted,
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {filteredStudents.length === 0 ? (
        <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}` }}>
          <EmptyState text="해당하는 학생이 없습니다." />
        </div>
      ) : (
        <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden" }}>
          <div style={{ display: "grid", gridTemplateColumns: "120px repeat(7, 1fr)", borderBottom: `2px solid ${C.border}`, background: C.bg }}>
            <div style={{ padding: "10px 8px", fontSize: 13, color: C.inkMuted, fontWeight: 600, textAlign: "center" }}>학생</div>
            {weekDates.map((d, i) => {
              const isToday = fmtFullDate(d) === todayStr;
             const isSun = i === 6;
             const isSat = i === 5;

              return (
                <div key={i} style={{ padding: "8px 2px", textAlign: "center", background: isToday ? C.accentLight : "transparent", borderLeft: `1px solid ${C.border}` }}>
                  <div style={{ fontSize: 12, color: isToday ? C.accent : isSun ? "#E04040" : isSat ? C.blue : C.inkMuted, fontWeight: 700 }}>{DAY_NAMES[i]}</div>
                  <div style={{ fontSize: 14, fontWeight: isToday ? 700 : 600, color: isToday ? C.accent : C.ink }}>{fmtDate(d)}</div>
                </div>
              );
            })}
          </div>

          {filteredStudents.map((student, idx) => {
            const t = timeOf(student) ?? null;
            // 시간순일 때 시간이 바뀌는 지점마다 구분 줄을 넣어 같은 시간끼리 묶어서 보여준다
            const showHeader = sortMode === "time" && (idx === 0 || (timeOf(filteredStudents[idx - 1]) ?? null) !== t);
            return (
              <Fragment key={student.id}>
                {showHeader && (
                  <div style={{ padding: "6px 12px", fontSize: 13, fontWeight: 800, color: C.accent, background: C.accentLight, borderTop: idx === 0 ? "none" : `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>
                    {t ? timeLabel(t) : "시간 미정"}
                  </div>
                )}
                <WeekRow
                  student={student}
                  weekDates={weekDates}
                  todayStr={todayStr}
                  onToggle={toggleAttendance}
                  onSelect={onSelectStudent}
                  isLast={idx === filteredStudents.length - 1}
                  getDaysAt={getDaysAt}
                />
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WeekRow({ student, weekDates, todayStr, onToggle, onSelect, isLast, getDaysAt }) {
  const DAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "120px repeat(7, 1fr)", borderBottom: isLast ? "none" : `1px solid ${C.border}`, background: C.surface }}>
      <div onClick={() => onSelect(student)} style={{ padding: "6px 8px", cursor: "pointer", display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", alignContent: "center", columnGap: 5, rowGap: 2, borderRight: `1px solid ${C.border}` }}>
        <span style={{ fontWeight: 600, fontSize: 15 }}>{student.name}</span>
        <span style={{ fontSize: 12, color: C.inkMuted }}>{student.grade}</span>
        {(student.type === "횟수제" || student.type === "월정액") && (
          <div style={{ flexBasis: "100%", textAlign: "center" }}>
            {student.type === "횟수제" && (
              <div style={{ fontSize: 12, fontWeight: 700, color: C.green, background: C.greenLight, borderRadius: 4, padding: "1px 4px", display: "inline-block" }}>
                {student.totalSessions}회
              </div>
            )}
            {student.type === "월정액" && (
              <div style={{ fontSize: 11, color: C.blue, background: C.blueLight, borderRadius: 4, padding: "1px 4px", display: "inline-block" }}>월정액</div>
            )}
          </div>
        )}
      </div>

      {weekDates.map((d, i) => {
        const dateStr = fmtFullDate(d);
        const dayName = DAY_NAMES[i];

        if (!isActiveOnDate(student, dateStr)) {
          return <div key={i} style={{ borderLeft: `1px solid ${C.border}`, minHeight: 44 }} />;
        }

        const daysAtDate = getDaysAt ? getDaysAt(student, dateStr) : student.days;
        const isScheduled = daysAtDate.includes(dayName);
        const status = student.attendance[dateStr]; // true | "makeup" | undefined
        const isChecked = status === true;
        const isMakeup = status === "makeup";
        const isToday = dateStr === todayStr;
        const cycle = (student.type === "횟수제" && (isChecked || isMakeup)) ? student.sessionNumbers?.[dateStr] : null;

        return (
          <div
            key={i}
            style={{
              borderLeft: `1px solid ${C.border}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
              background: isToday && !isChecked && !isMakeup ? "#fffaf9" : isChecked ? C.greenLight : isMakeup ? C.yellowLight : isScheduled ? "#fafafa" : "transparent",
              cursor: "pointer",
              minHeight: 44, transition: "background 0.1s",
            }}
            onClick={() => onToggle(student.id, dateStr, !isScheduled)}
          >
            {isChecked ? <span style={{ fontSize: 24 }}>✅</span>
              : isMakeup ? <span style={{ fontSize: 13, fontWeight: 700, color: C.yellow }}>보강</span>
              : isScheduled ? <span style={{ fontSize: 22, color: C.border }}>○</span>
              : <span style={{ color: "#ddd", fontSize: 14 }}>—</span>}
            {cycle !== null && cycle !== undefined && <span style={{ fontSize: 10, fontWeight: 700, color: C.inkMuted, marginTop: 2 }}>{cycle}회</span>}
          </div>
        );
      })}
    </div>
  );
}

function CalendarView({ students, calMonth, setCalMonth, toggleAttendance, onSelectStudent, notes, addNote, updateNote, deleteNote, getDaysAt }) {
  const { year, month } = calMonth;
  const [selectedDate, setSelectedDate] = useState(null);
  const todayStr = fmtFullDate(TODAY);

  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
  const lastDate = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(firstDay).fill(null), ...Array.from({ length: lastDate }, (_, i) => i + 1)];
  const isCurrentMonth = year === TODAY.getFullYear() && month === TODAY.getMonth();

  function changeMonth(delta) {
    const d = new Date(year, month + delta, 1);
    setCalMonth({ year: d.getFullYear(), month: d.getMonth() });
    setSelectedDate(null);
  }

  function daysAt(student, dateStr) {
    return getDaysAt ? getDaysAt(student, dateStr) : student.days;
  }

  function getDateInfo(day) {
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const krDay = ["월","화","수","목","금","토","일"][(new Date(year, month, day).getDay() + 6) % 7];
    const activeStudents = students.filter((s) => isActiveOnDate(s, dateStr));
    const scheduled = activeStudents.filter((s) => daysAt(s, dateStr).includes(krDay));
    const attended = activeStudents.filter((s) => s.attendance[dateStr]);
    const makeupCount = activeStudents.filter((s) => s.attendance[dateStr] === "makeup").length;
    return { dateStr, krDay, scheduled, attended, makeupCount };
  }

  const selectedInfo = useMemo(() => {
    if (!selectedDate) return null;
    const [y, m2, d] = selectedDate.split("-").map(Number);
    const krDay = ["월","화","수","목","금","토","일"][(new Date(y, m2 - 1, d).getDay() + 6) % 7];
    const activeStudents = students.filter((s) => isActiveOnDate(s, selectedDate));
    const scheduled = activeStudents.filter((s) => daysAt(s, selectedDate).includes(krDay));
    const regular = scheduled.filter((s) => s.classType !== "성인반");
    const adults = scheduled.filter((s) => s.classType === "성인반");
    // 그 날 실제로 출석(true) 기록이 있는 모든 학생 — 요일이 바뀌었거나 퇴원했어도 과거 기록은 그대로 표시
    const allAttendees = activeStudents.filter((s) => s.attendance[selectedDate] === true);
    const regularAttended = allAttendees.filter((s) => s.classType !== "성인반");
    const adultAttended = allAttendees.filter((s) => s.classType === "성인반");
    // 보강 출석도 예정된(scheduled) 명단과 무관하게 실제 기록 기준
    const makeupAttendees = activeStudents.filter((s) => s.attendance[selectedDate] === "makeup");
    return {
      krDay,
      scheduled,
      attended: allAttendees,
      regularAttended,
      regularNotAttended: regular.filter((s) => s.attendance[selectedDate] !== true),
      adultAttended,
      adultNotAttended: adults.filter((s) => s.attendance[selectedDate] !== true),
      makeupAttendees,
    };
  }, [selectedDate, students]);

  const selectedNotes = selectedDate ? (notes[selectedDate] || []) : [];

  return (
    <div>
      <NavBar
        label={`${year}년 ${month + 1}월`}
        subLabel={isCurrentMonth ? "이번 달" : null}
        onPrev={() => changeMonth(-1)}
        onNext={() => changeMonth(1)}
        onReset={!isCurrentMonth ? () => { setCalMonth({ year: TODAY.getFullYear(), month: TODAY.getMonth() }); setSelectedDate(fmtFullDate(TODAY)); } : null}
        resetLabel="오늘로"
      />

      <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden", margin: "12px 0" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", borderBottom: `1px solid ${C.border}`, background: C.bg }}>
          {["월","화","수","목","금","토","일"].map((d, i) => (
            <div key={d} style={{ textAlign: "center", padding: "8px 2px", fontSize: 13, fontWeight: 700, color: i===6 ? "#E04040" : i===5 ? C.blue : C.inkMuted }}>{d}</div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}>
          {cells.map((day, idx) => {
            if (!day) return <div key={`e${idx}`} style={{ minHeight: 110, borderRight: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }} />;
            const info = getDateInfo(day);
            const isToday = info.dateStr === todayStr;
            const isSelected = info.dateStr === selectedDate;
            const colIdx = idx % 7;
            const holiday = KR_HOLIDAYS_2026[info.dateStr];
            const noteList = notes[info.dateStr] || [];

            return (
              <div key={day} onClick={() => setSelectedDate(isSelected ? null : info.dateStr)}
                style={{ minHeight: 110, padding: "6px 4px", borderRight: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}`, cursor: "pointer", background: isSelected ? C.accentLight : isToday ? "#fffaf8" : C.surface, transition: "background 0.12s" }}
              >
                <div style={{ fontSize: 14, fontWeight: isToday ? 700 : 500, marginBottom: 4, display: "flex", alignItems: "center", gap: 3, color: isToday ? C.accent : holiday ? "#E04040" : colIdx===6 ? "#E04040" : colIdx===5 ? C.blue : C.ink }}>
                  {day}{isToday && <span style={{ width: 5, height: 5, borderRadius: "50%", background: C.accent, display: "inline-block" }} />}
                </div>
                {holiday && (
                  <div style={{ fontSize: 10, color: "#E04040", fontWeight: 600, marginBottom: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {holiday}
                  </div>
                )}
                {noteList.map((n) => (
                  <div key={n.id} style={{ fontSize: 10, color: C.blue, fontWeight: 600, marginBottom: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    📝 {n.note}
                  </div>
                ))}
                {(info.scheduled.length > 0 || info.attended.length > 0) && (
                  <div style={{ fontSize: 11, color: C.inkMuted, marginTop: 3 }}>
                    <span style={{ color: C.green, fontWeight: 700 }}>{info.attended.length}</span>/{info.scheduled.length}
                  </div>
                )}
                {info.makeupCount > 0 && (
                  <div style={{ fontSize: 10, color: C.yellow, fontWeight: 700, marginTop: 1 }}>
                    보강 {info.makeupCount}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ marginBottom: 12, padding: "0 4px" }}>
        <div style={{ fontSize: 13, color: C.inkMuted }}>날짜를 탭하면 상세 확인</div>
      </div>

      {selectedDate && selectedInfo && (
        <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden" }}>
          <div style={{ background: C.accent, color: "#fff", padding: "12px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{selectedDate.replace(/-/g, ".")} ({selectedInfo.krDay})</div>
              <div style={{ fontSize: 14, opacity: 0.85, marginTop: 2 }}>출석 {selectedInfo.attended.length}명 / 예정 {selectedInfo.scheduled.length}명</div>
              {KR_HOLIDAYS_2026[selectedDate] && (
                <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, background: "rgba(255,255,255,0.2)", display: "inline-block", padding: "2px 8px", borderRadius: 6 }}>
                  🎌 {KR_HOLIDAYS_2026[selectedDate]}
                </div>
              )}
            </div>
            <button onClick={() => setSelectedDate(null)} style={{ background: "rgba(255,255,255,0.2)", border: "none", borderRadius: 6, padding: "4px 10px", color: "#fff", fontSize: 16 }}>✕</button>
          </div>

          <div style={{ padding: "12px 16px", borderBottom: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: C.inkMuted, marginBottom: 6 }}>메모 (방학, 휴원 등)</div>
            {selectedNotes.map((n) => (
              <MemoRow key={n.id} note={n} onUpdate={updateNote} onDelete={deleteNote} />
            ))}
            <MemoNewRow dateStr={selectedDate} onAdd={addNote} />
          </div>

          {selectedInfo.scheduled.length === 0 && selectedInfo.makeupAttendees.length === 0 && selectedInfo.attended.length === 0
            ? <EmptyState text="이 날은 수업 예정 학생이 없습니다." />
            : (
              <>
                {selectedInfo.regularAttended.length > 0 && (
                  <div style={{ padding: "10px 16px" }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.green, marginBottom: 8 }}>✅ 출석 완료</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      {selectedInfo.regularAttended.map((s) => (
                        <DayRow key={s.id} student={s} dateStr={selectedDate} checked onToggle={toggleAttendance} onSelect={onSelectStudent} />
                      ))}
                    </div>
                  </div>
                )}
                {selectedInfo.regularNotAttended.length > 0 && (
                  <div style={{ padding: "10px 16px" }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.inkMuted, marginBottom: 8 }}>○ 미출석</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      {selectedInfo.regularNotAttended.map((s) => (
                        <DayRow key={s.id} student={s} dateStr={selectedDate} checked={false} onToggle={toggleAttendance} onSelect={onSelectStudent} />
                      ))}
                    </div>
                  </div>
                )}
                {(selectedInfo.adultAttended.length > 0 || selectedInfo.adultNotAttended.length > 0) && (
                  <div style={{ padding: "10px 16px" }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.blue, marginBottom: 8 }}>🧑 성인반</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      {selectedInfo.adultAttended.map((s) => (
                        <DayRow key={s.id} student={s} dateStr={selectedDate} checked onToggle={toggleAttendance} onSelect={onSelectStudent} />
                      ))}
                      {selectedInfo.adultNotAttended.map((s) => (
                        <DayRow key={s.id} student={s} dateStr={selectedDate} checked={false} onToggle={toggleAttendance} onSelect={onSelectStudent} />
                      ))}
                    </div>
                  </div>
                )}
                {selectedInfo.makeupAttendees.length > 0 && (
                  <div style={{ padding: "10px 16px 16px" }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.yellow, marginBottom: 8 }}>🔁 보강 ({selectedInfo.makeupAttendees.length}명)</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      {selectedInfo.makeupAttendees.map((s) => (
                        <DayRow key={s.id} student={s} dateStr={selectedDate} checked isMakeup onToggle={toggleAttendance} onSelect={onSelectStudent} />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )
          }
        </div>
      )}
    </div>
  );
}

// 기존 메모 한 줄 (수정 가능, ✕ 누르면 삭제)
function MemoRow({ note, onUpdate, onDelete }) {
  const [value, setValue] = useState(note.note);

  function save() {
    if (value !== note.note) onUpdate(note.id, value);
  }

  return (
    <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
        style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 13, boxSizing: "border-box" }}
      />
      <button
        onClick={() => onDelete(note.id)}
        style={{ width: 32, height: 32, flexShrink: 0, borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.inkMuted, fontSize: 14 }}
      >
        ✕
      </button>
    </div>
  );
}

// 맨 아래 항상 떠 있는 빈 입력칸 — Enter 치면 메모 추가 후 다시 빈칸으로
function MemoNewRow({ dateStr, onAdd }) {
  const [value, setValue] = useState("");

  function submit() {
    if (!value.trim()) return;
    onAdd(dateStr, value);
    setValue("");
  }

  return (
    <input
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
      placeholder="메모 입력 후 Enter (예: 여름방학, 임시휴원)"
      style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 13, boxSizing: "border-box" }}
    />
  );
}

function DayRow({ student, dateStr, checked, isMakeup, onToggle, onSelect }) {
  const cycle = (student.type === "횟수제" && checked) ? student.sessionNumbers?.[dateStr] : null;
  const accentColor = isMakeup ? C.yellow : C.green;
  const accentBg = isMakeup ? C.yellowLight : C.greenLight;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 10px", borderRadius: 10, border: `1px solid ${C.border}`, background: checked ? (isMakeup ? "#fffdf7" : "#f9fffc") : C.surface, minWidth: 0 }}>
      <div style={{ flex: 1, cursor: "pointer", minWidth: 0 }} onClick={() => onSelect(student)}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ width: 30, height: 30, borderRadius: "50%", background: checked ? accentBg : C.accentLight, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 13, color: checked ? accentColor : C.accent, flexShrink: 0 }}>
            {student.name[0]}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {student.name}{isMakeup && <span style={{ marginLeft: 4, fontSize: 11, fontWeight: 700, color: C.yellow }}>(보강)</span>}
              {student.status === "withdrawn" && <span style={{ marginLeft: 4, fontSize: 11, fontWeight: 700, color: C.inkMuted }}>(퇴원)</span>}
            </div>
            <div style={{ fontSize: 11, color: C.inkMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {student.grade}
              {student.type === "횟수제" && <span style={{ marginLeft: 4, color: C.green, fontWeight: 600 }}>{student.totalSessions}회</span>}
            </div>
          </div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, flexShrink: 0 }}>
        <button
          onClick={() => onToggle(student.id, dateStr)}
          style={{ width: 36, height: 36, borderRadius: 8, border: checked ? "none" : `2px solid ${C.accent}`, background: checked ? accentBg : C.accentLight, color: checked ? accentColor : C.accent, fontSize: checked ? 16 : 15, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
        >
          {checked ? "✅" : "○"}
        </button>
        {cycle !== null && cycle !== undefined && <span style={{ fontSize: 9, fontWeight: 700, color: C.inkMuted }}>{cycle}회</span>}
      </div>
    </div>
  );
}

function NavBar({ label, subLabel, onPrev, onNext, onReset, resetLabel }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: C.surface, borderRadius: 12, padding: "12px 16px", border: `1px solid ${C.border}` }}>
      <button onClick={onPrev} style={{ background: "none", border: `1px solid ${C.border}`, borderRadius: 8, padding: "6px 14px", color: C.inkMuted, fontSize: 18 }}>‹</button>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontWeight: 700, fontSize: 16 }}>{label}</div>
        {subLabel && <div style={{ fontSize: 13, color: C.accent, fontWeight: 600 }}>{subLabel}</div>}
        {!subLabel && onReset && <button onClick={onReset} style={{ fontSize: 12, color: C.accent, background: "none", border: "none", textDecoration: "underline" }}>{resetLabel}</button>}
      </div>
      <button onClick={onNext} style={{ background: "none", border: `1px solid ${C.border}`, borderRadius: 8, padding: "6px 14px", color: C.inkMuted, fontSize: 18 }}>›</button>
    </div>
  );
}
