// Dashboard ka data login ke samay peeche se mangana, taaki code verify
// hote hi dashboard khule to jaankari taiyaar mile — khaali page par
// intezaar na karna pade.
//
// Ye sirf password sahi hone ke BAAD shuru hota hai (code/captcha screen
// par, jab user code likh raha hota hai). Data sirf memory mein rehta hai,
// dikhta login poora hone ke baad hi hai. Login fail ho to hata diya jata hai.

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
      fetch("/api/cables"),
      fetch("/api/dps"),
      fetch("/api/customers"),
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
