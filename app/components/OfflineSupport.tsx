"use client";

// Offline sahayata: service worker chalana aur offline hone par saaf sandesh.
// Net wapas aate hi "balaji-online" sanket jata hai, page taaza data le aata hai.

import { useEffect, useState } from "react";

export function OfflineSupport() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    setIsOffline(!navigator.onLine);

    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
      window.dispatchEvent(new Event("balaji-online"));
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Offline sahayata na chale to app waise hi chalegi.
      });
    }

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="alert"
      className="fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[1200] rounded-2xl border border-amber-400/60 bg-amber-500 px-4 py-3 text-center text-sm font-bold text-slate-950 shadow-2xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:max-w-sm"
    >
      Offline hai, aakhri jaankari dikh rahi hai. Net aate hi taaza data aa jayega.
    </div>
  );
}
