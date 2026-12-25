"use client";

// Data ki sehat — sirf Owner ko dikhta hai.
// Kahan jaankari adhoori hai: DP bina photo, customer bina DP jude,
// line bina metre. Ek nazar mein pata chal jaye kya bharna baki hai.

import { useAuth } from "@/app/providers/AuthProvider";

interface DataSehatCardProps {
  dps: Array<{ photo_path?: string | null }>;
  customers: Array<{
    dp_id?: string | null;
    route_length_meters?: number | null;
  }>;
  cableRoutes: Array<{ length_meters?: number | null }>;
}

export function DataSehatCard({ dps, customers, cableRoutes }: DataSehatCardProps) {
  const { role } = useAuth();
  if (role !== "owner") return null;

  const dpBinaPhoto = dps.filter((dp) => !dp.photo_path).length;
  const customerBinaDp = customers.filter((c) => !c.dp_id).length;
  const customerLineBinaMetre = customers.filter(
    (c) => c.dp_id && !(Number(c.route_length_meters) > 0)
  ).length;
  const lineBinaMetre = cableRoutes.filter(
    (r) => !(Number(r.length_meters) > 0)
  ).length;

  const rows = [
    { label: "DP bina photo ke", value: dpBinaPhoto, kul: dps.length },
    { label: "Customer bina DP jude", value: customerBinaDp, kul: customers.length },
    {
      label: "Customer ki cable line bina metre ke",
      value: customerLineBinaMetre,
      kul: customers.filter((c) => c.dp_id).length,
    },
    { label: "Cable line bina metre ke", value: lineBinaMetre, kul: cableRoutes.length },
  ];
  const sabTheek = rows.every((r) => r.value === 0);

  return (
    <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20">
      <h2 className="text-xl font-semibold text-white">Data ki sehat</h2>
      <p className="mt-1 text-sm text-slate-400">
        Kahan jaankari adhoori hai, ek nazar mein.
      </p>
      {sabTheek ? (
        <p className="mt-4 text-sm text-emerald-400">
          Sab jaankari poori hai, kuch adhoora nahi.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3"
            >
              <p className="text-sm text-slate-300">{row.label}</p>
              <p
                className={`text-sm font-semibold ${
                  row.value > 0 ? "text-amber-400" : "text-emerald-400"
                }`}
              >
                {row.value} / {row.kul}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
