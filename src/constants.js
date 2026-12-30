// 전역 상수 — 색상·날짜 유틸·초기 샘플 데이터

// ─── 날짜 ─────────────────────────────────────────────────
export const TODAY = new Date();
export const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];
export const KR_DAYS = ["월", "화", "수", "목", "금", "토", "일"];

export function fmtDate(d) {
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function fmtFullDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getWeekDates(baseDate) {
  const d = new Date(baseDate);
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + i);
    return date;
  });
}

export function fmtMonth(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// 출석부·출석통계 상단 분류 버튼 (두 탭 공통 순서)
export const CLASS_FILTERS = ["전체", "초등부", "중고등부", "유치부1", "유치부2", "토요일", "성인반"];

// 수업 시간(오후 시) 선택지와 적용 반 — 초등부·중고등부만 사용
export const CLASS_TIMES = [3, 4, 5, 6, 7];
// 토요일 수업 시간은 24시간제로 저장한다 (10 = 오전 10시, 14 = 오후 2시) — 시간순 정렬이 맞도록
export const CLASS_TIMES_SAT = [10, 14];
// 저장된 시간 숫자를 화면용 "N시"로 변환 (14 → 2시)
export function timeLabel(t) { return `${t > 12 ? t - 12 : t}시`; }
export const CLASS_TIME_TYPES = ["초등부", "중고등부"];

export const C = {
  bg:           "#F7F4EF",
  surface:      "#FFFFFF",
  border:       "#E5DDD4",
  ink:          "#2B2318",
  inkMuted:     "#7A6E65",
  accent:       "#C1440E",
  accentLight:  "#F9EDE8",
  green:        "#2E7D5B",
  greenLight:   "#E8F5EE",
  yellow:       "#B07D00",
  yellowLight:  "#FFF8E1",
  blue:         "#1A56A0",
  blueLight:    "#EAF1FD",
};

export const globalStyle = `
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Noto Sans KR', sans-serif; background: #F7F4EF; color: #2B2318; -webkit-tap-highlight-color: transparent; }
  button { cursor: pointer; font-family: inherit; }
  input, select, textarea { font-family: inherit; }
  ::-webkit-scrollbar { width: 6px; }
  ::-webkit-scrollbar-track { background: #F7F4EF; }
  ::-webkit-scrollbar-thumb { background: #E5DDD4; border-radius: 3px; }
`;

export const inputStyle = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid #E5DDD4",
  fontSize: 14,
  outline: "none",
  background: "#F7F4EF",
};

export const menuItemStyle = {
  display: "block",
  width: "100%",
  padding: "11px 16px",
  background: "none",
  border: "none",
  textAlign: "left",
  fontSize: 14,
  fontWeight: 500,
  color: "#2B2318",
  cursor: "pointer",
};

export const INITIAL_STUDENTS = [
  {
    id: 1,
    name: "김민서",
    grade: "초3",
    phone: "010-1234-5678",
    parentPhone: "010-9876-5432",
    registeredAt: "2025-03-02",
    type: "월정액",
    fee: 150000,
    days: ["월", "수", "금"],
    memo: "수채화 집중 수업",
    attendance: {},
    payments: [
      { month: "2026-05", paid: true, paidAt: "2026-05-02" },
      { month: "2026-06", paid: true, paidAt: "2026-06-01" },
    ],
  },
  {
    id: 2,
    name: "이준혁",
    grade: "중1",
    phone: "010-2222-3333",
    parentPhone: "010-4444-5555",
    registeredAt: "2025-09-01",
    type: "횟수제",
    totalSessions: 12,
    usedSessions: 7,
    fee: 180000,
    days: ["화", "목"],
    memo: "",
    attendance: {},
    payments: [
      { month: "2026-06", paid: false, paidAt: null },
    ],
  },
  {
    id: 3,
    name: "박소연",
    grade: "초5",
    phone: "010-5555-6666",
    parentPhone: "010-7777-8888",
    registeredAt: "2026-01-10",
    type: "횟수제",
    totalSessions: 8,
    usedSessions: 3,
    fee: 120000,
    days: ["월", "목"],
    memo: "데생 기초",
    attendance: {},
    payments: [
      { month: "2026-06", paid: true, paidAt: "2026-06-05" },
    ],
  },
  {
    id: 4,
    name: "최도윤",
    grade: "고1",
    phone: "010-3333-7777",
    parentPhone: "",
    registeredAt: "2026-02-15",
    type: "월정액",
    fee: 200000,
    days: ["월", "화", "수", "목", "금"],
    memo: "입시 준비",
    attendance: {},
    payments: [
      { month: "2026-05", paid: true, paidAt: "2026-05-01" },
      { month: "2026-06", paid: false, paidAt: null },
    ],
  },
  {
    id: 5,
    name: "정하은",
    grade: "초2",
    phone: "010-6666-1111",
    parentPhone: "010-2222-9999",
    registeredAt: "2026-04-01",
    type: "횟수제",
    totalSessions: 10,
    usedSessions: 10,
    fee: 150000,
    days: ["수", "금"],
    memo: "색연필·크레파스",
    attendance: {},
    payments: [
      { month: "2026-06", paid: false, paidAt: null },
    ],
  },
];

// ─── 공휴일 ─────────────────────────────────────────────
// ★ 해마다 12월쯤 다음 해 공휴일을 아래에 한 묶음씩 추가하면 됩니다.
//   (기준: 우주항공청 월력요항. 설날·추석·부처님오신날은 음력이라 해마다 날짜가 바뀜)

// 2026년
const HOLIDAYS_2026 = {
  "2026-01-01": "신정",
  "2026-02-16": "설날 연휴",
  "2026-02-17": "설날",
  "2026-02-18": "설날 연휴",
  "2026-03-01": "삼일절",
  "2026-03-02": "대체공휴일",
  "2026-05-05": "어린이날",
  "2026-05-24": "부처님오신날",
  "2026-05-25": "대체공휴일",
  "2026-06-06": "현충일",
  "2026-08-15": "광복절",
  "2026-08-17": "대체공휴일",
  "2026-09-24": "추석 연휴",
  "2026-09-25": "추석",
  "2026-09-26": "추석 연휴",
  "2026-10-03": "개천절",
  "2026-10-05": "대체공휴일",
  "2026-10-09": "한글날",
  "2026-12-25": "크리스마스",
};

// 2027년 (2027년부터 노동절·제헌절도 공휴일)
const HOLIDAYS_2027 = {
  "2027-01-01": "신정",
  "2027-02-06": "설날 연휴",
  "2027-02-07": "설날",
  "2027-02-08": "설날 연휴",
  "2027-02-09": "대체공휴일",
  "2027-03-01": "삼일절",
  "2027-05-01": "노동절",
  "2027-05-03": "대체공휴일",
  "2027-05-05": "어린이날",
  "2027-05-13": "부처님오신날",
  "2027-06-06": "현충일",
  "2027-07-17": "제헌절",
  "2027-07-19": "대체공휴일",
  "2027-08-15": "광복절",
  "2027-08-16": "대체공휴일",
  "2027-09-14": "추석 연휴",
  "2027-09-15": "추석",
  "2027-09-16": "추석 연휴",
  "2027-10-03": "개천절",
  "2027-10-04": "대체공휴일",
  "2027-10-09": "한글날",
  "2027-10-11": "대체공휴일",
  "2027-12-25": "크리스마스",
  "2027-12-27": "대체공휴일",
};

// 모든 연도 공휴일을 하나로 합친 목록
export const KR_HOLIDAYS = {
  ...HOLIDAYS_2026,
  ...HOLIDAYS_2027,
};

// 출석부(AttendanceTab.jsx)가 이 이름으로 불러오고 있어서 그대로 유지
// (이름은 2026이지만 실제로는 모든 연도가 들어 있음)
export const KR_HOLIDAYS_2026 = KR_HOLIDAYS;
