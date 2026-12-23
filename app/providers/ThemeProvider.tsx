"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

type ThemeMode = "auto" | "light" | "dark";

const ThemeContext = createContext<{
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
}>({ mode: "auto", setMode: () => {} });

export function useTheme() {
  return useContext(ThemeContext);
}

function isDarkByTime() {
  const hour = new Date().getHours();
  return hour < 6 || hour >= 18;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("auto");

  const apply = useCallback((m: ThemeMode) => {
    const dark = m === "dark" || (m === "auto" && isDarkByTime());
    document.documentElement.classList.toggle("dark", dark);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("balaji-theme") as ThemeMode | null;
    const initial: ThemeMode =
      saved === "light" || saved === "dark" || saved === "auto"
        ? saved
        : "auto";
    setModeState(initial);
    apply(initial);
    const timer = setInterval(() => apply(initial), 60000);
    return () => clearInterval(timer);
  }, [apply]);

  const setMode = useCallback(
    (m: ThemeMode) => {
      setModeState(m);
      localStorage.setItem("balaji-theme", m);
      apply(m);
    },
    [apply]
  );

  useEffect(() => {
    const timer = setInterval(() => apply(mode), 60000);
    return () => clearInterval(timer);
  }, [mode, apply]);

  return (
    <ThemeContext.Provider value={{ mode, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function ThemeSwitch() {
  const { mode, setMode } = useTheme();
  const options: { value: ThemeMode; label: string }[] = [
    { value: "auto", label: "Auto" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
  ];
  return (
    <div className="flex items-center rounded-full border border-emerald-900/25 bg-white p-0.5 sm:p-1 dark:border-white/25 dark:bg-[#14261a]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => setMode(o.value)}
          className={
            mode === o.value
              ? "min-h-9 rounded-full bg-emerald-800 px-2 py-1 text-[11px] font-bold text-white shadow-none sm:min-h-0 sm:px-3 sm:text-xs"
              : "min-h-9 rounded-full px-2 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-[#dcebd6] dark:text-emerald-100 dark:hover:bg-[#1d3325] sm:min-h-0 sm:px-3 sm:text-xs"
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}