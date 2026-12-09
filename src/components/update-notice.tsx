"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, UIButton } from "@/components/ui";
import {
  getReleasesForRole,
  LATEST_APP_VERSION,
  type ReleaseBadge,
} from "@/data/changelog";
import { cn } from "@/lib/cn";

const BADGE_STYLE: Record<ReleaseBadge, { label: string; cls: string }> = {
  new: { label: "ใหม่", cls: "bg-[#e6f4ea] text-[#166c2e]" },
  improve: { label: "ปรับปรุง", cls: "bg-[#e8f1fb] text-[#1a5da3]" },
  fix: { label: "แก้ไข", cls: "bg-[#fef6ec] text-[#b45309]" },
};

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const CHECK_THROTTLE_MS = 2 * 60 * 1000;

export function UpdateNotice({
  role,
  autoOpen = true,
  variant = "pill",
}: {
  role: "teacher" | "student";
  autoOpen?: boolean;
  variant?: "pill" | "bell";
}) {
  const releases = useMemo(() => getReleasesForRole(role), [role]);
  const latest = releases[0];
  const storageKey = `lookmee_seen_release_${role}`;

  const [open, setOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const [liveUpdate, setLiveUpdate] = useState<{ version: string; title?: string } | null>(null);
  const [toastDismissed, setToastDismissed] = useState(false);
  const lastCheckRef = useRef(0);

  // ตรวจสอบเวอร์ชันที่เคยอ่านแล้วในเครื่อง (ทำงานฝั่ง client หลัง mount)
  useEffect(() => {
    if (!latest) return;
    try {
      const seen = window.localStorage.getItem(storageKey);
      if (seen !== latest.version) {
        setHasUnread(true);
        if (autoOpen) setOpen(true);
      } else {
        setHasUnread(false);
      }
    } catch {
      setHasUnread(true);
    }
  }, [latest, storageKey, autoOpen]);

  // ตรวจจับการอัปเดตเวอร์ชันใหม่แบบอัตโนมัติจาก /version.json
  useEffect(() => {
    let cancelled = false;
    const checkVersion = async () => {
      const now = Date.now();
      if (now - lastCheckRef.current < CHECK_THROTTLE_MS) return;
      lastCheckRef.current = now;
      try {
        const res = await fetch("/version.json", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: unknown; title?: unknown };
        if (cancelled) return;
        if (typeof data.version === "string" && data.version !== LATEST_APP_VERSION) {
          setLiveUpdate({
            version: data.version,
            title: typeof data.title === "string" ? data.title : undefined,
          });
          setToastDismissed(false);
        }
      } catch {
        /* ข้ามหากออฟไลน์ */
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkVersion();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkVersion();
      }
    }, CHECK_INTERVAL_MS);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, []);

  if (!latest) return null;

  const markAsSeenAndClose = () => {
    try {
      window.localStorage.setItem(storageKey, latest.version);
    } catch {
      /* ข้ามหาก storage เต็มหรือถูกปิด */
    }
    setHasUnread(false);
    setOpen(false);
  };

  const showUnreadDot = hasUnread || Boolean(liveUpdate);
  const olderReleases = releases.slice(1);

  return (
    <>
      {variant === "bell" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="การแจ้งเตือนอัปเดตระบบ"
          title={`อัปเดตระบบ v${latest.version}`}
          className="relative rounded-full p-1.5 text-[#5b6b82] transition-colors hover:bg-white/70 hover:text-[#16233a]"
        >
          {showUnreadDot ? (
            <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#c62828] ring-2 ring-[#eaf1f8]" />
          ) : null}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            className="h-5 w-5"
            aria-hidden="true"
          >
            <path d="M6 9.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5" />
            <path d="M10 20a2.2 2.2 0 0 0 4 0" />
          </svg>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`ดูประวัติการอัปเดตระบบ v${latest.version}`}
          title={`มีอัปเดตระบบ v${latest.version} — คลิกเพื่อดูรายละเอียด`}
          className="relative inline-flex items-center gap-1.5 rounded-full border border-[#d8e0ec] bg-[#f8fafc] px-2.5 py-1 text-[12px] font-semibold text-[#16233a] transition-colors hover:border-[#2474c6] hover:bg-[#e8f1fb] hover:text-[#1a5da3]"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            className="h-3.5 w-3.5 text-[#2474c6]"
            aria-hidden="true"
          >
            <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" />
            <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />
          </svg>
          <span className="hidden sm:inline">อัปเดต</span>
          <span className="rounded bg-[#e8f1fb] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#1a5da3]">
            v{latest.version}
          </span>
          {showUnreadDot ? (
            <span className="h-2 w-2 rounded-full bg-[#c62828]" aria-hidden="true" />
          ) : null}
        </button>
      )}

      {open ? (
        <Modal
          title={`✨ อัปเดตระบบ (v${latest.version})`}
          onClose={markAsSeenAndClose}
          maxWidth="max-w-lg"
        >
          <div className="space-y-3">
            {liveUpdate ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#bfdbfe] bg-[#eff6ff] p-3 text-[13px] text-[#1e3a8a]">
                <div>
                  <p className="font-bold">พบระบบเวอร์ชันใหม่กว่าบนเซิร์ฟเวอร์ (v{liveUpdate.version})</p>
                  {liveUpdate.title ? <p className="text-[12px] text-[#1d4ed8]">{liveUpdate.title}</p> : null}
                </div>
                <UIButton
                  variant="blue"
                  onClick={() => window.location.reload()}
                  className="h-8 px-3 text-[12.5px]"
                >
                  รีเฟรชเพื่ออัปเดต
                </UIButton>
              </div>
            ) : null}

            {/* การ์ดเวอร์ชันล่าสุด */}
            <div className="rounded-xl border border-[#bfdbfe] bg-[#f4f9ff] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2474c6] px-2.5 py-0.5 text-[11.5px] font-bold text-white">
                  เวอร์ชันล่าสุด v{latest.version}
                </span>
                <span className="text-[12px] font-medium text-[#5b6b82]">{latest.date}</span>
              </div>
              <h4 className="mt-2 text-[15px] font-bold text-[#16233a]">{latest.title}</h4>
              <ul className="mt-2.5 space-y-2">
                {latest.items.map((item, idx) => {
                  const badge = BADGE_STYLE[item.badge];
                  return (
                    <li key={idx} className="flex items-start gap-2 text-[13.5px] leading-snug text-[#16233a]">
                      <span
                        className={cn(
                          "mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold",
                          badge.cls,
                        )}
                      >
                        {badge.label}
                      </span>
                      <span>{item.text}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* ประวัติการอัปเดตก่อนหน้า */}
            {olderReleases.length > 0 ? (
              <details className="rounded-xl border border-[#e4eaf3] bg-[#f8fafc] p-3">
                <summary className="cursor-pointer text-[13px] font-bold text-[#5b6b82] hover:text-[#16233a]">
                  ประวัติการอัปเดตก่อนหน้า ({olderReleases.length} รายการ)
                </summary>
                <div className="mt-2.5 max-h-56 space-y-3 overflow-y-auto pr-1">
                  {olderReleases.map((rel) => (
                    <div key={rel.version} className="border-t border-[#e4eaf3] pt-2.5 first:border-t-0 first:pt-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-bold text-[#1a5da3]">v{rel.version}</span>
                        <span className="text-[11.5px] text-[#5b6b82]">{rel.date}</span>
                      </div>
                      <p className="mt-0.5 text-[13px] font-semibold text-[#16233a]">{rel.title}</p>
                      <ul className="mt-1.5 space-y-1.5">
                        {rel.items.map((item, idx) => {
                          const badge = BADGE_STYLE[item.badge];
                          return (
                            <li key={idx} className="flex items-start gap-2 text-[12.5px] leading-snug text-[#5b6b82]">
                              <span
                                className={cn(
                                  "mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-bold",
                                  badge.cls,
                                )}
                              >
                                {badge.label}
                              </span>
                              <span>{item.text}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </details>
            ) : null}

            <div className="flex justify-end border-t border-[#eef2f7] pt-3">
              <UIButton variant="green" onClick={markAsSeenAndClose} className="h-10 px-5 text-[14px]">
                รับทราบแล้ว
              </UIButton>
            </div>
          </div>
        </Modal>
      ) : null}

      {/* แถบแจ้งเตือนมุมล่างเมื่อเซิร์ฟเวอร์มีเวอร์ชันใหม่กว่าหน้าเว็บที่เปิดค้างไว้ */}
      {liveUpdate && !toastDismissed ? (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-[#bfdbfe] bg-[#0f2a4a] px-4 py-3 text-white shadow-2xl sm:left-auto sm:right-4 sm:translate-x-0"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-bold">
              ✨ มีการอัปเดตระบบใหม่ (v{liveUpdate.version})
            </p>
            {liveUpdate.title ? (
              <p className="truncate text-[12px] text-white/80">{liveUpdate.title}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="shrink-0 rounded-lg bg-[#1e8e3e] px-3 py-1.5 text-[12.5px] font-bold text-white transition-colors hover:brightness-110"
          >
            รีเฟรชเพื่ออัปเดต
          </button>
          <button
            type="button"
            aria-label="ปิดการแจ้งเตือนอัปเดต"
            onClick={() => setToastDismissed(true)}
            className="shrink-0 rounded-md px-1.5 py-0.5 text-[16px] leading-none text-white/70 hover:bg-white/10 hover:text-white"
          >
            ×
          </button>
        </div>
      ) : null}
    </>
  );
}
