"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/providers/AuthProvider";
import Link from "next/link";
import { dpOutputHisaab } from "@/lib/hisaab";

interface DP {
  id: string;
  dp_number: string;
  franchise: "GTPL" | "RADINET";
  cable_id: string;
  input_core_no: number;
  power_dbm: number;
  latitude: number;
  longitude: number;
  created_at: string;
  cable: {
    id: string;
    franchise: "GTPL" | "RADINET";
    name: string;
    core_count: number;
  } | null;
  outputs: Array<{
    id: string;
    output_no: number;
    colour: string;
    power_dbm: number;
  }>;
}

export default function DPsPage() {
  const { role, isLoading: authLoading } = useAuth();
  const router = useRouter();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !role) {
      router.push("/login");
    }
  }, [authLoading, role, router]);

  const isOwner = role === "owner";

  const [dps, setDps] = useState<DP[]>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; dp_id: string | null; output_no: number | null }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [franchiseFilter, setFranchiseFilter] = useState<"ALL" | "GTPL" | "RADINET">("ALL");
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [cableRoutes, setCableRoutes] = useState<Array<{
    source_type: string;
    source_id: string;
    target_type: string;
    target_id: string;
  }>>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    id: string;
    details: string[];
    warning: string;
  } | null>(null);

  const fetchDps = async () => {
    try {
      const [res, routesRes, customersRes] = await Promise.all([
        fetch("/api/dps", { headers: { "x-user-role": role || "" } }),
        fetch("/api/cable-routes", { headers: { "x-user-role": role || "" } }),
        fetch("/api/customers", { headers: { "x-user-role": role || "" } }),
      ]);
      const data = await res.json();
      const routesData = await routesRes.json().catch(() => ({}));
      const customersData = await customersRes.json().catch(() => ({}));
      if (customersData.customers) setCustomers(customersData.customers);
      if (data.dps) {
        setDps(data.dps);
      }
      if (routesData.routes) {
        setCableRoutes(routesData.routes);
      }
    } catch (err) {
      setError("Failed to load DPs");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      fetchDps();
    }
  }, [authLoading]);

  const filteredDps = useMemo(() => {
    return dps.filter((dp) => {
      const matchesSearch = dp.dp_number.toLowerCase().includes(search.toLowerCase());
      const matchesFranchise = franchiseFilter === "ALL" || dp.franchise === franchiseFilter;
      return matchesSearch && matchesFranchise;
    });
  }, [dps, search, franchiseFilter]);

  const requestDelete = (id: string) => {
    if (!isOwner) return;
    const dp = dps.find((item) => item.id === id);
    const connectedRoutes = cableRoutes.filter(
      (route) =>
        (route.source_type === "dp" && route.source_id === id) ||
        (route.target_type === "dp" && route.target_id === id)
    );
    setError("");
    setSuccessMessage("");
    setDeleteConfirm({
      id,
      details: [
        dp?.dp_number || "Ye DP",
        ...(dp ? [`Franchise: ${dp.franchise}`] : []),
        `Judi cable lines: ${connectedRoutes.length}`,
      ],
      warning: connectedRoutes.length
        ? `Is DP ke saath judi ${connectedRoutes.length} cable line aur saare outputs bhi delete ho jayenge.`
        : "Delete ke baad ye DP aur uske saare outputs hat jayenge.",
    });
  };

  const handleDelete = async (id: string) => {
    if (!isOwner) return;
    const connectedRoutes = cableRoutes.filter(
      (route) =>
        (route.source_type === "dp" && route.source_id === id) ||
        (route.target_type === "dp" && route.target_id === id)
    );
    setIsDeleting(id);
    setError("");
    setSuccessMessage("");

    try {
      const res = await fetch(`/api/dps/${id}`, {
        method: "DELETE",
        headers: { "x-user-role": role || "" },
      });

      if (!res.ok) {
        const result = await res.json().catch(() => ({}));
        setError(result.error || "DP delete nahi hua. Dobara try karo.");
        return;
      }

      setDps((prev) => prev.filter((dp) => dp.id !== id));
      setCableRoutes((prev) =>
        prev.filter(
          (route) =>
            !(
              (route.source_type === "dp" && route.source_id === id) ||
              (route.target_type === "dp" && route.target_id === id)
            )
        )
      );
      setSuccessMessage(
        connectedRoutes.length
          ? `DP aur uski ${connectedRoutes.length} cable line delete ho gayi.`
          : "DP delete ho gaya."
      );
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch {
      setError("Network error: DP delete nahi hua. Internet check karke dobara try karo.");
    } finally {
      setIsDeleting(null);
    }
  };

  const confirmDelete = () => {
    if (!deleteConfirm || isDeleting) return;
    const { id } = deleteConfirm;
    setDeleteConfirm(null);
    void handleDelete(id);
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Distribution Points</h1>
          <p className="mt-1 text-slate-400">Manage all DPs in the network</p>
        </div>
        {isOwner && (
          <Link
            href="/map"
            className="rounded-lg bg-blue-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-blue-500 flex items-center gap-2"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="16" />
              <line x1="8" y1="12" x2="16" y2="12" />
            </svg>
            Add DP on Map
          </Link>
        )}
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400" role="alert">
          {error}
        </div>
      )}
      {successMessage && (
        <div className="mb-6 p-4 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300" role="status">
          {successMessage}
        </div>
      )}

      {/* Search & Filter */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 mb-6 shadow-lg shadow-black/20">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1 relative">
            <svg
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              placeholder="Search by DP number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-12 pr-4 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div className="flex gap-2">
            {["ALL", "GTPL", "RADINET"].map((f) => (
              <button
                key={f}
                onClick={() => setFranchiseFilter(f as "ALL" | "GTPL" | "RADINET")}
                className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  franchiseFilter === f
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {f === "ALL" ? "All" : f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* DP Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 overflow-hidden shadow-lg shadow-black/20">
        {isLoading ? (
          <div className="p-12 text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          </div>
        ) : filteredDps.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-6xl mb-4">📍</div>
            <h3 className="text-xl font-semibold text-white mb-2">No DPs found</h3>
            <p className="text-slate-400">Try adjusting your search or filter</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/50">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">DP Number</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Franchise</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Cable</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Input Core</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Power (dBm)</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Outputs</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Coordinates</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredDps.map((dp) => (
                  <tr key={dp.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="px-4 py-3 font-mono text-white">{dp.dp_number}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        dp.franchise === "GTPL"
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                      }`}>
                        {dp.franchise}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{dp.cable?.name || "Unknown"}</td>
                    <td className="px-4 py-3 font-mono text-slate-300">{dp.input_core_no}</td>
                    <td className="px-4 py-3 font-mono text-slate-300">{dp.power_dbm}</td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-slate-400">{dpOutputHisaab(dp, customers).bhare} bhare, {dpOutputHisaab(dp, customers).khaali} khaali</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400 font-mono">
                      {dp.latitude.toFixed(6)}, {dp.longitude.toFixed(6)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/map`}
                          className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 transition-colors"
                          onClick={(e) => {
                            e.preventDefault();
                            window.location.href = `/map?dp=${dp.id}`;
                          }}
                        >
                          View on Map
                        </Link>
                        {isOwner && (
                          <button
                            onClick={() => requestDelete(dp.id)}
                            disabled={isDeleting === dp.id}
                            className="px-3 py-1.5 rounded bg-red-600 text-white text-xs font-medium hover:bg-red-500 transition-colors disabled:opacity-50"
                          >
                            {isDeleting === dp.id ? "Deleting..." : "Delete"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-4 text-sm text-slate-500 text-center">
        Showing {filteredDps.length} of {dps.length} DPs
      </div>

      {deleteConfirm && isOwner && (
        <div
          className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-950/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dp-delete-confirm-title"
          onClick={() => {
            if (!isDeleting) setDeleteConfirm(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-red-500/40 bg-slate-900 p-5 shadow-2xl shadow-black/60"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="dp-delete-confirm-title" className="text-xl font-bold text-white">
              DP delete karein?
            </h3>
            <div className="mt-4 space-y-2 rounded-xl border border-slate-700 bg-slate-800/70 p-4">
              {deleteConfirm.details.map((detail) => (
                <p key={detail} className="text-base font-semibold leading-snug text-white">
                  {detail}
                </p>
              ))}
            </div>
            <p className="mt-4 text-sm leading-relaxed text-red-200">{deleteConfirm.warning}</p>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                disabled={!!isDeleting}
                className="min-h-12 rounded-xl bg-slate-800 px-4 py-3 text-base font-bold text-white ring-1 ring-slate-600 transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={!!isDeleting}
                className="min-h-12 rounded-xl bg-red-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeleting ? "Delete ho raha hai..." : "Delete karo"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}