// 앱 루트 — 인증·라우팅·전역 상태만 담당
import { useState, useMemo, useEffect } from "react";
import { globalStyle, TODAY, getWeekDates } from "./constants.js";
import { useAuth }     from "./hooks/useAuth.js";
import { useStudents } from "./hooks/useStudents.js";
import { useStaff }    from "./hooks/useStaff.js";
import { useCalendarNotes } from "./hooks/useCalendarNotes.js";
import { useCashbook } from "./hooks/useCashbook.js";
import { Header }      from "./components/Header.jsx";
import { LockScreen, ChangePwModal } from "./components/AuthScreens.jsx";
import { AttendanceTab } from "./components/AttendanceTab.jsx";
import { PaymentTab }    from "./components/PaymentTab.jsx";
import { StudentsTab }   from "./components/StudentsTab.jsx";
import { StaffTab }      from "./components/StaffTab.jsx";
import { StatsTab }      from "./components/StatsTab.jsx";
import { CashbookTab }   from "./components/CashbookTab.jsx";
import { StudentModal, AddStudentModal } from "./components/StudentModals.jsx";

export default function App() {
  // ── 인증: 로그인하기 전에는 Supabase 데이터를 불러오지 않는다
  const auth = useAuth();

  if (auth.loading) {
    return (
      <>
        <style>{globalStyle}</style>
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#888" }}>불러오는 중…</div>
      </>
    );
  }

  if (!auth.authed) {
    return (
      <>
        <style>{globalStyle}</style>
        <LockScreen onLogin={auth.login} />
      </>
    );
  }

  return <Dashboard auth={auth} />;
}

function Dashboard({ auth }) {
  const { isFirstRun, changePwOpen, setChangePwOpen, logout, changePw } = auth;

  // ── 학생 데이터 (Supabase 영구저장)
  // ★ deleteSessionConfigChange, updateSessionConfigDate 추가 (횟수 변경 이력 삭제/적용일 수정)
  const { students, toggleAttendance, togglePayment, setPayment, addStudent, updateStudent, deleteStudent, setStudentStatus, addSessionConfigChange, deleteSessionConfigChange, updateSessionConfigDate, addDayConfigChange, getDaysAt } = useStudents();

  // ── 보조요원 데이터
  const { staff, setAttendance, addStaff, updateStaff, deleteStaff } = useStaff();

  // ── 달력 메모(공휴일/방학 등)
  const { notes, addNote, updateNote, deleteNote } = useCalendarNotes();

  // ── 가계부(재료비 등 수기 입력)
  const { entries: cashbookEntries, addEntry: addCashbookEntry, updateEntry: updateCashbookEntry, deleteEntry: deleteCashbookEntry } = useCashbook();

  // ── UI 상태
  const [tab,             setTab]             = useState("attendance");
  const [weekOffset,      setWeekOffset]      = useState(0);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [addOpen,         setAddOpen]         = useState(false);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    function onScroll() {
      setShowTop(window.scrollY > 300);
    }
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const baseDate  = useMemo(() => { const d = new Date(TODAY); d.setDate(d.getDate() + weekOffset * 7); return d; }, [weekOffset]);
  const weekDates = useMemo(() => getWeekDates(baseDate), [baseDate]);

  function handleSelectStudent(s) {
    // 항상 최신 데이터로 열기
    setSelectedStudent(students.find((st) => st.id === s.id) || s);
  }

  function handleUpdateStudent(updated) {
    updateStudent(updated);
    setSelectedStudent(updated);
  }

  return (
    <>
      <style>{globalStyle}</style>
      <div style={{ minHeight: "100vh" }}>
        <Header
  tab={tab} setTab={setTab}
  onAddStudent={() => setAddOpen(true)}
  onLogout={logout}
  onChangePw={() => setChangePwOpen(true)}
/>

        <main style={{ maxWidth: 900, margin: "0 auto", padding: "16px 12px 80px" }}>
          {tab === "attendance" && (
            <AttendanceTab
              students={students}
              weekDates={weekDates}
              weekOffset={weekOffset}
              setWeekOffset={setWeekOffset}
              toggleAttendance={toggleAttendance}
              onSelectStudent={handleSelectStudent}
              notes={notes}
              addNote={addNote}
              updateNote={updateNote}
              deleteNote={deleteNote}
              getDaysAt={getDaysAt}
            />
          )}

          {tab === "payment" && (
            <PaymentTab
              students={students}
              setPayment={setPayment}
              onSelectStudent={handleSelectStudent}
            />
          )}
          {tab === "students" && (
            <StudentsTab
              students={students}
              onSelectStudent={handleSelectStudent}
            />
          )}
          {tab === "staff" && (
            <StaffTab
              staff={staff}
              setAttendance={setAttendance}
              addStaff={addStaff}
              updateStaff={updateStaff}
              deleteStaff={deleteStaff}
            />
          )}
          {tab === "stats" && (
            <StatsTab
              students={students.filter((s) => s.status !== "withdrawn")}
              onSelectStudent={handleSelectStudent}
            />
          )}
          {tab === "cashbook" && (
            <CashbookTab
              students={students}
              entries={cashbookEntries}
              addEntry={addCashbookEntry}
              updateEntry={updateCashbookEntry}
              deleteEntry={deleteCashbookEntry}
              onSelectStudent={handleSelectStudent}
            />
          )}
        </main>

        {/* 학생 상세 모달 */}
        {selectedStudent && (
          <StudentModal
            student={students.find((s) => s.id === selectedStudent.id) || selectedStudent}
            onClose={() => setSelectedStudent(null)}
            onUpdate={handleUpdateStudent}
            onDelete={(id) => { deleteStudent(id); setSelectedStudent(null); }}
            togglePayment={togglePayment}
            setStudentStatus={setStudentStatus}
            onSessionChange={addSessionConfigChange}
            onSessionDelete={deleteSessionConfigChange}
            onSessionDateChange={updateSessionConfigDate}
            onDayChange={addDayConfigChange}
          />
        )}

        {/* 학생 추가 모달 */}
        {addOpen && (
          <AddStudentModal
            onClose={() => setAddOpen(false)}
            onAdd={(data) => { addStudent(data); setAddOpen(false); }}
          />
        )}

        {/* 비밀번호 변경 모달 */}
        {changePwOpen && (
          <ChangePwModal
            isFirst={isFirstRun}
            onClose={() => { if (!isFirstRun) setChangePwOpen(false); }}
            onChangePw={changePw}
          />
        )}

        {/* 맨 위로 버튼 */}
        {showTop && (
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            style={{
              position: "fixed", right: 16, bottom: 24, zIndex: 50,
              width: 48, height: 48, borderRadius: "50%",
              background: "#C1440E", color: "#fff", border: "none",
              fontSize: 20, boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
              cursor: "pointer",
            }}
          >
            ↑
          </button>
        )}
      </div>
    </>
  );
}
