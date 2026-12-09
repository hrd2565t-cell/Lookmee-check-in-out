"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Modal, UIButton } from "@/components/ui";
import { detectInAppBrowser, openInExternalBrowser } from "@/lib/in-app-browser";
import { cn } from "@/lib/cn";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let listenerBound = false;
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((fn) => fn());
}

/** ลงทะเบียนตัวดักจับ event ติดตั้งแอป (PWA) ระดับ global ตั้งแต่เปิดเว็บ */
export function initPwaInstallListener(): void {
  if (typeof window === "undefined" || listenerBound) return;
  listenerBound = true;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emitChange();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    emitChange();
  });
}

function subscribePwaState(cb: () => void) {
  initPwaInstallListener();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getPwaSnapshot(): "installed" | "prompt" | "manual" {
  if (installed) return "installed";
  return deferredPrompt ? "prompt" : "manual";
}

function getPwaServerSnapshot(): "installed" | "prompt" | "manual" {
  return "manual";
}

const emptySubscribe = () => () => {};

/** ปุ่มติดตั้งแอปลงมือถือ (PWA) — รองรับทั้ง Android (กดติดตั้งทันที) และ iOS Safari */
export function PwaInstallButton({
  variant = "pill",
  className,
}: {
  variant?: "card" | "pill";
  className?: string;
}) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const pwaState = useSyncExternalStore(
    subscribePwaState,
    getPwaSnapshot,
    getPwaServerSnapshot,
  );

  const [guideOpen, setGuideOpen] = useState(false);
  const [inAppOpen, setInAppOpen] = useState(false);

  useEffect(() => {
    initPwaInstallListener();
  }, []);

  if (!isClient) return null;

  const isStandalone =
    Boolean(window.matchMedia?.("(display-mode: standalone)").matches) ||
    Boolean((window.navigator as { standalone?: boolean }).standalone);

  // ซ่อนปุ่มถ้าเปิดใช้งานในโหมดแอปแล้ว หรือติดตั้งสำเร็จแล้ว
  if (isStandalone || pwaState === "installed") return null;

  const uaInfo = detectInAppBrowser();

  const handleInstallClick = async () => {
    if (uaInfo.isInApp) {
      setInAppOpen(true);
      return;
    }

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          deferredPrompt = null;
          installed = true;
          emitChange();
        }
        return;
      } catch {
        // หากเบราว์เซอร์ปฏิเสธ ให้เปิดคำแนะนำแทน
      }
    }

    setGuideOpen(true);
  };

  return (
    <>
      {variant === "card" ? (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className={cn(
            "flex w-full items-center gap-3 rounded-xl border border-[#bfdbfe] bg-[#eff6ff] p-3 text-left transition-colors hover:border-[#2474c6] hover:bg-[#e3effd]",
            className,
          )}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#2474c6] text-[18px] text-white shadow-xs">
            📲
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-[13.5px] font-bold text-[#16233a]">
              ติดตั้งเป็นแอปบนมือถือ (PWA)
            </span>
            <span className="mt-0.5 block text-[11.5px] text-[#5b6b82]">
              เปิดเต็มจอ เข้าใช้งานไว ไม่ต้องเข้าผ่านลิงก์ซ้ำ
            </span>
          </span>
          <span className="shrink-0 rounded-md bg-[#2474c6] px-2.5 py-1 text-[12px] font-bold text-white">
            ติดตั้ง
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          aria-label="ติดตั้งเป็นแอปบนมือถือ"
          title="ติดตั้งแอป LOOKMEE ลงหน้าจอมือถือ (PWA)"
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-[#bfe3c8] bg-[#eefaf1] px-2.5 py-1 text-[12px] font-semibold text-[#166c2e] transition-colors hover:border-[#1e8e3e] hover:bg-[#e1f5e6]",
            className,
          )}
        >
          <span aria-hidden="true" className="text-[13px] leading-none">
            📲
          </span>
          <span>ติดตั้งแอป</span>
        </button>
      )}

      {/* Modal แนะนำให้ออกจาก LINE / Facebook ก่อนติดตั้ง */}
      {inAppOpen ? (
        <Modal title="เปิดในเบราว์เซอร์จริงก่อนติดตั้งแอป" onClose={() => setInAppOpen(false)}>
          <div className="space-y-3 text-[13.5px] text-[#16233a]">
            <p className="rounded-lg border border-[#fed7aa] bg-[#fff7ed] p-3 text-[#9a3412]">
              ขณะนี้เปิดผ่านแอปแชท ({uaInfo.isLine ? "LINE" : "เบราว์เซอร์ในแอป"}) ซึ่งยังไม่รองรับการติดตั้งแอปลงหน้าจอหลักโดยตรง
            </p>
            <p className="text-[#5b6b82]">
              กรุณากดปุ่มด้านล่างเพื่อย้ายไปเปิดใน <b>{uaInfo.isIOS ? "Safari" : "Google Chrome"}</b> แล้วกดปุ่ม <b>“📲 ติดตั้งแอป”</b> อีกครั้งครับ
            </p>
            <div className="flex justify-end gap-2 border-t border-[#eef2f7] pt-3">
              <UIButton
                variant="blue"
                onClick={() => setInAppOpen(false)}
                className="h-10 bg-[#5b6b82] hover:bg-[#465364]"
              >
                ปิด
              </UIButton>
              <UIButton
                variant="green"
                onClick={() => {
                  setInAppOpen(false);
                  openInExternalBrowser();
                }}
                className="h-10"
              >
                เปิดใน {uaInfo.isIOS ? "Safari" : "Chrome"}
              </UIButton>
            </div>
          </div>
        </Modal>
      ) : null}

      {/* Modal วิธีติดตั้งแอปลงมือถือ */}
      {guideOpen ? (
        <Modal title="📲 วิธีติดตั้งแอป LOOKMEE ลงมือถือ" onClose={() => setGuideOpen(false)}>
          <div className="space-y-3 text-[13.5px] text-[#16233a]">
            {uaInfo.isIOS ? (
              <div className="rounded-xl border border-[#bfdbfe] bg-[#f4f9ff] p-3.5">
                <p className="font-bold text-[#1a5da3]">สำหรับ iPhone / iPad (ใช้เบราว์เซอร์ Safari)</p>
                <ol className="mt-2.5 space-y-2.5">
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2474c6] text-[12px] font-bold text-white">
                      1
                    </span>
                    <span>
                      เปิดหน้าเว็บนี้ใน <b>Safari</b> แล้วแตะปุ่ม <b>แชร์ (รูปสี่เหลี่ยมมีลูกศรชี้ขึ้น ↑)</b> ที่แถบด้านล่างหน้าจอ
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2474c6] text-[12px] font-bold text-white">
                      2
                    </span>
                    <span>
                      เลื่อนเมนูลงแล้วแตะ <b>“เพิ่มไปยังหน้าจอโฮม” (Add to Home Screen)</b>
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2474c6] text-[12px] font-bold text-white">
                      3
                    </span>
                    <span>
                      แตะ <b>“เพิ่ม” (Add)</b> มุมขวาบน จากนั้นเข้าแอปจากไอคอน <b>LOOKMEE</b> บนหน้าจอหลักได้เลย
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="rounded-xl border border-[#bfe3c8] bg-[#f4fbf6] p-3.5">
                <p className="font-bold text-[#166c2e]">สำหรับ Android / คอมพิวเตอร์ (ใช้ Google Chrome)</p>
                <ol className="mt-2.5 space-y-2.5">
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1e8e3e] text-[12px] font-bold text-white">
                      1
                    </span>
                    <span>
                      แตะปุ่มเมนู <b>⋮</b> มุมขวาบนของเบราว์เซอร์ <b>Chrome</b> (หรือไอคอนติดตั้งที่ช่อง URL บนคอมพิวเตอร์)
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1e8e3e] text-[12px] font-bold text-white">
                      2
                    </span>
                    <span>
                      แตะ <b>“เพิ่มลงในหน้าจอหลัก”</b> หรือ <b>“ติดตั้งแอป” (Install app)</b> แล้วกดยืนยัน
                    </span>
                  </li>
                </ol>
              </div>
            )}

            <p className="text-[12px] text-[#5b6b82]">
              * หลังติดตั้งเสร็จ แอปจะเปิดเต็มจอเหมือนแอปทั่วไป และอัปเดตเวอร์ชันใหม่ให้อัตโนมัติเมื่อมีประกาศอัปเดต
            </p>

            <div className="flex justify-end border-t border-[#eef2f7] pt-3">
              <UIButton variant="green" onClick={() => setGuideOpen(false)} className="h-10 px-5">
                เข้าใจแล้ว
              </UIButton>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
