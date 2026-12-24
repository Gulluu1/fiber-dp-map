"use client";

// Core ka hisaab: kaun si core kis DP ko gayi, kaun si core khaali padi hai.

import { cableCoreHisaab, shortNumberList } from "@/lib/hisaab";

interface CoreHisaabCardProps {
  cables: Array<{ id: string; name: string; franchise: string; core_count: number }>;
  dps: Array<{ dp_number: string; cable_id: string; input_core_no: number }>;
}

export function CoreHisaabCard({ cables, dps }: CoreHisaabCardProps) {
  return (
    <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20">
      <h2 className="text-xl font-semibold text-white">Core ka hisaab</h2>
      <p className="mt-1 text-sm text-slate-400">
        Kaun si core kis DP ko gayi hai aur kaun si core khaali padi hai.
      </p>

      {cables.length === 0 ? (
        <p className="mt-4 text-sm text-slate-400">Abhi koi cable bani nahi hai.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {cables.map((cable) => {
            const hisaab = cableCoreHisaab(cable, dps);
            return (
              <div key={cable.id} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-semibold ${
                      cable.franchise === "GTPL"
                        ? "border border-emerald-500/30 bg-emerald-500/20 text-emerald-400"
                        : "border border-amber-500/30 bg-amber-500/20 text-amber-400"
                    }`}
                  >
                    {cable.franchise}
                  </span>
                  <p className="font-semibold text-white">{cable.name}</p>
                  <p className="text-sm text-slate-400">
                    Kul {hisaab.totalCores} core · {hisaab.istemal.length} istemal mein ·{" "}
                    {hisaab.khaaliCores.length} khaali
                  </p>
                </div>
                <div className="mt-2 space-y-1 text-sm text-slate-300">
                  {hisaab.istemal.length > 0 ? (
                    hisaab.istemal.map((item) => (
                      <p key={item.coreNo}>
                        Core {item.coreNo} → {item.dpNumber}
                      </p>
                    ))
                  ) : (
                    <p>Abhi koi core kisi DP ko nahi gayi.</p>
                  )}
                  <p className="text-slate-400">
                    Khaali core: {shortNumberList(hisaab.khaaliCores, 24)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
