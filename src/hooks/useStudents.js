// 학생 데이터 훅 — Supabase 연동 버전 (CRUD + 출석/납부 관리, 보강/반 구분/납부방법 지원)
// ★ 회차(session) 계산은 "session_config_history" 이력 기반 구간 계산 방식 사용
// ★ 요일(days) 계산도 "day_config_history" 이력 기반 구간 계산 방식 사용
// ★ Supabase는 한 번에 최대 1000행만 돌려주므로, 모든 목록 조회는 fetchAll()로 페이지를 나눠 전부 가져온다.
import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "../lib/supabase.js";
import { fmtFullDate } from "../constants.js";

// 1000행 제한을 넘어도 전부 가져오는 조회 함수
// orderCols: 페이지가 겹치거나 빠지지 않도록 항상 같은 순서로 정렬할 컬럼들
async function fetchAll(table, orderCols) {
  const PAGE_SIZE = 1000;
  const all = [];
  let from = 0;

  while (true) {
    let query = supabase.from(table).select("*");
    orderCols.forEach((col) => {
      query = query.order(col, { ascending: true });
    });
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);

    if (error) {
      console.error(`${table} 조회 실패:`, error);
      return { data: all, error };
    }

    all.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return { data: all, error: null };
}

// DB(snake_case) 행을 앱에서 쓰는 형태(camelCase)로 변환
function fromDbStudent(row) {
  return {
    id: row.id,
    name: row.name,
    grade: row.grade,
    phone: row.phone,
    parentPhone: row.parent_phone,
    registeredAt: row.registered_at,
    type: row.type,
    fee: row.fee,
    totalSessions: row.total_sessions,
    days: row.days || [],
    memo: row.memo,
    classType: row.class_type,
    classTime: row.class_time ?? null,
    classTimeSat: row.class_time_sat ?? null,
    status: row.status || "active",
    activeFrom: row.active_from || null,
    withdrawnAt: row.withdrawn_at || null,
  };
}

// 앱에서 쓰는 형태(camelCase)를 DB(snake_case)로 변환
function toDbStudent(data) {
  return {
    name: data.name,
    grade: data.grade,
    phone: data.phone,
    parent_phone: data.parentPhone,
    registered_at: data.registeredAt,
    type: data.type,
    fee: data.fee,
    total_sessions: data.totalSessions,
    days: data.days,
    memo: data.memo,
    class_type: data.classType,
    class_time: ["초등부", "중고등부"].includes(data.classType) ? (data.classTime ?? null) : null,
    class_time_sat: ["초등부", "중고등부"].includes(data.classType) ? (data.classTimeSat ?? null) : null,
    status: data.status || "active",
  };
}

// 학생의 회차 설정 이력(effective_from 오름차순)을 기준으로,
// 출석 기록을 "구간"별로 나누고, 각 구간 안에서만 날짜순으로 회차 번호를 계산한다.
// history: [{ effectiveFrom: "YYYY-MM-DD", totalSessions: N }, ...] (이미 오름차순 정렬된 상태로 전달됨)
// attendanceDates: 그 학생의 출석된 날짜 문자열 배열 (makeup 포함, 정렬 전)
// 출석일들을 회차 이력 구간(segment)별로 나눠서 묶는다. (배열 인덱스 = history 인덱스)
// 이력의 effective_from보다 이전 날짜라도 마땅히 속할 구간이 없으면 첫 번째 구간에 포함시킨다(fallback).
// ★ computeSessionNumbers와 computeCurrentCycleInfo가 반드시 이 함수 하나만 공유해서 써야
//   "이 날짜가 어느 구간 소속인지" 판단이 두 곳에서 어긋나는 일이 없다.
//   (실제로 이전에는 이 fallback 규칙이 한쪽에만 있고 다른 쪽엔 없어서,
//    session_config_history 백필 데이터처럼 effective_from이 실제 출석일보다 늦게 기록된 경우
//    "N회" 라벨과 "진행회차"가 서로 다른 값을 보여주는 버그가 있었음)
function assignDatesToSegments(history, attendanceDates) {
  const sortedDates = [...attendanceDates].sort();
  const segmentBuckets = history.map(() => []);

  function findSegmentIndex(dateStr) {
    let idx = 0;
    for (let i = 0; i < history.length; i++) {
      if (history[i].effectiveFrom <= dateStr) idx = i;
      else break;
    }
    return idx;
  }

  sortedDates.forEach((dateStr) => {
    segmentBuckets[findSegmentIndex(dateStr)].push(dateStr);
  });

  return segmentBuckets;
}

function computeSessionNumbers(history, attendanceDates) {
  const result = {}; // { dateStr: sessionNumber }
  if (!history || history.length === 0) return result;

  const segmentBuckets = assignDatesToSegments(history, attendanceDates);

  // 구간별로 순번 계산
  segmentBuckets.forEach((dates, segIdx) => {
    const total = history[segIdx].totalSessions;
    dates.forEach((dateStr, i) => {
      result[dateStr] = (i % total) + 1;
    });
  });

  return result;
}

// "진행 회차 / 잔여 횟수 / 마감 여부"는 항상 "현재(=가장 마지막) 구간" 기준으로 계산한다.
// 주의: sessionNumbers 전체에서 "가장 최근 출석일"을 그냥 가져오면 안 된다 —
// 총 횟수를 방금 바꿔서 새 구간이 시작된 직후, 아직 그 구간에 출석 기록이 하나도 없다면
// "가장 최근 출석일"은 여전히 예전 구간(예: 8회 기준)의 마지막 날짜를 가리키게 되어
// 화면에 예전 회차 숫자가 그대로 남아있는 것처럼 보이는 버그가 있었음.
// 그래서 여기서는 "현재 구간의 시작일(effectiveFrom) 이후" 출석만 세어서 계산한다.
function computeCurrentCycleInfo(history, attendanceDates) {
  if (!history || history.length === 0) {
    return { currentSessionNumber: null, remainingSessions: null, isExhausted: false };
  }
  const lastIdx = history.length - 1;
  const total = history[lastIdx].totalSessions;
  const segmentBuckets = assignDatesToSegments(history, attendanceDates);
  const datesInCurrentSegment = segmentBuckets[lastIdx];

  if (!datesInCurrentSegment || datesInCurrentSegment.length === 0) {
    // 현재(가장 마지막) 구간에 아직 출석 기록이 없음 → 처음부터 다시 시작
    return { currentSessionNumber: null, remainingSessions: total, isExhausted: false };
  }

  const currentSessionNumber = ((datesInCurrentSegment.length - 1) % total) + 1;
  return {
    currentSessionNumber,
    remainingSessions: Math.max(0, total - currentSessionNumber),
    isExhausted: currentSessionNumber === total,
  };
}

// 요일 변경 이력을 기준으로, 특정 날짜에 적용되던 수업 요일을 계산
// history: [{ effectiveFrom, days }, ...] (오름차순 정렬됨)
function computeDaysAt(history, dateStr, fallbackDays) {
  if (!history || history.length === 0) return fallbackDays;
  let applicable = null;
  for (let i = 0; i < history.length; i++) {
    if (history[i].effectiveFrom <= dateStr) applicable = history[i];
    else break;
  }
  return applicable ? applicable.days : [];
}

export function useStudents() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const pendingToggles = useRef(new Set()); // 처리 중인 출석 토글 중복 클릭 방지

  const loadStudents = useCallback(async () => {
    setLoading(true);

    const { data: studentRows, error } = await supabase
      .from("students")
      .select("*")
      .order("id");

    if (error) {
      console.error("학생 목록 로드 실패:", error);
      setLoading(false);
      return;
    }

    // ★ 전부 fetchAll로 조회 (기본 1000행 제한 때문에 출석 데이터가 잘리던 문제 수정)
    const { data: attendanceRows } = await fetchAll("attendance", ["id"]);
    const { data: paymentRows } = await fetchAll("payments", ["student_id", "month"]);
    const { data: historyRows } = await fetchAll("session_config_history", ["effective_from", "id"]);
    const { data: dayHistoryRows } = await fetchAll("day_config_history", ["effective_from", "id"]);

    const merged = (studentRows || []).map((row) => {
      const student = fromDbStudent(row);

      const attendance = {};
      const attendanceDates = [];
      (attendanceRows || [])
        .filter((a) => a.student_id === student.id)
        .forEach((a) => {
          attendance[a.date] = a.is_makeup ? "makeup" : true;
          attendanceDates.push(a.date);
        });

      const history = (historyRows || [])
        .filter((h) => h.student_id === student.id)
        .map((h) => ({ id: h.id, effectiveFrom: h.effective_from, totalSessions: h.total_sessions, isBaseline: !!h.is_baseline }));

      const dayHistory = (dayHistoryRows || [])
        .filter((h) => h.student_id === student.id)
        .map((h) => ({ id: h.id, effectiveFrom: h.effective_from, days: h.days || [], classType: h.class_type }));

      const sessionNumbers = student.type === "횟수제" ? computeSessionNumbers(history, attendanceDates) : {};
      const { currentSessionNumber, remainingSessions, isExhausted } =
        student.type === "횟수제"
          ? computeCurrentCycleInfo(history, attendanceDates)
          : { currentSessionNumber: null, remainingSessions: null, isExhausted: false };

      const payments = (paymentRows || [])
        .filter((p) => p.student_id === student.id)
        .map((p) => ({ month: p.month, paid: p.paid, paidAt: p.paid_at, method: p.method, amount: p.amount, note: p.note }));

      return {
        ...student, attendance, sessionNumbers, sessionHistory: history, dayHistory, payments,
        currentSessionNumber, remainingSessions, isExhausted,
      };
    });

    setStudents(merged);
    setLoading(false);
  }, []);

  useEffect(() => { loadStudents(); }, [loadStudents]);

  // 특정 학생의 특정 날짜 기준 수업 요일을 계산 (요일 변경 이력 반영)
  function getDaysAt(student, dateStr) {
    return computeDaysAt(student.dayHistory, dateStr, student.days);
  }

  // 출석 토글 — isMakeup이 true면 보강으로 기록.
  // 회차 번호(N회)와 잔여/마감 여부는 별도로 저장하지 않고,
  // loadStudents() 시점에 attendance 테이블 + 이력을 기준으로 항상 재계산되므로
  // 순서·삭제·정정과 무관하게 항상 정확하고 서로 일치함.
  async function toggleAttendance(studentId, dateStr, isMakeup = false) {
    const key = `${studentId}`; // 학생 단위로 잠가서 다른 날짜 칸도 순차 처리되게 함
    if (pendingToggles.current.has(key)) return; // 처리 중이면 중복 클릭 무시
    pendingToggles.current.add(key);

    try {
      const student = students.find((s) => s.id === studentId);
      if (!student) return;

      const isAttending = !!student.attendance[dateStr];

      if (isAttending) {
        const { error } = await supabase
          .from("attendance")
          .delete()
          .eq("student_id", studentId)
          .eq("date", dateStr);
        if (error) console.error("출석 해제 실패:", error);
      } else {
        // ★ insert 대신 upsert: 화면 상태와 DB가 어긋나 있어도 (student_id, date) 중복 오류 없이 저장됨
        const { error } = await supabase
          .from("attendance")
          .upsert(
            { student_id: studentId, date: dateStr, is_makeup: isMakeup },
            { onConflict: "student_id,date" }
          );
        if (error) console.error("출석 저장 실패:", error);
      }

      await loadStudents();
    } finally {
      pendingToggles.current.delete(key);
    }
  }

  // 수강료 납부 토글 (기존 방식 — 상세 모달 등에서 사용)
  async function togglePayment(studentId, month) {
    const student = students.find((s) => s.id === studentId);
    if (!student) return;

    const existing = student.payments.find((p) => p.month === month);
    const today = fmtFullDate(new Date());

    if (!existing) {
      await supabase.from("payments").insert({ student_id: studentId, month, paid: true, paid_at: today });
    } else if (existing.paid) {
      await supabase.from("payments").update({ paid: false, paid_at: null, method: null }).eq("student_id", studentId).eq("month", month);
    } else {
      await supabase.from("payments").update({ paid: true, paid_at: today }).eq("student_id", studentId).eq("month", month);
    }

    await loadStudents();
  }

  // 수강료 납부 정보를 날짜/방법까지 직접 지정해서 저장 (1년 전체 보기 화면에서 사용)
  async function setPayment(studentId, month, { paid, paidAt, method, amount, note }) {
    const student = students.find((s) => s.id === studentId);
    if (!student) return;
    const existing = student.payments.find((p) => p.month === month);
    if (!paid) {
      await supabase.from("payments").delete().eq("student_id", studentId).eq("month", month);
    } else if (existing) {
      await supabase.from("payments").update({ paid: true, paid_at: paidAt, method, amount, note }).eq("student_id", studentId).eq("month", month);
    } else {
      await supabase.from("payments").insert({ student_id: studentId, month, paid: true, paid_at: paidAt, method, amount, note });
    }
    await loadStudents();
  }

  // 학생 추가
  async function addStudent(data) {
    const { data: inserted, error } = await supabase.from("students").insert(toDbStudent(data)).select().single();
    if (!error && inserted) {
      if (data.type === "횟수제") {
        // 신규 학생은 등록일부터 지정한 횟수로 회차 이력 1건 자동 생성
        await supabase.from("session_config_history").insert({
          student_id: inserted.id,
          effective_from: data.registeredAt,
          total_sessions: data.totalSessions,
        });
      }
      // 신규 학생은 등록일부터 지정한 요일로 요일 이력 1건 자동 생성
      await supabase.from("day_config_history").insert({
        student_id: inserted.id,
        effective_from: data.registeredAt,
        days: data.days,
        class_type: data.classType,
      });
    }
    await loadStudents();
  }

  // 학생 수정
  async function updateStudent(updated) {
    await supabase.from("students").update(toDbStudent(updated)).eq("id", updated.id);
    await loadStudents();
  }

  // ★ 자동 "앞 구간" 만들기
  // 앱은 "첫 이력의 시작일보다 앞선 출석"을 첫 구간에 합쳐서 센다.
  // 그래서 월정액→횟수제 전환처럼 이력이 "지금부터" 한 건만 있으면, 예전 출석까지 이어서 세어
  // 회차가 엉뚱하게(예: 8회) 나온다. 방금 저장/수정한 이력(effectiveFrom)이 그 학생의 "가장 첫 이력"이고
  // 그보다 앞선 출석이 있으면, 이전 출석을 따로 받아줄 앞 구간 이력을 자동으로 하나 만든다.
  // (이미 더 앞선 이력이 있는 학생은 건드리지 않는다)
  async function ensureBaselineSessionHistory(studentId, effectiveFrom, totalSessions) {
    const { data: earliest, error: e1 } = await supabase
      .from("session_config_history")
      .select("effective_from")
      .eq("student_id", studentId)
      .order("effective_from", { ascending: true })
      .order("id", { ascending: true })
      .limit(1);
    if (e1 || !earliest || earliest.length === 0) return;
    if (earliest[0].effective_from !== effectiveFrom) return; // 더 앞선 이력이 이미 있음

    const { data: firstAtt, error: e2 } = await supabase
      .from("attendance")
      .select("date")
      .eq("student_id", studentId)
      .order("date", { ascending: true })
      .limit(1);
    if (e2 || !firstAtt || firstAtt.length === 0) return;
    const firstAttDate = firstAtt[0].date;
    if (firstAttDate >= effectiveFrom) return; // 앞선 출석 없음

    // 앞 구간 시작일: 등록일(첫 출석보다 늦지 않을 때) 또는 첫 출석일
    const { data: st } = await supabase
      .from("students")
      .select("registered_at")
      .eq("id", studentId)
      .single();
    let baseDate = st && st.registered_at ? st.registered_at : firstAttDate;
    if (baseDate > firstAttDate || baseDate >= effectiveFrom) baseDate = firstAttDate;

    const { error } = await supabase.from("session_config_history").insert({
      student_id: studentId,
      effective_from: baseDate,
      total_sessions: totalSessions,
      is_baseline: true, // 화면의 이력 목록에서는 숨김 (계산에만 사용)
    });
    if (error) console.error("앞 구간 이력 자동 생성 실패:", error);
  }

  // 회차(횟수) 변경 이력 추가 — 특정 날짜부터 새 총 횟수를 적용
  // ★ 같은 학생 + 같은 적용일 이력이 이미 있으면 새로 쌓지 않고 덮어쓴다 (이력 중복 방지)
  async function addSessionConfigChange(studentId, newTotalSessions, effectiveFrom) {
    const { data: existing, error: findError } = await supabase
      .from("session_config_history")
      .select("id")
      .eq("student_id", studentId)
      .eq("effective_from", effectiveFrom)
      .order("id", { ascending: false })
      .limit(1);
    if (findError) console.error("회차 이력 조회 실패:", findError);

    if (existing && existing.length > 0) {
      const { error } = await supabase
        .from("session_config_history")
        .update({ total_sessions: newTotalSessions })
        .eq("id", existing[0].id);
      if (error) console.error("회차 이력 수정 실패:", error);
    } else {
      const { error } = await supabase.from("session_config_history").insert({
        student_id: studentId,
        effective_from: effectiveFrom,
        total_sessions: newTotalSessions,
      });
      if (error) console.error("회차 이력 추가 실패:", error);
    }
    await ensureBaselineSessionHistory(studentId, effectiveFrom, newTotalSessions);
    await loadStudents();
  }

  // 회차(횟수) 변경 이력 삭제 — 학생에게 남은 마지막 이력 1건은 지울 수 없다
  async function deleteSessionConfigChange(studentId, historyId) {
    const { count, error: countError } = await supabase
      .from("session_config_history")
      .select("id", { count: "exact", head: true })
      .eq("student_id", studentId)
      .eq("is_baseline", false); // 숨겨진 앞 구간 이력은 제외하고, 눈에 보이는 이력이 1건 남으면 삭제 불가
    if (countError) {
      console.error("회차 이력 개수 확인 실패:", countError);
      return { ok: false, reason: "error" };
    }
    if ((count || 0) <= 1) return { ok: false, reason: "last" };

    const { error } = await supabase
      .from("session_config_history")
      .delete()
      .eq("id", historyId)
      .eq("student_id", studentId);
    if (error) {
      console.error("회차 이력 삭제 실패:", error);
      return { ok: false, reason: "error" };
    }
    await loadStudents();
    return { ok: true };
  }

  // 회차(횟수) 변경 이력의 "적용 시작일"만 수정 — 총 횟수는 그대로 둔다
  // 같은 학생에게 이미 그 날짜의 다른 이력이 있으면 합쳐지지 않도록 막는다.
  async function updateSessionConfigDate(studentId, historyId, newEffectiveFrom) {
    const { data: sameDate, error: findError } = await supabase
      .from("session_config_history")
      .select("id")
      .eq("student_id", studentId)
      .eq("effective_from", newEffectiveFrom)
      .neq("id", historyId)
      .limit(1);
    if (findError) {
      console.error("회차 이력 조회 실패:", findError);
      return { ok: false, reason: "error" };
    }
    if (sameDate && sameDate.length > 0) return { ok: false, reason: "duplicate" };

    const { error } = await supabase
      .from("session_config_history")
      .update({ effective_from: newEffectiveFrom })
      .eq("id", historyId)
      .eq("student_id", studentId);
    if (error) {
      console.error("회차 이력 날짜 수정 실패:", error);
      return { ok: false, reason: "error" };
    }
    // 날짜를 늦춰서 이 이력이 첫 이력이 되고 앞선 출석이 생기면, 앞 구간을 자동으로 만든다
    const { data: edited } = await supabase
      .from("session_config_history")
      .select("total_sessions")
      .eq("id", historyId)
      .single();
    if (edited) await ensureBaselineSessionHistory(studentId, newEffectiveFrom, edited.total_sessions);
    await loadStudents();
    return { ok: true };
  }

  // 요일 변경 이력 추가 — 특정 날짜부터 새 요일(및 반 구분)을 적용
  // ★ 같은 학생 + 같은 적용일 이력이 이미 있으면 새로 쌓지 않고 덮어쓴다 (이력 중복 방지)
  async function addDayConfigChange(studentId, newDays, effectiveFrom, classType) {
    const { data: existing, error: findError } = await supabase
      .from("day_config_history")
      .select("id")
      .eq("student_id", studentId)
      .eq("effective_from", effectiveFrom)
      .order("id", { ascending: false })
      .limit(1);
    if (findError) console.error("요일 이력 조회 실패:", findError);

    if (existing && existing.length > 0) {
      const { error } = await supabase
        .from("day_config_history")
        .update({ days: newDays, class_type: classType })
        .eq("id", existing[0].id);
      if (error) console.error("요일 이력 수정 실패:", error);
    } else {
      const { error } = await supabase.from("day_config_history").insert({
        student_id: studentId,
        effective_from: effectiveFrom,
        days: newDays,
        class_type: classType,
      });
      if (error) console.error("요일 이력 추가 실패:", error);
    }
    await loadStudents();
  }

  // 학생 삭제
  async function deleteStudent(studentId) {
    await supabase.from("students").delete().eq("id", studentId);
    await loadStudents();
  }

  // 퇴원/재원 처리 (재원 처리 시 재원 시작일을 함께 저장)
  async function setStudentStatus(studentId, status, dateValue = null) {
    const update = { status };
    if (status === "active") {
      update.active_from = dateValue || fmtFullDate(new Date());
    } else if (status === "withdrawn") {
      update.withdrawn_at = dateValue || fmtFullDate(new Date());
    }
    await supabase.from("students").update(update).eq("id", studentId);
    await loadStudents();
  }

  return {
    students, loading, toggleAttendance, togglePayment, setPayment,
    addStudent, updateStudent, deleteStudent, setStudentStatus,
    addSessionConfigChange, deleteSessionConfigChange, updateSessionConfigDate,
    addDayConfigChange, getDaysAt,
  };
}
