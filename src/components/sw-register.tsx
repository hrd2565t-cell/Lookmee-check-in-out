"use client";

import { useEffect } from "react";
import { initPwaInstallListener } from "@/components/pwa-install";

/** ลงทะเบียน service worker (แคชไฟล์คงที่ให้โหลดซ้ำไว) และตัวดักจับปุ่มติดตั้งแอป PWA */
export function SwRegister() {
  useEffect(() => {
    initPwaInstallListener();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
