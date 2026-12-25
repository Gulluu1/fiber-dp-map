"use client";

import { useState, useEffect } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/providers/AuthProvider";
import { OwnerSettings } from "@/app/components/OwnerSettings";
import { BackupExportCard } from "@/app/components/BackupExportCard";
import { CoreHisaabCard } from "@/app/components/CoreHisaabCard";
import { BadlavRecordCard } from "@/app/components/BadlavRecordCard";
import { DataSehatCard } from "@/app/components/DataSehatCard";
import { takeDashboardPrefetch } from "@/lib/dashboard-prefetch";
import Link from "next/link";

interface Stats {
  totalCables: number;
  totalDps: number;
  gtplDps: number;
  radinetDps: number;
  totalOutputs: number;
  totalCustomers: number;
}

export default function DashboardPage() {
  const { role, isLoading: authLoading } = useAuth();
  const router = useRouter();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !role) {
      router.push("/login");
    }
  }, [authLoading, role, router]);

  const [stats, setStats] = useState<Stats>({
    totalCables: 0,
    totalDps: 0,
    gtplDps: 0,
    radinetDps: 0,
    totalOutputs: 0,
    totalCustomers: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [cables, setCables] = useState<Array<{ id: string; name: string; franchise: string; core_count: number }>>([]);
  const [dps, setDps] = useState<Array<{ dp_number: string; cable_id: string; input_core_no: number; photo_path?: string | null }>>([]);
  const [customers, setCustomers] = useState<Array<{ dp_id?: string | null; route_length_meters?: number | null }>>([]);
  const [cableRoutes, setCableRoutes] = useState<Array<{ length_meters?: number | null }>>([]);
  const [error, setError] = useState("");

  const fetchStats = async () => {
    try {
      // Login ke samay peeche se mangaya hua data taiyaar ho to wahi lo,
      // dobara intezaar nahi. Na ho to saath-saath mangao.
      const prefetched = takeDashboardPrefetch();
      let cablesData: any;
      let dpsData: any;
      let customersData: any;
      if (prefetched) {
        ({ cablesData, dpsData, customersData } = await prefetched);
      } else {
        const [cablesRes, dpsRes, customersRes] = await Promise.all([
          authFetch("/api/cables"),
          authFetch("/api/dps"),
          authFetch("/api/customers"),
        ]);
        cablesData = await cablesRes.json();
        dpsData = await dpsRes.json();
        customersData = await customersRes.json().catch(() => ({}));
      }

      const cables = cablesData.cables || [];
      const dps = dpsData.dps || [];
      setCables(cables);
      setDps(dps);
      setCustomers(customersData.customers || []);
      // Data-sehat card ke liye cable lines (sirf Owner ko dikhta hai).
      if (role === "owner") {
        authFetch("/api/cable-routes")
          .then((r) => r.json())
          .then((d) => setCableRoutes(d.routes || d.cableRoutes || []))
          .catch(() => {});
      }

      let totalOutputs = 0;
      let gtplDps = 0;
      let radinetDps = 0;

      dps.forEach((dp: any) => {
        totalOutputs += dp.outputs?.length || 0;
        if (dp.franchise === "GTPL") gtplDps++;
        if (dp.franchise === "RADINET") radinetDps++;
      });

      setStats({
        totalCables: cables.length,
        totalDps: dps.length,
        gtplDps,
        radinetDps,
        totalOutputs,
        totalCustomers: customersData.customers?.length || 0,
      });
    } catch (err) {
      setError("Failed to load dashboard stats");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      fetchStats();
      // Map page peeche se taiyaar rakho, kholne par turant khule.
      router.prefetch("/map");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading]);

  // Net wapas aate hi taaza data le aao.
  useEffect(() => {
    const handleOnline = () => {
      void fetchStats();
    };
    window.addEventListener("balaji-online", handleOnline);
    return () => window.removeEventListener("balaji-online", handleOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-16">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </main>
    );
  }

  const statCards = [
    { label: "Total Cables", value: stats.totalCables, icon: "🔗", color: "blue" },
    { label: "Total DPs", value: stats.totalDps, icon: "📍", color: "purple" },
    { label: "GTPL DPs", value: stats.gtplDps, icon: "🟢", color: "emerald" },
    { label: "RADINET DPs", value: stats.radinetDps, icon: "🟡", color: "amber" },
    { label: "Total Outputs", value: stats.totalOutputs, icon: "🔌", color: "cyan" },
    { label: "Total Customers", value: stats.totalCustomers, icon: "🏠", color: "sky" },
  ];

  const colorClasses = {
    blue: "bg-blue-500/20 border-blue-500/30 text-blue-400",
    purple: "bg-purple-500/20 border-purple-500/30 text-purple-400",
    emerald: "bg-emerald-500/20 border-emerald-500/30 text-emerald-400",
    amber: "bg-amber-500/20 border-amber-500/30 text-amber-400",
    cyan: "bg-cyan-500/20 border-cyan-500/30 text-cyan-400",
    sky: "bg-sky-500/20 border-sky-500/30 text-sky-400",
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard</h1>
        <p className="mt-1 text-slate-400">Balaji Telecom — Fiber Network Overview</p>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400" role="alert">
          {error}
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 mb-12">
        {statCards.map((stat) => (
          <Link
            key={stat.label}
            href={stat.label === "Total Cables" ? "/cables" : stat.label === "Total Customers" ? "/map" : "/dps"}
            className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20 transition-all hover:border-slate-700 hover:bg-slate-900 hover:shadow-xl"
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-4xl">{stat.icon}</span>
              <span className={`px-2 py-1 rounded text-xs font-semibold ${colorClasses[stat.color as keyof typeof colorClasses]}`}>
                {stat.label}
              </span>
            </div>
            <p className="text-3xl font-bold text-white">
              {isLoading ? "…" : stat.value}
            </p>
          </Link>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20">
        <h2 className="text-xl font-semibold text-white mb-6">Quick Actions</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/cables"
            className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 transition-all hover:border-slate-700 hover:bg-slate-900"
          >
            <div className="text-3xl mb-2">🔗</div>
            <h3 className="font-semibold text-white mb-1">Manage Cables</h3>
            <p className="text-sm text-slate-400">Add, edit, delete cables</p>
          </Link>
          <Link
            href="/dps"
            className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 transition-all hover:border-slate-700 hover:bg-slate-900"
          >
            <div className="text-3xl mb-2">📍</div>
            <h3 className="font-semibold text-white mb-1">Manage DPs</h3>
            <p className="text-sm text-slate-400">List, search, filter DPs</p>
          </Link>
          <Link
            href="/map"
            className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 transition-all hover:border-slate-700 hover:bg-slate-900"
          >
            <div className="text-3xl mb-2">🗺️</div>
            <h3 className="font-semibold text-white mb-1">Map View</h3>
            <p className="text-sm text-slate-400">Visualize DPs on map</p>
          </Link>
          <Link
            href="/cables"
            className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 transition-all hover:border-slate-700 hover:bg-slate-900"
          >
            <div className="text-3xl mb-2">🎨</div>
            <h3 className="font-semibold text-white mb-1">Core Colours</h3>
            <p className="text-sm text-slate-400">View TIA-598 assignments</p>
          </Link>
        </div>
      </div>

      {/* Core ka hisaab: kaun si core kis DP ko, kaun si khaali */}
      <CoreHisaabCard cables={cables} dps={dps} />

      {/* Owner-only: Data ki sehat */}
      <DataSehatCard dps={dps} customers={customers} cableRoutes={cableRoutes} />

      {/* Owner-only: Badlav record (Engineer ko nahi dikhta) */}
      <BadlavRecordCard />

      {/* Owner-only: Backup/Export (Engineer ko nahi dikhta) */}
      <BackupExportCard />

      {/* Owner-only: Change Password + mobile number (Engineer ko nahi dikhta) */}
      <OwnerSettings />
    </div>
  );
}