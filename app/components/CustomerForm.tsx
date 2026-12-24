"use client";

import { useState, useEffect } from "react";
import { normalizeFranchise, type Customer } from "@/lib/customer";
import { dpOutputHisaab } from "@/lib/hisaab";

export interface CustomerFormData {
  name: string;
  user_id: string;
  mobile: string;
  franchise: "GTPL" | "RADINET";
  dp_id: string;
  output_no: string;
  power_dbm: string;
  plan_speed: string;
  expiry_date: string;
  note: string;
  latitude: number;
  longitude: number;
}

interface CustomerFormProps {
  latitude: number;
  longitude: number;
  dps: Array<{
    id: string;
    dp_number: string;
    franchise?: string | null;
    cable?: { franchise?: string | null } | null;
    outputs?: Array<{ output_no: number }>;
  }>;
  customers?: Array<{ id: string; dp_id: string | null; output_no: number | null }>;
  initialData?: Customer | null;
  onSubmit: (data: CustomerFormData) => void;
  onCancel: () => void;
  isLoading: boolean;
}

const inputClass =
  "w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
const labelClass = "block text-xs font-medium text-slate-400";

export function CustomerForm({ latitude, longitude, dps, customers = [], initialData, onSubmit, onCancel, isLoading }: CustomerFormProps) {
  const [name, setName] = useState("");
  const [userId, setUserId] = useState("");
  const [mobile, setMobile] = useState("");
  const [franchise, setFranchise] = useState<"GTPL" | "RADINET">("GTPL");
  const [dpId, setDpId] = useState("");
  const [outputNo, setOutputNo] = useState("");
  const [powerDbm, setPowerDbm] = useState("");
  const [planSpeed, setPlanSpeed] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (initialData) {
      setName(initialData.name);
      setUserId(initialData.user_id || "");
      setMobile(initialData.mobile || "");
      setFranchise(initialData.franchise);
      setDpId(initialData.dp_id || "");
      setOutputNo(initialData.output_no != null ? String(initialData.output_no) : "");
      setPowerDbm(initialData.power_dbm != null ? String(initialData.power_dbm) : "");
      setPlanSpeed(initialData.plan_speed || "");
      setExpiryDate(initialData.expiry_date || "");
      setNote(initialData.note || "");
    } else {
      setName("");
      setUserId("");
      setMobile("");
      setFranchise("GTPL");
      setDpId("");
      setOutputNo("");
      setPowerDbm("");
      setPlanSpeed("");
      setExpiryDate("");
      setNote("");
    }
  }, [initialData]);

  // DP ki franchise saaf karke pehchano — DP par na mile to uski cable se lo.
  // List kabhi khaali na rahe: chuni franchise ki DP pehle, baaki DP uske baad.
  // DP chunne par franchise khud us DP wali ho jati hai.
  const dpsWithFranchise = dps.map((dp) => ({
    ...dp,
    franchise: normalizeFranchise(dp.franchise) || normalizeFranchise(dp.cable?.franchise),
  }));
  const franchiseDps = dpsWithFranchise.filter((dp) => dp.franchise === franchise);
  const otherDps = dpsWithFranchise.filter((dp) => dp.franchise !== franchise);
  const sortedDps = [...franchiseDps, ...otherDps];

  // Chuni DP ke output ka hisaab: kaun se khaali hain, kaun se bhare.
  const chosenDp = dps.find((dp) => dp.id === dpId);
  const outputHisaab = chosenDp
    ? dpOutputHisaab(chosenDp, customers, initialData?.id || null)
    : null;
  const chosenOutputNo = outputNo.trim() ? Number(outputNo) : null;
  const outputBharaHai =
    !!outputHisaab && chosenOutputNo != null && outputHisaab.bhareNumbers.includes(chosenOutputNo);

  const handleDpChange = (nextDpId: string) => {
    setDpId(nextDpId);
    const chosen = dpsWithFranchise.find((dp) => dp.id === nextDpId);
    if (chosen?.franchise) setFranchise(chosen.franchise);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      user_id: userId.trim(),
      mobile: mobile.trim(),
      franchise,
      dp_id: dpId,
      output_no: outputNo.trim(),
      power_dbm: powerDbm.trim(),
      plan_speed: planSpeed.trim(),
      expiry_date: expiryDate,
      note: note.trim(),
      latitude: initialData ? initialData.latitude : latitude,
      longitude: initialData ? initialData.longitude : longitude,
    });
  };

  return (
    <div className="flex-1 flex flex-col animate-slide-in-right">
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <h3 className="text-lg font-semibold text-white">
          {initialData ? "Edit Customer" : "Add Customer"}
        </h3>
        <button onClick={onCancel} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors" aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="space-y-2">
          <label className={labelClass}>Customer ka naam *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Om Lanjewar"
            className={inputClass}
            required
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className={labelClass}>User ID</label>
            <input
              type="text"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="e.g., bt_om"
              className={inputClass}
            />
          </div>
          <div className="space-y-2">
            <label className={labelClass}>Mobile</label>
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="Mobile number"
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className={labelClass}>Franchise *</label>
          <div className="flex gap-3">
            <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 cursor-pointer transition-all ${franchise === "GTPL" ? "border-emerald-500 bg-emerald-500/10" : "border-slate-700 hover:border-slate-600"}`}>
              <input type="radio" name="customer-franchise" value="GTPL" checked={franchise === "GTPL"} onChange={() => setFranchise("GTPL")} className="sr-only" />
              <span className="w-3 h-3 rounded-full bg-emerald-500" />
              <span className="font-medium text-emerald-400">GTPL</span>
            </label>
            <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 cursor-pointer transition-all ${franchise === "RADINET" ? "border-amber-500 bg-amber-500/10" : "border-slate-700 hover:border-slate-600"}`}>
              <input type="radio" name="customer-franchise" value="RADINET" checked={franchise === "RADINET"} onChange={() => setFranchise("RADINET")} className="sr-only" />
              <span className="w-3 h-3 rounded-full bg-amber-500" />
              <span className="font-medium text-amber-400">RADINET</span>
            </label>
          </div>
        </div>

        <div className="space-y-2">
          <label className={labelClass}>Kaun si DP se connection gaya</label>
          <select value={dpId} onChange={(e) => handleDpChange(e.target.value)} className={inputClass}>
            <option value="">DP nahi chuni (baad mein jod sakte ho)</option>
            {sortedDps.map((dp) => (
              <option key={dp.id} value={dp.id}>
                {dp.dp_number}{dp.franchise ? ` (${dp.franchise})` : ""}
              </option>
            ))}
          </select>
          {dps.length === 0 && (
            <p className="text-xs text-slate-500">Map par abhi koi DP nahi hai. Pehle DP banao, phir customer usse judega.</p>
          )}
          {dps.length > 0 && franchiseDps.length === 0 && (
            <p className="text-xs text-slate-500">
              {franchise} ki DP map par nahi hai — neeche dusri franchise ki DP dikh rahi hain, chunne par franchise khud badal jayegi.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className={labelClass}>DP Output number</label>
            <input
              type="number"
              min="1"
              step="1"
              value={outputNo}
              onChange={(e) => setOutputNo(e.target.value)}
              placeholder="e.g., 3"
              className={inputClass}
            />
            {outputHisaab && outputHisaab.total > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-400">
                  Output: {outputHisaab.bhare} bhare, {outputHisaab.khaali} khaali
                </p>
                {outputHisaab.khaaliNumbers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {outputHisaab.khaaliNumbers.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setOutputNo(String(n))}
                        className={`min-h-9 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                          chosenOutputNo === n
                            ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                            : "border-slate-700 bg-slate-800 text-slate-300 hover:border-emerald-500 hover:text-emerald-300"
                        }`}
                        aria-label={`Khaali output ${n} chuno`}
                      >
                        {n} khaali
                      </button>
                    ))}
                  </div>
                )}
                {outputBharaHai && (
                  <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs font-semibold text-amber-300" role="alert">
                    Chetaavni: Output {chosenOutputNo} par pehle se koi customer juda hai. Khaali output chuno, warna do customer ek hi output par ho jayenge.
                  </p>
                )}
              </div>
            )}
            {chosenDp && outputHisaab && outputHisaab.total === 0 && (
              <p className="text-xs text-slate-500">Is DP par abhi output bane nahi hain. DP panel mein splitter/output jodo to khaali output yahan dikhenge.</p>
            )}
          </div>
          <div className="space-y-2">
            <label className={labelClass}>Power (dBm)</label>
            <input
              type="number"
              step="0.01"
              value={powerDbm}
              onChange={(e) => setPowerDbm(e.target.value)}
              placeholder="e.g., -18.5"
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className={labelClass}>Plan speed</label>
            <input
              type="text"
              value={planSpeed}
              onChange={(e) => setPlanSpeed(e.target.value)}
              placeholder="e.g., 100 Mbps"
              className={inputClass}
            />
          </div>
          <div className="space-y-2">
            <label className={labelClass}>Expiry date</label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className={labelClass}>Note</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Kuch khaas baat ho to likho"
            rows={2}
            className={`${inputClass} resize-none`}
          />
        </div>

        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-500">
            Jagah: {(initialData ? initialData.latitude : latitude).toFixed(6)}, {(initialData ? initialData.longitude : longitude).toFixed(6)}
          </p>
        </div>

        <div className="flex gap-3 pb-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-12 flex-1 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading || !name.trim()}
            className="min-h-12 flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
          >
            {isLoading ? "Save ho raha hai..." : initialData ? "Save karo" : "Customer jodo"}
          </button>
        </div>
      </form>
    </div>
  );
}
