"use client";

import { useEffect, useMemo, useState } from "react";
import { EyeIcon, PencilIcon, TrashIcon } from "@/components/icons";
import { Modal } from "@/components/ui";
import {
  fetchStudentAttendance,
  type AttendanceRow,
  type AttendanceStatus,
  updateAttendanceRecord,
  deleteAttendanceRecord,
} from "@/lib/attendance";
import {
  fetchStudentLeaves,
  LEAVE_TYPE_LABEL,
  type LeaveItem,
  type LeaveType,
  deleteLeave,
  updateLeave,
} from "@/lib/leaves";
import {
  fetchBonusScores,
  saveBonusScore,
  fetchBonusScoreTotal,
  type BonusScoreRow,
} from "@/lib/grading";
import { teacherDecideFaceEnroll, teacherResetStudentPin, teacherSetStudentPin } from "@/lib/student";
import { isSupabaseConfigured, supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { StudentAttendanceReportModal } from "@/components/student-attendance-report-modal";
import { defaultThaiTerm, fetchTerms, type SchoolTerm } from "@/lib/terms";
import {
  computeAttendanceSummary,
  currentMonthKey,
  filterAttendanceByRange,
  filterLeavesByRange,
  formatThaiDateRange,
  formatThaiMonth,
  monthDateRange,
  type PeriodMode,
} from "@/lib/attendance-summary";

const STATUS_PILL: Record<string, string> = {
  present: "bg-[#1e8e3e]",
  absent: "bg-[#c62828]",
  late: "bg-[#ef8c1a]",
  activity: "bg-[#00897b]",
  pending: "bg-[#ef8c1a]",
  approved: "bg-[#1e8e3e]",
  rejected: "bg-[#5b6b82]",
};

const STATUS_LABEL: Record<string, string> = {
  present: "มา",
  absent: "ขาด",
  late: "สาย",
  activity: "กิจกรรม",
  pending: "รออนุมัติ",
  approved: "อนุมัติ",
  rejected: "ปฏิเสธ",
};

const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

/* ---------- ประวัติรายคน: การลา + เช็กชื่อ + รูปใบหน้า (ข้อมูลจริงจาก DB) ---------- */
export function StudentDetail({
  code,
  name,
  group,
  onClose,
  onEnroll,
  onFaceDeleted,
}: {
  code: string;
  name: string;
  group: string;
  onClose: () => void;
  onEnroll?: (code: string) => void;
  onFaceDeleted?: (code: string) => void;
}) {
  const [attendance, setAttendance] = useState<AttendanceRow[] | null>(null);
  const [leaves, setLeaves] = useState<LeaveItem[] | null>(null);
  const [studentDbId, setStudentDbId] = useState<string | null>(null);
  const [faceStatus, setFaceStatus] = useState<string>("unregistered");
  const [facePhoto, setFacePhoto] = useState<string | null | undefined>(undefined);
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [hasPin, setHasPin] = useState(false);
  const [pinCode, setPinCode] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [faceBusy, setFaceBusy] = useState(false);
  const [twinFlag, setTwinFlag] = useState(false);
  const [editingLeaveId, setEditingLeaveId] = useState<string | null>(null);
  const [editLeaveFrom, setEditLeaveFrom] = useState("");
  const [editLeaveTo, setEditLeaveTo] = useState("");
  const [editLeaveType, setEditLeaveType] = useState<LeaveType>("sick");
  const [editLeaveReason, setEditLeaveReason] = useState("");
  const [editLeaveBusy, setEditLeaveBusy] = useState(false);
  const [leaveNotice, setLeaveNotice] = useState("");
  const [editRecord, setEditRecord] = useState<AttendanceRow | null>(null);
  const [editStatus, setEditStatus] = useState<AttendanceStatus>("present");
  const [editCheckIn, setEditCheckIn] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [retakes, setRetakes] = useState<Array<{
    id: string;
    assignmentTitle: string;
    maxScore: number;
    attemptNo: number;
    score: number | null;
    submittedAt: string;
    isLatest: boolean;
  }> | null>(null);
  const [bonusScores, setBonusScores] = useState<BonusScoreRow[] | null>(null);
  const [bonusTotal, setBonusTotal] = useState<number | null>(null);
  const [bonusBusy, setBonusBusy] = useState(false);
  const [bonusScore, setBonusScore] = useState("");
  const [bonusReason, setBonusReason] = useState("");
  const [bonusNotice, setBonusNotice] = useState("");
  const [studentNumber, setStudentNumber] = useState<string>("");
  const [editingNumber, setEditingNumber] = useState(false);
  const [draftNumber, setDraftNumber] = useState("");
  const [numberBusy, setNumberBusy] = useState(false);
  const [numberNotice, setNumberNotice] = useState("");
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; title: string } | null>(null);
  const [terms, setTerms] = useState<SchoolTerm[]>(() => [defaultThaiTerm()]);
  const [periodMode, setPeriodMode] = useState<PeriodMode>("term");
  const [selectedTermId, setSelectedTermId] = useState<string>(() => defaultThaiTerm().id);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => currentMonthKey());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ts = await fetchTerms();
      if (cancelled || !ts || ts.length === 0) return;
      setTerms(ts);
      const cur = ts.find((t) => t.isCurrent) ?? ts[0];
      if (cur) setSelectedTermId(cur.id);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [a, l] = await Promise.all([fetchStudentAttendance(code), fetchStudentLeaves(code)]);
      if (cancelled) return;
      setAttendance(a ?? []);
      setLeaves(l ?? []);
      if (!isSupabaseConfigured) {
        setFacePhoto(null);
        return;
      }
      const { data } = await supabase
        .from("students")
        .select("id,photo_url,face_status,twin_flag,class_no,pending_photo_url,pin_hash,pin_code")
        .eq("student_code", code)
        .single();
      if (cancelled) return;
      const row = data as {
        id: string;
        photo_url: string | null;
        face_status: string;
        twin_flag: boolean | null;
        class_no: string | null;
        pending_photo_url: string | null;
        pin_hash: string | null;
        pin_code: string | null;
      } | null;
      setStudentDbId(row?.id ?? null);
      setFaceStatus(row?.face_status ?? "unregistered");
      setFacePhoto(row?.face_status === "registered" ? (row.photo_url ?? null) : null);
      setPendingPhoto(
        row?.face_status === "pending"
          ? (row.pending_photo_url ?? row.photo_url ?? null)
          : (row?.pending_photo_url ?? null)
      );
      setHasPin(Boolean(row?.pin_hash || row?.pin_code));
      setPinCode(row?.pin_code ?? null);
      setTwinFlag(row?.twin_flag === true);
      setStudentNumber(row?.class_no ?? "");

      // โหลดคะแนนพิเศษ
      const bonus = await fetchBonusScores(code);
      if (!cancelled) setBonusScores(bonus ?? []);
      const total = await fetchBonusScoreTotal(code);
      if (!cancelled) setBonusTotal(total ?? 0);

      // โหลดประวัติสอบซ่อม (submissions ทั้งหมดของนักเรียนคนนี้)
      const { data: studentRow } = await supabase
        .from("students")
        .select("id")
        .eq("student_code", code)
        .single();
      if (cancelled) return;
      if (studentRow) {
        const { data: rData } = await supabase
          .from("submissions")
          .select("id, attempt_no, score, submitted_at, assignment_id, assignments(title, max_score)")
          .eq("student_id", studentRow.id)
          .order("submitted_at", { ascending: true });
        if (!cancelled && rData) {
          const rows = rData as unknown as Array<{
            id: string;
            attempt_no: number;
            score: number | null;
            submitted_at: string;
            assignments: { title: string; max_score: number } | null;
          }>;
          const latestMap = new Map<string, string>();
          for (const r of rows) {
            if (r.assignments) latestMap.set(r.assignments.title, r.id);
          }
          setRetakes(
            rows.map((r) => ({
              id: r.id,
              assignmentTitle: r.assignments?.title ?? "-",
              maxScore: r.assignments?.max_score ?? 0,
              attemptNo: r.attempt_no,
              score: r.score,
              submittedAt: r.submitted_at,
              isLatest: latestMap.get(r.assignments?.title ?? "") === r.id,
            })),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code]);

  const toggleTwin = async () => {
    const next = !twinFlag;
    setTwinFlag(next);
    if (isSupabaseConfigured) {
      const { error } = await supabase
        .from("students")
        .update({ twin_flag: next })
        .eq("student_code", code);
      if (error) setTwinFlag(!next);
    }
  };

  const deleteLeaveItem = async (id: string) => {
    const target = leaves?.find((l) => l.id === id) ?? null;
    if (!target) return;
    const leaveLabel = `${LEAVE_TYPE_LABEL[target.type] || "ใบลา"} วันที่ ${fmtDate(target.dateFrom)}`;
    if (!window.confirm(`ต้องการลบรายการนี้ (${leaveLabel}) ออกจากระบบหรือไม่?`)) return;
    const ok = await deleteLeave(id);
    if (!ok) {
      setLeaveNotice("ลบใบลาไม่สำเร็จ — โปรดลองอีกครั้ง");
      return;
    }
    setLeaves((rows) => rows?.filter((x) => x.id !== id) ?? []);
    setLeaveNotice("ลบรายการใบลาเรียบร้อยแล้ว");
  };

  const openEditLeave = (l: LeaveItem) => {
    setEditingLeaveId(l.id);
    setEditLeaveFrom(l.dateFrom);
    setEditLeaveTo(l.dateTo);
    setEditLeaveType(l.type);
    setEditLeaveReason(l.reason);
  };

  const saveEditLeave = async () => {
    if (!editingLeaveId) return;
    setEditLeaveBusy(true);
    const ok = await updateLeave(editingLeaveId, {
      dateFrom: editLeaveFrom,
      dateTo: editLeaveTo,
      type: editLeaveType,
      reason: editLeaveReason,
    });
    setEditLeaveBusy(false);
    if (!ok) {
      setLeaveNotice("แก้ไขใบลาไม่สำเร็จ — ตรวจการเชื่อมต่อ");
      return;
    }
    setLeaves((rows) =>
      rows?.map((x) =>
        x.id === editingLeaveId
          ? {
              ...x,
              dateFrom: editLeaveFrom,
              dateTo: editLeaveTo,
              type: editLeaveType,
              reason: editLeaveReason,
            }
          : x
      ) ?? []
    );
    setEditingLeaveId(null);
    setLeaveNotice("แก้ไขใบลาแล้ว");
  };

  const openEditRecord = (a: AttendanceRow) => {
    setEditRecord(a);
    setEditStatus(a.status);
    setEditCheckIn(a.checkInAt ? a.checkInAt.slice(0, 16) : "");
  };

  const saveEditRecord = async () => {
    if (!editRecord) return;
    setEditSaving(true);
    const ok = await updateAttendanceRecord(editRecord.id, {
      status: editStatus,
      check_in_at: editCheckIn ? editCheckIn + ":00" : null,
    });
    setEditSaving(false);
    if (!ok) {
      setLeaveNotice("แก้ไขเช็คชื่อไม่สำเร็จ");
      return;
    }
    setAttendance((rows) =>
      rows?.map((x) =>
        x.id === editRecord!.id ? { ...x, status: editStatus, checkInAt: editCheckIn ? editCheckIn + ":00" : null } : x
      ) ?? []
    );
    setEditRecord(null);
    setLeaveNotice("แก้ไขเช็คชื่อแล้ว");
    const refreshed = await fetchStudentAttendance(code);
    if (refreshed) setAttendance(refreshed ?? []);
  };

  const deleteRecord = async (recordId: string) => {
    if (!window.confirm("ลบแถวเช็คชื่อนี้หรือไม่?")) return;
    const ok = await deleteAttendanceRecord(recordId);
    if (!ok) {
      setLeaveNotice("ลบแถวเช็คชื่อไม่สำเร็จ");
      return;
    }
    setAttendance((rows) => rows?.filter((x) => x.id !== recordId) ?? []);
    setLeaveNotice("ลบแถวเช็คชื่อแล้ว");
  };

  const addBonusScore = async () => {
    const s = Number(bonusScore);
    if (!Number.isFinite(s) || s < 0) {
      setBonusNotice("กรอกคะแนนเป็นตัวเลข 0 ขึ้นไป");
      return;
    }
    setBonusBusy(true);
    const ok = await saveBonusScore(code, s, bonusReason.trim() || null);
    setBonusBusy(false);
    if (!ok) {
      setBonusNotice("บันทึกคะแนนพิเศษไม่สำเร็จ");
      return;
    }
    setBonusScore("");
    setBonusReason("");
    const bonus = await fetchBonusScores(code);
    setBonusScores(bonus ?? []);
    const total = await fetchBonusScoreTotal(code);
    setBonusTotal(total ?? 0);
    setBonusNotice("บันทึกคะแนนพิเศษแล้ว");
  };

  const removeBonusScore = async (id: string) => {
    if (!window.confirm("ลบคะแนนพิเศษรายการนี้หรือไม่?")) return;
    setBonusBusy(true);
    const { error } = await supabase.from("bonus_scores").delete().eq("id", id);
    if (error) {
      setBonusNotice("ลบคะแนนพิเศษไม่สำเร็จ");
      setBonusBusy(false);
      return;
    }
    setBonusBusy(false);
    const bonus = await fetchBonusScores(code);
    setBonusScores(bonus ?? []);
    const total = await fetchBonusScoreTotal(code);
    setBonusTotal(total ?? 0);
    setBonusNotice("ลบคะแนนพิเศษแล้ว");
  };

  const deleteFace = async () => {
    if (!window.confirm(`ลบข้อมูลใบหน้าของ ${name}? (ต้องลงทะเบียนใหม่ก่อนสแกน)`)) return;
    setFaceBusy(true);
    if (isSupabaseConfigured) {
      await supabase.storage.from("face-photos").remove([`${code}.jpg`]);
      const { error } = await supabase
        .from("students")
        .update({ face_data: null, photo_url: null, face_status: "unregistered" })
        .eq("student_code", code);
      if (error) {
        setFaceBusy(false);
        return;
      }
    }
    setFacePhoto(null);
    setFaceBusy(false);
    onFaceDeleted?.(code);
  };

  const approvePendingFace = async () => {
    if (!studentDbId) return;
    setActionBusy(true);
    const res = await teacherDecideFaceEnroll(studentDbId, "approve");
    setActionBusy(false);
    if (res.ok) {
      setFaceStatus("registered");
      if (pendingPhoto) setFacePhoto(pendingPhoto);
      setPendingPhoto(null);
      alert(`✓ อนุมัติการลงทะเบียนใบหน้าของ ${name} เรียบร้อยแล้ว`);
    } else {
      alert(`อนุมัติไม่สำเร็จ: ${res.error || "เกิดข้อผิดพลาด"}`);
    }
  };

  const rejectPendingFace = async () => {
    if (!studentDbId) return;
    if (!window.confirm(`ปฏิเสธคำขอลงทะเบียนใบหน้านี้ของ ${name} หรือไม่? (นักเรียนจะต้องถ่ายภาพส่งมาใหม่)`)) return;
    setActionBusy(true);
    const res = await teacherDecideFaceEnroll(studentDbId, "reject");
    setActionBusy(false);
    if (res.ok) {
      setFaceStatus("unregistered");
      setPendingPhoto(null);
      alert(`ปฏิเสธคำขอลงทะเบียนใบหน้าแล้ว`);
    } else {
      alert(`ปฏิเสธไม่สำเร็จ: ${res.error || "เกิดข้อผิดพลาด"}`);
    }
  };

  const resetPin = async () => {
    if (!studentDbId) return;
    if (!window.confirm(`รีเซ็ตรหัส PIN ของ ${name} หรือไม่? (นักเรียนจะต้องตั้ง PIN ใหม่อีกครั้ง)`)) return;
    setActionBusy(true);
    const res = await teacherResetStudentPin(studentDbId);
    setActionBusy(false);
    if (res.ok) {
      setHasPin(false);
      setPinCode(null);
      alert(`✓ รีเซ็ตรหัส PIN ของ ${name} เรียบร้อยแล้ว`);
    } else {
      alert(`รีเซ็ต PIN ไม่สำเร็จ: ${res.error || "เกิดข้อผิดพลาด"}`);
    }
  };

  const promptSetPin = async () => {
    if (!studentDbId) return;
    const input = window.prompt(`ตั้งรหัส PIN ใหม่ให้ ${name} (ตัวเลข 4-6 หลัก):`, pinCode || "");
    if (!input || !input.trim()) return;
    const clean = input.trim();
    if (!/^[0-9]{4,6}$/.test(clean)) {
      alert("รหัส PIN ต้องเป็นตัวเลข 4-6 หลักเท่านั้น");
      return;
    }
    setActionBusy(true);
    const res = await teacherSetStudentPin(studentDbId, clean);
    setActionBusy(false);
    if (res.ok) {
      setPinCode(clean);
      setHasPin(true);
      alert(`✓ ตั้งรหัส PIN ของ ${name} เป็น "${clean}" เรียบร้อยแล้ว`);
    } else {
      alert(`ตั้ง PIN ไม่สำเร็จ: ${res.error || "เกิดข้อผิดพลาด"}`);
    }
  };

  const saveStudentNumber = async () => {
    if (!draftNumber.trim()) return;
    setNumberBusy(true);
    setNumberNotice("");
    if (isSupabaseConfigured) {
      const { error } = await supabase
        .from("students")
        .update({ class_no: draftNumber.trim() })
        .eq("student_code", code);
      if (error) {
        setNumberBusy(false);
        setNumberNotice("บันทึกเลขที่ไม่สำเร็จ");
        return;
      }
    }
    setStudentNumber(draftNumber.trim());
    setEditingNumber(false);
    setNumberBusy(false);
    setNumberNotice("✓ บันทึกเลขที่แล้ว (ระบบจะเรียงลำดับให้อัตโนมัติ)");
  };

  const { periodFrom, periodTo, periodLabel } = useMemo(() => {
    if (periodMode === "term") {
      const t = terms.find((x) => x.id === selectedTermId) ?? terms[0] ?? defaultThaiTerm();
      return {
        periodFrom: t.startsOn,
        periodTo: t.endsOn,
        periodLabel: `${t.name} (${formatThaiDateRange(t.startsOn, t.endsOn)})`,
      };
    }
    if (periodMode === "month") {
      const range = monthDateRange(selectedMonth);
      return {
        periodFrom: range.from,
        periodTo: range.to,
        periodLabel: `เดือน${formatThaiMonth(selectedMonth)}`,
      };
    }
    return {
      periodFrom: null,
      periodTo: null,
      periodLabel: "ทั้งหมด (ทุกภาคเรียน)",
    };
  }, [periodMode, terms, selectedTermId, selectedMonth]);

  const filteredAttendance = useMemo(
    () => (attendance ? filterAttendanceByRange(attendance, periodFrom, periodTo) : null),
    [attendance, periodFrom, periodTo],
  );

  const filteredLeaves = useMemo(
    () => (leaves ? filterLeavesByRange(leaves, periodFrom, periodTo) : null),
    [leaves, periodFrom, periodTo],
  );

  const summary = useMemo(() => {
    if (!attendance || !leaves) return null;
    return computeAttendanceSummary({
      attendance,
      leaves,
      from: periodFrom,
      to: periodTo,
    });
  }, [attendance, leaves, periodFrom, periodTo]);

  const loading = attendance === null || leaves === null || retakes === null;

  return (
    <Modal title="ประวัตินักเรียน" onClose={onClose} maxWidth="max-w-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f1f5fa] p-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold text-[#16233a]">{name}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-[#5b6b82]">
            <span>
              รหัส <span className="font-mono font-semibold text-[#16233a]">{code}</span>
            </span>
            <span>·</span>
            <span>
              กลุ่ม <span className="font-semibold text-[#16233a]">{group}</span>
            </span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <span>เลขที่:</span>
              {editingNumber ? (
                <span className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    max="99"
                    value={draftNumber}
                    onChange={(e) => setDraftNumber(e.target.value)}
                    className="h-7 w-16 rounded border border-[#2474c6] bg-white px-1.5 text-center text-[13px] font-bold text-[#16233a] focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => void saveStudentNumber()}
                    disabled={numberBusy}
                    className="rounded bg-[#1e8e3e] px-2 py-0.5 text-[11.5px] font-bold text-white hover:brightness-110 disabled:opacity-40"
                  >
                    {numberBusy ? "..." : "บันทึก"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingNumber(false)}
                    className="rounded bg-[#5b6b82] px-1.5 py-0.5 text-[11.5px] font-semibold text-white hover:bg-[#465364]"
                  >
                    ยกเลิก
                  </button>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-[#2474c6]">
                  <span>{studentNumber || "-"}</span>
                  <button
                    type="button"
                    title="แก้ไขเลขที่"
                    onClick={() => {
                      setDraftNumber(studentNumber);
                      setEditingNumber(true);
                      setNumberNotice("");
                    }}
                    className="ml-0.5 rounded p-0.5 text-[#5b6b82] hover:bg-white hover:text-[#2474c6]"
                  >
                    <PencilIcon className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
            </span>
          </p>
          {numberNotice && (
            <p className="mt-1 text-[12px] font-medium text-[#1e8e3e]">
              {numberNotice}
            </p>
          )}
        </div>

        {/* ปุ่มพิมพ์รายงานตัวใหญ่เด่นชัด */}
        <button
          type="button"
          onClick={() => setPrintModalOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#1e8e3e] px-3.5 py-2 text-[13px] font-bold text-white shadow-sm transition hover:bg-[#166c2e] active:scale-95"
        >
          <span>🖨️</span>
          <span>พิมพ์ใบรายงานผล (PDF)</span>
        </button>
      </div>

      {/* สรุปรายบุคคล: ขาด ลา มา สาย กิจกรรม */}
      <div className="mt-3.5 rounded-xl border border-[#d8e0ec] bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef2f7] pb-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[14.5px] font-bold text-[#16233a]">📊 สรุปการเข้าเรียนรายบุคคล</span>
            <span className="text-[12px] font-medium text-[#5b6b82]">(ขาด ลา มา สาย กิจกรรม)</span>
          </div>
          {summary && (
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11.5px] font-bold text-white shadow-2xs",
                  summary.passed ? "bg-[#1e8e3e]" : "bg-[#c62828]",
                )}
              >
                {summary.passed ? "✓ ผ่านเกณฑ์ (≥80%)" : "⚠️ ต่ำกว่าเกณฑ์ (<80%)"}
              </span>
              <span className="text-[12.5px] font-bold text-[#16233a]">
                มาเรียน {summary.pct}%
              </span>
            </div>
          )}
        </div>

        {/* ตัวกรองช่วงเวลา: รายภาคเรียน / รายเดือน / ทั้งหมด */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f8fafc] px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-md border border-[#d8e0ec] bg-white p-0.5 text-[12px]">
              {(
                [
                  { id: "term", label: "รายภาคเรียน" },
                  { id: "month", label: "รายเดือน" },
                  { id: "all", label: "ทั้งหมด" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPeriodMode(m.id)}
                  className={cn(
                    "rounded px-2.5 py-1 font-bold transition-colors",
                    periodMode === m.id
                      ? "bg-[#16233a] text-white"
                      : "text-[#5b6b82] hover:text-[#16233a]",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {periodMode === "term" ? (
              <select
                aria-label="เลือกภาคเรียน"
                value={selectedTermId}
                onChange={(e) => setSelectedTermId(e.target.value)}
                className="h-8 rounded-md border border-[#d8e0ec] bg-white px-2 text-[12.5px] font-semibold text-[#16233a] focus:border-[#2474c6] focus:outline-none"
              >
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}{t.isCurrent ? " (ปัจจุบัน)" : ""}
                  </option>
                ))}
              </select>
            ) : periodMode === "month" ? (
              <input
                type="month"
                aria-label="เลือกเดือน"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                className="h-8 rounded-md border border-[#d8e0ec] bg-white px-2 text-[12.5px] font-semibold text-[#16233a] focus:border-[#2474c6] focus:outline-none"
              />
            ) : null}
          </div>
          <span className="text-[11.5px] font-medium text-[#5b6b82]">
            {periodLabel}
          </span>
        </div>

        {/* 5 กล่องสถิติ ขาด ลา มา สาย กิจกรรม */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {/* ขาด */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 text-center transition hover:shadow-xs">
            <span className="text-[12px] font-bold text-rose-700">ขาดเรียน</span>
            <span className="my-0.5 text-[24px] font-black text-rose-600">
              {summary ? summary.absent : "-"}
            </span>
            <span className="text-[11px] font-medium text-rose-600">
              {summary && summary.late >= 3 ? (
                <span title="รวมมาสาย 3 ครั้งเป็นขาด 1 ครั้ง">
                  (เทียบเท่า {summary.absent + Math.floor(summary.late / 3)})
                </span>
              ) : (
                "ครั้ง"
              )}
            </span>
          </div>

          {/* ลา */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 text-center transition hover:shadow-xs">
            <span className="text-[12px] font-bold text-sky-800">ลาเรียน</span>
            <span className="my-0.5 text-[24px] font-black text-sky-600">
              {summary ? summary.leaveDays : "-"}
            </span>
            <span
              className="text-[10px] text-sky-700"
              title={`ป่วย ${summary?.sickCount ?? 0} วัน / กิจ ${summary?.personalCount ?? 0} วัน / อื่นๆ ${summary?.otherCount ?? 0} วัน (${summary?.leaveRequestsCount ?? 0} ใบลา)`}
            >
              วัน · ป่วย {summary?.sickCount ?? 0} · กิจ {summary?.personalCount ?? 0}
              {summary?.leaveRequestsCount ? ` (${summary.leaveRequestsCount} ใบ)` : ""}
            </span>
          </div>

          {/* มา */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-center transition hover:shadow-xs">
            <span className="text-[12px] font-bold text-emerald-800">มาเรียน</span>
            <span className="my-0.5 text-[24px] font-black text-emerald-600">
              {summary ? summary.present : "-"}
            </span>
            <span className="text-[11px] font-medium text-emerald-600">วัน</span>
          </div>

          {/* สาย */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-center transition hover:shadow-xs">
            <span className="text-[12px] font-bold text-amber-800">มาสาย</span>
            <span className="my-0.5 text-[24px] font-black text-amber-600">
              {summary ? summary.late : "-"}
            </span>
            <span className="text-[11px] font-medium text-amber-600">ครั้ง</span>
          </div>

          {/* กิจกรรม */}
          <div className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center rounded-xl border border-teal-200 bg-teal-50/70 p-2.5 text-center transition hover:shadow-xs">
            <span className="text-[12px] font-bold text-teal-800">กิจกรรม</span>
            <span className="my-0.5 text-[24px] font-black text-teal-700">
              {summary ? summary.activity : "-"}
            </span>
            <span className="text-[11px] font-medium text-teal-600">ครั้ง</span>
          </div>
        </div>

        {summary && summary.late >= 3 && (
          <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-[12px] text-amber-900">
            ⏱️ มาสายสะสม <strong>{summary.late}</strong> ครั้ง คิดเทียบเท่าขาดเรียน <strong>{Math.floor(summary.late / 3)}</strong> ครั้ง (ตามเกณฑ์สาย 3 ครั้ง = ขาด 1 คาบ) · ยอดขาดเทียบเท่ารวม: <strong>{summary.absent + Math.floor(summary.late / 3)}</strong> ครั้ง
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#f1f5fa] pt-2 text-[12px] text-[#5b6b82]">
          <span>
            รวมวันที่มีข้อมูลเช็กชื่อสะสม: <strong>{summary?.totalDays ?? 0}</strong> วัน
          </span>
          <button
            type="button"
            onClick={() => setPrintModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2474c6] px-3 py-1.5 text-[12px] font-bold text-white shadow-2xs transition hover:bg-[#1a5da3] active:scale-95"
          >
            <span>🖨️</span>
            <span>ดูตัวอย่าง &amp; พิมพ์ใบรายงาน (A4/PDF)</span>
          </button>
        </div>
      </div>

      <h4 className="mb-1.5 mt-4 text-[14.5px] font-bold text-[#16233a]">
        รูปใบหน้าที่ลงทะเบียน
      </h4>
      <button
        type="button"
        onClick={() => void toggleTwin()}
        aria-pressed={twinFlag}
        title="ปักธงแล้ว scanner จะบังคับยืนยันมือทุกครั้ง (ใช้ได้แม้ยังไม่ลงทะเบียนใบหน้า)"
        className={
          twinFlag
            ? "mb-2 rounded-md bg-[#6a1b9a] px-2.5 py-1 text-[12.5px] font-bold text-white"
            : "mb-2 rounded-md border border-[#d8e0ec] bg-white px-2.5 py-1 text-[12.5px] font-bold text-[#5b6b82] hover:bg-[#f1f5fa]"
        }
      >
        {twinFlag ? "★ ปักธงแฝดแล้ว" : "☆ ปักธงแฝด"}
      </button>
      {/* กล่องคำขอลงทะเบียนใบหน้ารอครูอนุมัติ */}
      {pendingPhoto ? (
        <div className="mb-3 rounded-xl border-2 border-[#f59e0b] bg-[#fffbeb] p-3 shadow-sm">
          <div className="flex items-center gap-1.5 text-[14px] font-bold text-[#b45309]">
            <span>⏳ คำขอลงทะเบียนใบหน้า (รอครูอนุมัติ)</span>
          </div>
          <p className="mt-0.5 text-[12px] text-[#78350f]">
            นักเรียนส่งคำขอลงทะเบียนใบหน้าด้วยตนเอง กรุณาตรวจสอบว่าเป็นตัวจริงแล้วกดยืนยัน
          </p>
          <div className="mt-2.5 flex items-center gap-3">
            <div
              className="group relative h-24 w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 border-[#f59e0b] shadow-xs"
              onClick={() => setPreviewPhoto({ url: pendingPhoto, title: `ภาพรออนุมัติของ ${name}` })}
              title="คลิกเพื่อดูรูปขนาดเต็ม"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pendingPhoto}
                alt={`ภาพรออนุมัติของ ${name}`}
                className="h-full w-full object-cover transition duration-150 group-hover:scale-105"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
                <EyeIcon className="h-5 w-5 text-white drop-shadow-md" />
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewPhoto({ url: pendingPhoto, title: `ภาพรออนุมัติของ ${name}` })}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#f59e0b] bg-white px-3 py-1 text-[12px] font-semibold text-[#b45309] hover:bg-[#fffbeb]"
              >
                <EyeIcon className="h-3.5 w-3.5 text-[#b45309]" />
                <span>ดูรูปเต็ม</span>
              </button>
              <button
                type="button"
                onClick={() => void approvePendingFace()}
                disabled={actionBusy}
                className="rounded-lg bg-[#16a34a] px-3 py-1.5 text-[13px] font-bold text-white shadow-sm hover:bg-[#15803d] disabled:opacity-50"
              >
                {actionBusy ? "กำลังบันทึก..." : "✓ อนุมัติใบหน้านี้"}
              </button>
              <button
                type="button"
                onClick={() => void rejectPendingFace()}
                disabled={actionBusy}
                className="rounded-lg border border-[#ef4444] bg-white px-3 py-1 text-[12px] font-semibold text-[#dc2626] hover:bg-[#fef2f2] disabled:opacity-50"
              >
                ✕ ปฏิเสธ (ให้ถ่ายใหม่)
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {facePhoto === undefined ? (
        <p className="py-2 text-center text-[13.5px] text-[#5b6b82]">กำลังโหลด...</p>
      ) : facePhoto ? (
        <div className="flex items-center gap-3 rounded-lg border border-[#e4eaf3] p-2.5">
          <div
            className="group relative h-24 w-20 shrink-0 cursor-pointer overflow-hidden rounded-md border border-[#d8e0ec] shadow-xs"
            onClick={() => setPreviewPhoto({ url: facePhoto, title: `รูปลงทะเบียนใบหน้าของ ${name}` })}
            title="คลิกเพื่อดูรูปภาพขนาดเต็ม"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={facePhoto}
              alt={`รูปลงทะเบียนของ ${name}`}
              className="h-full w-full object-cover transition duration-150 group-hover:scale-105"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
              <EyeIcon className="h-5 w-5 text-white drop-shadow-md" />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-[#1e8e3e]">ลงทะเบียนแล้ว</p>
            <p className="text-[12px] text-[#5b6b82]">เทียบว่าเป็นตัวจริงหรือไม่</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewPhoto({ url: facePhoto, title: `รูปลงทะเบียนใบหน้าของ ${name}` })}
                className="inline-flex items-center gap-1 rounded-md border border-[#d8e0ec] bg-white px-2.5 py-1 text-[12.5px] font-semibold text-[#16233a] hover:bg-[#f1f5fa]"
                title="คลิกเพื่อดูรูปภาพขนาดเต็ม"
              >
                <EyeIcon className="h-3.5 w-3.5 text-[#5b6b82]" />
                <span>ดูรูปเต็ม</span>
              </button>
              {onEnroll ? (
                <button
                  type="button"
                  onClick={() => onEnroll(code)}
                  className="rounded-md bg-[#2474c6] px-2.5 py-1 text-[12.5px] font-bold text-white hover:bg-[#1a5da3]"
                >
                  ลงทะเบียนใหม่
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void deleteFace()}
                disabled={faceBusy}
                className="rounded-md bg-[#fdecec] px-2.5 py-1 text-[12.5px] font-bold text-[#c62828] hover:brightness-95 disabled:opacity-40"
              >
                {faceBusy ? "กำลังลบ..." : "ลบใบหน้า"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-[#fef6ec] px-3 py-2.5 text-center">
          <p className="text-[13px] font-semibold text-[#e65100]">
            ไม่มีรูปอ้างอิง{isSupabaseConfigured ? " (ลงทะเบียนก่อนระบบเก็บรูป หรือยังไม่ลงทะเบียน)" : ""}
          </p>
          {onEnroll ? (
            <button
              type="button"
              onClick={() => onEnroll(code)}
              className="mt-1.5 rounded-md bg-[#ef8c1a] px-3 py-1.5 text-[12.5px] font-bold text-white hover:brightness-110"
            >
              ลงทะเบียนใบหน้า
            </button>
          ) : null}
        </div>
      )}

      {/* จัดการรหัส PIN ส่วนตัวของนักเรียน */}
      <div className="mt-2.5 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-[#1e293b]">
              🔑 รหัส PIN ส่วนตัว:{" "}
              {pinCode ? (
                <span className="font-mono text-[16px] font-bold tracking-widest text-[#2563eb]">{pinCode}</span>
              ) : hasPin ? (
                <span className="font-medium text-[#16a34a]">ตั้งแล้ว (เข้ารหัส)</span>
              ) : (
                <span className="text-[#94a3b8]">ยังไม่ตั้ง</span>
              )}
            </p>
            <p className="text-[11.5px] text-[#64748b]">ใช้นักเรียนเข้าดูข้อมูลเมื่อแสงมืด/กล้องมีปัญหา</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            {hasPin || pinCode ? (
              <button
                type="button"
                onClick={() => void resetPin()}
                disabled={actionBusy}
                className="rounded-md border border-[#cbd5e1] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#dc2626] hover:bg-[#fee2e2] disabled:opacity-50"
                title="รีเซ็ต PIN กรณีนักเรียนลืมรหัส"
              >
                รีเซ็ต PIN
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void promptSetPin()}
              disabled={actionBusy}
              className="rounded-md bg-[#2474c6] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#1a5da3] disabled:opacity-50"
              title="ตั้งหรือเปลี่ยน PIN ให้นักเรียน"
            >
              {pinCode || hasPin ? "เปลี่ยน PIN" : "+ ตั้ง PIN ให้"}
            </button>
          </div>
        </div>
      </div>

      <div className="mb-1.5 mt-4 flex items-center justify-between">
        <h4 className="text-[14.5px] font-bold text-[#16233a]">
          ประวัติการลา ({filteredLeaves?.length ?? 0})
        </h4>
        {leaveNotice && !editingLeaveId ? (
          <span className="text-[12px] font-semibold text-[#1e8e3e]">{leaveNotice}</span>
        ) : null}
      </div>
      {loading ? (
        <p className="py-2 text-center text-[13.5px] text-[#5b6b82]">กำลังโหลด...</p>
      ) : filteredLeaves && filteredLeaves.length > 0 ? (
        <ul className="divide-y divide-[#eef2f7]">
          {filteredLeaves.map((l) => (
            <li key={l.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-medium text-[#16233a]">
                  {fmtDate(l.dateFrom)}
                  {l.dateTo !== l.dateFrom ? ` – ${fmtDate(l.dateTo)}` : ""} ·{" "}
                  {LEAVE_TYPE_LABEL[l.type]} · {l.reason}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-md px-2 py-0.5 text-[12px] font-bold text-white",
                  STATUS_PILL[l.status],
                )}
              >
                {STATUS_LABEL[l.status]}
              </span>
              <button
                type="button"
                aria-label={`แก้ไขใบลา ${l.id}`}
                title="แก้ไขวันที่ / ชนิด / เหตุผลใบลา"
                onClick={() => void openEditLeave(l)}
                className="ml-2 rounded p-1 text-[#2474c6] hover:bg-[#e8f1fb]"
              >
                <PencilIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`ลบใบลา ${l.id}`}
                title="ลบรายการใบลา"
                onClick={() => void deleteLeaveItem(l.id)}
                className="ml-1 rounded p-1 text-[#c62828] hover:bg-[#fdecec]"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-center text-[#5b6b82]">
          ไม่มีประวัติการลาในช่วงเวลานี้
        </p>
      )}

      <h4 className="mb-1.5 mt-4 text-[14.5px] font-bold text-[#16233a]">
        ประวัติเช็กชื่อ ({filteredAttendance?.length ?? 0})
      </h4>
      {loading ? (
        <p className="py-2 text-center text-[13.5px] text-[#5b6b82]">กำลังโหลด...</p>
      ) : filteredAttendance && filteredAttendance.length > 0 ? (
        <ul className="slim-scroll max-h-[220px] divide-y divide-[#eef2f7] overflow-y-auto">
          {filteredAttendance.map((a) => (
            <li key={a.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-medium text-[#16233a]">
                  {fmtDate(a.date)} · {a.time} · {a.group}
                  {a.periodNo !== null ? ` · คาบที่ ${a.periodNo}` : ""}
                  {a.confidence !== null ? ` · ${a.confidence}%` : ""}
                </p>
                <p className="text-[12px] text-[#8a97ab]">
                  {a.status === "activity" && a.activityName
                    ? `กิจกรรม: ${a.activityName} · `
                    : ""}
                  {a.method === "manual" ? "ครูยืนยันตัวตน" : a.method === "qr" ? "สแกน QR" : "สแกนใบหน้า"}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-md px-2 py-0.5 text-[12px] font-bold text-white",
                  STATUS_PILL[a.status],
                )}
              >
                {STATUS_LABEL[a.status]}
              </span>
              <button
                type="button"
                aria-label={`แก้ไขเช็คชื่อ ${a.id}`}
                title="แก้ไขสถานะ / เวลาเช็คชื่อ"
                onClick={() => void openEditRecord(a)}
                className="ml-2 rounded p-1 text-[#2474c6] hover:bg-[#e8f1fb]"
              >
                <PencilIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`ลบเช็คชื่อ ${a.id}`}
                title="ลบแถวเช็คชื่อนี้"
                onClick={() => void deleteRecord(a.id)}
                className="ml-2 rounded p-1 text-[#c62828] hover:bg-[#fdecec]"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-center text-[#5b6b82]">
          ยังไม่มีประวัติเช็กชื่อ — เริ่มสแกนที่หน้า Daily Scanner
        </p>
      )}

      {/* ประวัติสอบซ่อม */}
      <h4 className="mb-1.5 mt-4 text-[14.5px] font-bold text-[#16233a]">
        ประวัติสอบซ่อม ({retakes?.length ?? 0})
      </h4>
      {loading ? (
        <p className="py-2 text-center text-[13.5px] text-[#5b6b82]">กำลังโหลด...</p>
      ) : retakes && retakes.length > 0 ? (
        <div className="slim-scroll max-h-[220px] divide-y divide-[#eef2f7] overflow-y-auto rounded-lg border border-[#eef2f7]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[#f8fafc] text-[12px] font-bold text-[#16233a]">
              <tr>
                <th className="px-3 py-1.5">งาน</th>
                <th className="px-3 py-1.5 text-center">ครั้งที่</th>
                <th className="px-3 py-1.5 text-center">คะแนน</th>
                <th className="px-3 py-1.5 text-center">เต็ม</th>
                <th className="px-3 py-1.5">วันที่สอบ</th>
                <th className="px-3 py-1.5 text-center">สถานะ</th>
              </tr>
            </thead>
            <tbody>
              {retakes.map((r) => (
                <tr key={r.id} className="border-t border-[#eef2f7]">
                  <td className="px-3 py-1.5 whitespace-nowrap">{r.assignmentTitle}</td>
                  <td className="px-3 py-1.5 text-center">{r.attemptNo}</td>
                  <td className="px-3 py-1.5 text-center font-bold">
                    {r.score === null ? "-" : r.score}
                  </td>
                  <td className="px-3 py-1.5 text-center text-[#8a97ab]">{r.maxScore}</td>
                  <td className="px-3 py-1.5 text-[#5b6b82]">
                    {new Date(r.submittedAt).toLocaleDateString("th-TH", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <span
                      className={cn(
                        "inline-flex items-center justify-center rounded-md px-2 py-0.5 text-[11px] font-bold",
                        r.isLatest
                          ? "bg-[#e6f4ea] text-[#166c2e]"
                          : "bg-[#f1f5fa] text-[#5b6b82]",
                      )}
                    >
                      {r.isLatest ? "คะแนนปัจจุบัน" : "เก่า"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-2 text-center text-[#5b6b82]">ยังไม่มีประวัติสอบซ่อม</p>
      )}

      {/* คะแนนพิเศษ */}
      <h4 className="mb-1.5 mt-4 text-[14.5px] font-bold text-[#16233a]">
        คะแนนพิเศษ ({bonusScores?.length ?? 0}) <span className="ml-2 text-[12px] font-normal text-[#5b6b82]">รวม {bonusTotal ?? 0} คะแนน</span>
      </h4>
      {loading ? (
        <p className="py-2 text-center text-[13.5px] text-[#5b6b82]">กำลังโหลด...</p>
      ) : bonusScores && bonusScores.length > 0 ? (
        <div className="slim-scroll max-h-[220px] divide-y divide-[#eef2f7] overflow-y-auto rounded-lg border border-[#eef2f7]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[#fef6ec] text-[12px] font-bold text-[#e65100]">
              <tr>
                <th className="px-3 py-1.5 text-center">วันที่</th>
                <th className="px-3 py-1.5 text-center">คะแนน</th>
                <th className="px-3 py-1.5">เหตุผล</th>
                <th className="px-3 py-1.5 text-center">ลบ</th>
              </tr>
            </thead>
            <tbody>
              {bonusScores.map((b) => (
                <tr key={b.id} className="border-t border-[#eef2f7]">
                  <td className="px-3 py-1.5 text-[#5b6b82]">
                    {new Date(b.createdAt).toLocaleDateString("th-TH", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-3 py-1.5 text-center font-bold text-[#e65100]">{b.score}</td>
                  <td className="px-3 py-1.5">{b.reason ?? "-"}</td>
                  <td className="px-3 py-1.5 text-center">
                    <button
                      type="button"
                      aria-label={`ลบคะแนนพิเศษ ${b.id}`}
                      onClick={() => void removeBonusScore(b.id)}
                      className="rounded p-1 text-[#c62828] hover:bg-[#fdecec]"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-2 text-center text-[#5b6b82]">ยังไม่มีคะแนนพิเศษ</p>
      )}

      {/* ฟอร์มเพิ่มคะแนนพิเศษ */}
      <div className="mt-3 rounded-lg border border-[#eef2f7] p-3">
        <h5 className="mb-2 text-[13px] font-bold text-[#16233a]">เพิ่มคะแนนพิเศษ</h5>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="block text-[13px] font-medium text-[#16233a]">
            คะแนน
            <input
              type="number"
              min="0"
              value={bonusScore}
              onChange={(e) => setBonusScore(e.target.value)}
              className="mt-1 h-10 rounded-lg border border-[#d8e0ec] bg-white px-3 text-[13px] focus:border-[#2474c6] focus:outline-none"
            />
          </label>
          <label className="col-span-2 block text-[13px] font-medium text-[#16233a]">
            เหตุผล
            <input
              type="text"
              value={bonusReason}
              onChange={(e) => setBonusReason(e.target.value)}
              placeholder="เช่น ช่วยงานครู, สอบซ่อมพิเศษ"
              className="mt-1 h-10 rounded-lg border border-[#d8e0ec] bg-white px-3 text-[13px] focus:border-[#2474c6] focus:outline-none"
            />
          </label>
          <div className="col-span-2">
            <button
              type="button"
              onClick={() => void addBonusScore()}
              disabled={bonusBusy}
              className="rounded-md bg-[#1e8e3e] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#1a5da3] disabled:opacity-40"
            >
              {bonusBusy ? "กำลังบันทึก..." : "บันทึกคะแนนพิเศษ"}
            </button>
            {bonusNotice ? (
              <span className="ml-3 text-[12px] font-medium text-[#1e8e3e]">{bonusNotice}</span>
            ) : null}
          </div>
        </div>
      </div>

      {/* แก้ไขใบลา */}
      {editingLeaveId ? (
        <Modal title="แก้ไขใบลา" onClose={() => setEditingLeaveId(null)}>
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-1 block text-[13px] font-medium text-[#16233a]">
              ลาตั้งแต่วันที่
              <input
                type="date"
                value={editLeaveFrom}
                onChange={(e) => setEditLeaveFrom(e.target.value)}
                className="mt-1 h-10 rounded-lg border border-[#d8e0ec] bg-white px-3 text-[13px] focus:border-[#2474c6] focus:outline-none"
              />
            </label>
            <label className="col-span-1 block text-[13px] font-medium text-[#16233a]">
              ถึงวันที่
              <input
                type="date"
                value={editLeaveTo}
                onChange={(e) => setEditLeaveTo(e.target.value)}
                className="mt-1 h-10 rounded-lg border border-[#d8e0ec] bg-white px-3 text-[13px] focus:border-[#2474c6] focus:outline-none"
              />
            </label>
            <label className="col-span-1 block text-[13px] font-medium text-[#16233a]">
              ประเภท
              <select
                value={editLeaveType}
                onChange={(e) => setEditLeaveType(e.target.value as LeaveType)}
                className="mt-1 h-10 rounded-lg border border-[#d8e0ec] bg-white px-3 text-[13px] focus:border-[#2474c6] focus:outline-none"
              >
                <option value="sick">ลาป่วย</option>
                <option value="personal">ลากิจ</option>
                <option value="other">ลาอื่นๆ</option>
              </select>
            </label>
            <label className="col-span-2 block text-[13px] font-medium text-[#16233a]">
              เหตุผล
              <input
                value={editLeaveReason}
                onChange={(e) => setEditLeaveReason(e.target.value)}
                placeholder="เช่น ป่วยเป็นไข้"
                className="mt-1 h-10 rounded-lg border border-[#d8e0ec] bg-white px-3 text-[13px] focus:border-[#2474c6] focus:outline-none"
              />
            </label>
          </div>
          {leaveNotice ? (
            <p role="status" className="mt-2 rounded-lg bg-[#e8f1fb] px-3 py-2 text-[12.5px] font-medium text-[#1a5da3]">
              {leaveNotice}
            </p>
          ) : null}
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingLeaveId(null)}
              className="rounded-md bg-[#f1f5fa] px-3 py-1.5 text-[12.5px] font-semibold text-[#5b6b82] hover:bg-[#e4eaf3]"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={() => void saveEditLeave()}
              disabled={editLeaveBusy}
              className="rounded-md bg-[#2474c6] px-3 py-1.5 text-[12.5px] font-bold text-white hover:bg-[#1a5da3] disabled:opacity-40"
            >
              {editLeaveBusy ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </div>
        </Modal>
      ) : null}

      {/* แก้ไขเช็คชื่อ */}
      {editRecord ? (
        <Modal title="แก้ไขเช็คชื่อ" onClose={() => setEditRecord(null)}>
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-1 block text-[13px] font-medium text-[#16233a]">
              นักเรียน
              <span className="mt-1 block text-[13px]">{name}</span>
            </label>
            <label className="col-span-1 block text-[13px] font-medium text-[#16233a]">
              วันที่
              <span className="mt-1 block text-[13px]">{editRecord.date}</span>
            </label>
            <label className="col-span-1 block text-[13px] font-medium text-[#16233a]">
              สถานะ
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as AttendanceStatus)}
                className="mt-1 h-10 rounded-lg border border-[#d8e0ec] bg-white px-3 text-[13px] focus:border-[#2474c6] focus:outline-none"
              >
                <option value="present">มาเรียน</option>
                <option value="late">มาสาย</option>
                <option value="absent">ขาดเรียน</option>
                <option value="activity">กิจกรรม</option>
              </select>
            </label>
            <label className="col-span-1 block text-[13px] font-medium text-[#16233a]">
              เวลาเช็คชื่อ
              <input
                type="datetime-local"
                value={editCheckIn}
                onChange={(e) => setEditCheckIn(e.target.value)}
                className="mt-1 h-10 rounded-lg border border-[#d8e0ec] bg-white px-3 text-[13px] focus:border-[#2474c6] focus:outline-none"
              />
            </label>
          </div>
          {editSaving ? (
            <p className="mt-2 text-center text-[13px] text-[#5b6b82]">กำลังบันทึก...</p>
          ) : null}
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditRecord(null)}
              className="rounded-md bg-[#f1f5fa] px-3 py-1.5 text-[12.5px] font-semibold text-[#5b6b82] hover:bg-[#e4eaf3]"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={() => void saveEditRecord()}
              disabled={editSaving}
              className="rounded-md bg-[#2474c6] px-3 py-1.5 text-[12.5px] font-bold text-white hover:bg-[#1a5da3] disabled:opacity-40"
            >
              บันทึก
            </button>
          </div>
        </Modal>
      ) : null}

      <StudentAttendanceReportModal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        student={{ code, name, group, number: studentNumber }}
        periodLabel={periodLabel}
        preloadedSummary={summary}
        preloadedAttendance={filteredAttendance}
        preloadedLeaves={filteredLeaves}
      />

      {previewPhoto ? (
        <Modal
          title={previewPhoto.title}
          onClose={() => setPreviewPhoto(null)}
          maxWidth="max-w-lg"
        >
          <div className="space-y-3">
            <div className="relative flex max-h-[70vh] items-center justify-center overflow-hidden rounded-xl bg-black/90 p-2 shadow-inner">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewPhoto.url}
                alt={previewPhoto.title}
                className="max-h-[60vh] w-auto max-w-full rounded-lg object-contain shadow-2xl"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[13px] text-[#5b6b82]">
              <div>
                <span className="font-semibold text-[#16233a]">{name}</span>
                <span className="ml-1 text-[12px] text-[#5b6b82]">
                  (รหัส {code} · ห้อง {group}{studentNumber ? ` · เลขที่ ${studentNumber}` : ""})
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {onEnroll ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewPhoto(null);
                      onEnroll(code);
                    }}
                    className="rounded-md bg-[#2474c6] px-3 py-1.5 text-[12.5px] font-bold text-white shadow-2xs hover:bg-[#1a5da3]"
                  >
                    📸 ลงทะเบียนใหม่
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  className="rounded-md border border-[#d8e0ec] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#16233a] hover:bg-[#f8fafc]"
                >
                  ปิด
                </button>
              </div>
            </div>
          </div>
        </Modal>
      ) : null}
    </Modal>
  );
}
