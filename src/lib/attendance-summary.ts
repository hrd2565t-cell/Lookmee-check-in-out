import { isWeekend } from "./attendance";

export type AttendanceRecordLike = {
  date: string;
  status: string;
};

export type LeaveRecordLike = {
  dateFrom?: string;
  dateTo?: string;
  date_from?: string;
  date_to?: string;
  type: string;
  status: string;
};

export type PeriodMode = "term" | "month" | "all";

export type UnifiedAttendanceSummary = {
  present: number;
  late: number;
  activity: number;
  absent: number;
  effectiveAbsences: number;
  lateDeductionDays: number;
  /** จำนวนวันลาทำการ (จ.-ศ.) ที่อนุมัติแล้วและไม่ซ้ำกับวันที่มีเช็คชื่อ */
  leave: number;
  leaveDays: number;
  /** จำนวนใบลาที่อนุมัติแล้วในช่วงเวลาที่เลือก */
  leaveRequestsCount: number;
  sickCount: number;
  personalCount: number;
  otherCount: number;
  totalDays: number;
  attendedDays: number;
  pct: number;
  passed: boolean;
};

const THAI_MONTH_FULL = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const THAI_MONTH_SHORT = [
  "",
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

export function currentMonthKey(refDate: Date = new Date()): string {
  return `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, "0")}`;
}

export function monthDateRange(ym: string): { from: string; to: string } {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) {
    const fallback = currentMonthKey();
    return monthDateRange(fallback);
  }
  const lastDay = new Date(y, m, 0).getDate();
  const prefix = `${y}-${String(m).padStart(2, "0")}`;
  return {
    from: `${prefix}-01`,
    to: `${prefix}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function formatThaiMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${THAI_MONTH_FULL[m - 1] ?? m} ${y + 543}`;
}

export function formatThaiDateShort(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  const mLabel = THAI_MONTH_SHORT[Number(m)] ?? m;
  return `${d} ${mLabel} ${Number(y) + 543}`;
}

export function formatThaiDateRange(from: string, to: string): string {
  return `${formatThaiDateShort(from)} – ${formatThaiDateShort(to)}`;
}

export function filterAttendanceByRange<T extends { date: string }>(
  rows: T[],
  from: string | null | undefined,
  to: string | null | undefined,
): T[] {
  if (!from && !to) return rows;
  return rows.filter((r) => (!from || r.date >= from) && (!to || r.date <= to));
}

function resolveLeaveDates(l: LeaveRecordLike): { from: string; to: string } {
  const df = l.dateFrom ?? l.date_from ?? "";
  const dt = l.dateTo ?? l.date_to ?? df;
  return { from: df, to: dt || df };
}

export function filterLeavesByRange<T extends LeaveRecordLike>(
  rows: T[],
  from: string | null | undefined,
  to: string | null | undefined,
): T[] {
  if (!from && !to) return rows;
  return rows.filter((r) => {
    const { from: df, to: dt } = resolveLeaveDates(r);
    if (!df) return false;
    return (!to || df <= to) && (!from || dt >= from);
  });
}

/**
 * สูตรคำนวณสรุปเวลาเรียนกลาง (ใช้เหมือนกันทั้งฝั่งนักเรียน, ฝั่งครู และใบพิมพ์ PDF)
 * - กรองตามช่วงวันที่ [from, to] (หากระบุ) และข้ามวันเสาร์-อาทิตย์
 * - ตัดแถวเช็คชื่อซ้ำในวันเดียวกันด้วย Map<date, status>
 * - นับวันลาทำการ (จ.-ศ.) ที่อนุมัติแล้ว โดยตัดวันลาที่ซ้ำกันเองและวันที่ทับกับบันทึกเช็คชื่อออก
 * - คิดมาสาย 3 ครั้ง = เทียบเท่าขาด 1 วัน
 */
export function computeAttendanceSummary(options: {
  attendance: AttendanceRecordLike[];
  leaves: LeaveRecordLike[];
  from?: string | null;
  to?: string | null;
  passThreshold?: number;
}): UnifiedAttendanceSummary {
  const { attendance, leaves, from = null, to = null, passThreshold = 80 } = options;

  const filteredAtt = filterAttendanceByRange(attendance, from, to);
  const attByDate = new Map<string, string>();
  for (const a of filteredAtt) {
    if (!a.date || isWeekend(a.date)) continue;
    if (!attByDate.has(a.date)) {
      attByDate.set(a.date, a.status);
    }
  }

  const statuses = [...attByDate.values()];
  const present = statuses.filter((s) => s === "present").length;
  const late = statuses.filter((s) => s === "late").length;
  const activity = statuses.filter((s) => s === "activity").length;
  const absent = statuses.filter((s) => s === "absent").length;

  const approvedLeaves = filterLeavesByRange(leaves, from, to).filter(
    (l) => l.status === "approved",
  );
  const leaveRequestsCount = approvedLeaves.length;

  const countedLeaveDates = new Set<string>();
  let sickCount = 0;
  let personalCount = 0;
  let otherCount = 0;

  for (const lv of approvedLeaves) {
    const { from: lvFrom, to: lvTo } = resolveLeaveDates(lv);
    if (!lvFrom) continue;
    const startIso = from && lvFrom < from ? from : lvFrom;
    const endIso = to && lvTo > to ? to : lvTo;
    if (startIso > endIso) continue;

    const cur = new Date(`${startIso}T00:00:00`);
    const end = new Date(`${endIso}T00:00:00`);
    if (isNaN(cur.getTime()) || isNaN(end.getTime())) continue;

    let guard = 0;
    while (cur <= end && guard++ < 366) {
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6) {
        const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`;
        if (!attByDate.has(key) && !countedLeaveDates.has(key)) {
          countedLeaveDates.add(key);
          if (lv.type === "sick") sickCount++;
          else if (lv.type === "personal") personalCount++;
          else otherCount++;
        }
      }
      cur.setDate(cur.getDate() + 1);
    }
  }

  const leaveDays = countedLeaveDates.size;
  const lateDeductionDays = Math.floor(late / 3);
  const effectiveAbsences = absent + lateDeductionDays;
  const totalDays = present + late + activity + absent + leaveDays;
  const attendedDays = Math.max(0, present + late + activity - lateDeductionDays);
  const pct = totalDays > 0 ? Math.round((attendedDays / totalDays) * 1000) / 10 : 0;
  const passed = totalDays > 0 && pct >= passThreshold;

  return {
    present,
    late,
    activity,
    absent,
    effectiveAbsences,
    lateDeductionDays,
    leave: leaveDays,
    leaveDays,
    leaveRequestsCount,
    sickCount,
    personalCount,
    otherCount,
    totalDays,
    attendedDays,
    pct,
    passed,
  };
}
