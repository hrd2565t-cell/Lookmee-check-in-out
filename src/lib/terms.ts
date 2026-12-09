import { isSupabaseConfigured, supabase } from "./supabase/client";

export type SchoolTerm = {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  isCurrent: boolean;
};

export type AbsenceLimit = {
  level: string;
  maxAbsent: number | null;
  warnBefore: number;
};

export async function fetchTerms(): Promise<SchoolTerm[] | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from("school_terms")
      .select("id,name,starts_on,ends_on,is_current")
      .order("starts_on", { ascending: false });
    if (error || !data) return null;
    return (data as Array<{ id: string; name: string; starts_on: string; ends_on: string; is_current: boolean }>).map(
      (t) => ({
        id: t.id,
        name: t.name,
        startsOn: t.starts_on,
        endsOn: t.ends_on,
        isCurrent: t.is_current,
      }),
    );
  } catch {
    return null;
  }
}

export async function fetchLimits(): Promise<AbsenceLimit[] | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase
      .from("absence_limits")
      .select("level,max_absent,warn_before")
      .order("level");
    if (error || !data) return null;
    return (data as Array<{ level: string; max_absent: number | null; warn_before: number }>).map((l) => ({
      level: l.level,
      maxAbsent: l.max_absent,
      warnBefore: l.warn_before,
    }));
  } catch {
    return null;
  }
}

/** ดึงยอดขาดรายคนในช่วงวัน (ฝั่งนักเรียนใช้รหัสตัวเองได้) */
export async function fetchAbsencesInRange(
  code: string,
  from: string,
  to: string,
): Promise<number | null> {
  try {
    const { data, error } = await supabase.rpc("attendance_in_range", {
      p_code: code,
      p_from: from,
      p_to: to,
    });
    if (error || !data) return null;
    return (data as Array<{ status: string }>).filter((r) => r.status === "absent").length;
  } catch {
    return null;
  }
}

/** ระดับชั้นจากชื่อกลุ่ม เช่น "ม.1/1" หรือ "รวม ม.1 (ห้อง 1/1 - 1/11)" → "ม.1" */
export function levelOf(groupName: string): string {
  if (groupName.startsWith("รวม ม.1")) return "ม.1";
  return groupName.includes("/") ? (groupName.split("/")[0] as string) : groupName;
}

/** คำนวณภาคเรียนปัจจุบันของไทยอัตโนมัติ (ใช้เป็นค่าเริ่มต้นเมื่อตาราง school_terms ถูกปิดอ่านจากฝั่ง client) */
export function defaultThaiTerm(refDate: Date = new Date()): SchoolTerm {
  const y = refDate.getFullYear();
  const m = refDate.getMonth() + 1;
  if (m >= 5 && m <= 9) {
    return {
      id: "default-term-1",
      name: `ภาคเรียนที่ 1/${y + 543}`,
      startsOn: `${y}-05-01`,
      endsOn: `${y}-09-30`,
      isCurrent: true,
    };
  }
  if (m >= 10) {
    const febDays = new Date(y + 1, 2, 0).getDate();
    return {
      id: "default-term-2",
      name: `ภาคเรียนที่ 2/${y + 543}`,
      startsOn: `${y}-10-01`,
      endsOn: `${y + 1}-02-${String(febDays).padStart(2, "0")}`,
      isCurrent: true,
    };
  }
  return {
    id: "default-term-2",
    name: `ภาคเรียนที่ 2/${y - 1 + 543}`,
    startsOn: `${y - 1}-10-01`,
    endsOn: `${y}-04-30`,
    isCurrent: true,
  };
}

/** ดึงประวัติเช็กชื่อรายคนในช่วงวันที่ (คืนรายการวันที่และสถานะทั้งหมด ไม่มีลิมิตจำนวนแถว) */
export async function fetchAttendanceInRange(
  code: string,
  from: string,
  to: string,
): Promise<Array<{ date: string; status: string }> | null> {
  try {
    const { data, error } = await supabase.rpc("attendance_in_range", {
      p_code: code,
      p_from: from,
      p_to: to,
    });
    if (error || !Array.isArray(data)) return null;
    return (data as Array<{ d: string; status: string }>).map((r) => ({
      date: r.d,
      status: r.status,
    }));
  } catch {
    return null;
  }
}
