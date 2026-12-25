import { authFetch } from "@/lib/auth-fetch";

// Dashboard ka data login ke samay peeche se mangana, taaki code verify
// hote hi dashboard khule to jaankari taiyaar mile — khaali page par
// intezaar na karna pade.
//
// Ye login poora hone ke BAAD shuru hota hai (session token milne par).
// Bina login data nahi mangaya jata.

export interface DashboardData {
  cablesData: { cables?: unknown[] };
  dpsData: { dps?: unknown[] };
  customersData: { customers?: unknown[] };
}

const FRESH_MS = 60 * 1000;
let pending: { at: number; promise: Promise<DashboardData> } | null = null;

export function startDashboardPrefetch(): void {
  if (typeof window === "undefined") return;
  if (pending && Date.now() - pending.at < FRESH_MS) return;
  const promise = (async (): Promise<DashboardData> => {
    const [cablesRes, dpsRes, customersRes] = await Promise.all([
      authFetch("/api/cables"),
      authFetch("/api/dps"),
      authFetch("/api/customers"),
    ]);
    const [cablesData, dpsData, customersData] = await Promise.all([
      cablesRes.json(),
      dpsRes.json(),
      customersRes.json().catch(() => ({})),
    ]);
    return { cablesData, dpsData, customersData };
  })();
  // Galti ho to dashboard apne aap dobara mangayega; yahan chup raho.
  promise.catch(() => {
    if (pending?.promise === promise) pending = null;
  });
  pending = { at: Date.now(), promise };
}

// Dashboard khulte samay taiyaar data le lo (ek baar use hota hai).
export function takeDashboardPrefetch(): Promise<DashboardData> | null {
  if (!pending) return null;
  const { at, promise } = pending;
  pending = null;
  if (Date.now() - at >= FRESH_MS) return null;
  return promise;
}

export function clearDashboardPrefetch(): void {
  pending = null;
}
