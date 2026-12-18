// รายการประวัติการอัปเดตระบบ (เรียงจากเวอร์ชันล่าสุดอยู่บนสุดเสมอ)
// วิธีอัปเดตเมื่อมีฟีเจอร์หรือการแก้ไขใหม่:
// 1. เพิ่มรายการใหม่ไว้บนสุดของ APP_RELEASES
// 2. แก้ค่า version / date / title ใน public/version.json ให้ตรงกัน

export type ReleaseAudience = "all" | "teacher" | "student";
export type ReleaseBadge = "new" | "improve" | "fix";

export type ReleaseItem = {
  audience: ReleaseAudience;
  badge: ReleaseBadge;
  text: string;
};

export type AppRelease = {
  version: string;
  date: string;
  title: string;
  items: ReleaseItem[];
};

export const APP_RELEASES: AppRelease[] = [
  {
    version: "2026.12.18",
    date: "18 ธ.ค. 2569",
    title: "ตัวเลขสรุปการเข้าเรียนตรงกันทุกหน้าจอ & ตัวกรองรายภาคเรียน/รายเดือน",
    items: [
      {
        audience: "all",
        badge: "improve",
        text: "ปรับสูตรคำนวณสรุปวันมาเรียนและวันลาเรียนฝั่งครูและฝั่งนักเรียนให้ตรงกัน 100% ตัดวันลาซ้ำซ้อนและวันที่มีเช็คชื่อจริงออก",
      },
      {
        audience: "teacher",
        badge: "new",
        text: "เพิ่มตัวกรองรายภาคเรียน / รายเดือน / ทั้งหมด ในหน้าประวัตินักเรียน, สรุปรายบุคคล และใบพิมพ์รายงานผล (PDF)",
      },
    ],
  },
  {
    version: "2026.12.15",
    date: "15 ธ.ค. 2569",
    title: "ป้องกันสลับวิชาผิด & แจ้งเตือนกันลืมบันทึกคะแนน",
    items: [
      {
        audience: "teacher",
        badge: "improve",
        text: "คงชื่อวิชาที่เปิดสอนอยู่เดิมเมื่อเปลี่ยนห้องเรียนในหน้างานและคะแนน ไม่เด้งไปวิชาประวัติเก่าที่ตารางว่าง",
      },
      {
        audience: "teacher",
        badge: "new",
        text: "เพิ่มแถบแจ้งเตือนและหน้าต่างยืนยันเมื่อมีคะแนนที่ยังไม่ได้กดบันทึก ป้องกันคะแนนหลุดหายตอนเปลี่ยนห้องหรือปิดแท็บ",
      },
    ],
  },
  {
    version: "2026.12.09-2",
    date: "9 ธ.ค. 2569",
    title: "ติดตั้งเป็นแอปบนมือถือได้แล้ว (PWA)",
    items: [
      {
        audience: "all",
        badge: "new",
        text: 'เพิ่มปุ่ม "ติดตั้งแอป" สำหรับติดตั้ง LOOKMEE ลงหน้าจอมือถือทั้ง Android และ iPhone เปิดใช้งานเต็มจอได้ทันทีเหมือนแอปจริง',
      },
      {
        audience: "all",
        badge: "improve",
        text: "รองรับทางลัดเข้าหน้าสแกนเข้าเรียนและสรุปประวัติจากไอคอนแอปบนมือถือ",
      },
    ],
  },
  {
    version: "2026.12.09",
    date: "9 ธ.ค. 2569",
    title: "สรุปวันมาเรียนสะสมทั้งเทอม & แจ้งเตือนอัปเดตระบบ",
    items: [
      {
        audience: "all",
        badge: "new",
        text: "เพิ่มระบบแจ้งเตือนเมื่อมีการอัปเดต พร้อมประวัติการปรับปรุงให้ครูและนักเรียนดูได้ตลอดเวลา",
      },
      {
        audience: "student",
        badge: "improve",
        text: "หน้าสรุปประวัติการเข้าเรียนแสดงยอดสะสมทั้งภาคเรียนเป็นค่าเริ่มต้น พร้อมปุ่มสลับดูเฉพาะเดือนได้ (แก้ปัญหาขึ้น 0 วันเมื่อขึ้นเดือนใหม่)",
      },
      {
        audience: "student",
        badge: "fix",
        text: "นับรวมวันลาเรียนที่ได้รับอนุมัติเข้าในยอดวันเรียนสะสม และแก้ไขการแสดงผลวันที่ให้ถูกต้อง",
      },
      {
        audience: "teacher",
        badge: "improve",
        text: "หน้ารายงานและคำขอตั้งช่วงวันที่สรุปเริ่มต้นจากวันเปิดภาคเรียนปัจจุบัน พร้อมปุ่มลัดทั้งภาคเรียน/เดือนนี้ และแสดงรายชื่อนักเรียนครบทุกคนรวมถึงคนที่ลาเรียน",
      },
    ],
  },
  {
    version: "2026.11.23",
    date: "23 พ.ย. 2569",
    title: "ซิงค์คอลัมน์งานทั้งระดับชั้น & ความปลอดภัย API Key",
    items: [
      {
        audience: "teacher",
        badge: "new",
        text: 'ปุ่ม "ซิงค์ทุกห้อง" ในหน้างานและคะแนน ให้ทุกห้องในระดับชั้นเดียวกันมีชื่อและลำดับคอลัมน์งานตรงกัน โดยคุ้มครองคะแนนเดิมไม่ให้หาย',
      },
      {
        audience: "teacher",
        badge: "improve",
        text: "ยกระดับระบบป้องกัน API Key และข้อมูลความลับรั่วไหล พร้อมคำสั่งตรวจสอบความปลอดภัย",
      },
    ],
  },
  {
    version: "2026.11.19",
    date: "19 พ.ย. 2569",
    title: "ระบบตรวจสอบคุณภาพใบหน้าเสี่ยง & อัตราการสแกนผ่าน",
    items: [
      {
        audience: "teacher",
        badge: "new",
        text: 'แท็บ "ตรวจสอบใบหน้าเสี่ยง" ช่วยคัดกรองนักเรียนที่มีแนวโน้มสแกนไม่ติด พร้อมแสดงอัตราการสแกนผ่านจริงทุกห้อง',
      },
    ],
  },
];

export const LATEST_APP_VERSION = APP_RELEASES[0]?.version ?? "2026.12.09";

/** กรองประวัติการอัปเดตให้แสดงเฉพาะรายการที่เกี่ยวข้องกับบทบาทของผู้ใช้ (ครู หรือ นักเรียน) */
export function getReleasesForRole(role: "teacher" | "student"): AppRelease[] {
  return APP_RELEASES.map((release) => ({
    ...release,
    items: release.items.filter(
      (item) => item.audience === "all" || item.audience === role,
    ),
  })).filter((release) => release.items.length > 0);
}
