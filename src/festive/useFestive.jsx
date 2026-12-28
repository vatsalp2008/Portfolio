import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

// Festive mode runs until local midnight at the start of Jan 7, 2027, then the
// regular site comes back on its own, with no redeploy.
export const FESTIVE_UNTIL = new Date(2027, 0, 7);
export const NEW_YEAR = new Date(2027, 0, 1);

const OFF_KEY = "festive-off";

export function queryParam(name) {
  try {
    return new URLSearchParams(window.location.search).get(name);
  } catch {
    return null;
  }
}

function readOff() {
  try {
    return localStorage.getItem(OFF_KEY) === "1";
  } catch {
    return false;
  }
}

function writeOff(off) {
  try {
    if (off) localStorage.setItem(OFF_KEY, "1");
    else localStorage.removeItem(OFF_KEY);
  } catch {
    // Storage blocked (private mode etc.): the choice just won't persist.
  }
}

function usePrefersReducedMotion() {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mql = window.matchMedia?.(query);
    if (!mql) return;
    const onChange = () => setReduced(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

const FestiveContext = createContext({
  enabled: false,
  available: false,
  reducedMotion: false,
  setEnabled: () => {},
});

export function FestiveProvider({ children }) {
  const override = queryParam("festive"); // "on" | "off" | null
  const inSeason = Date.now() < FESTIVE_UNTIL.getTime();
  const [enabled, setEnabledState] = useState(() => {
    if (override === "on") return true;
    if (override === "off") return false;
    return inSeason && !readOff();
  });
  const reducedMotion = usePrefersReducedMotion();

  const value = useMemo(
    () => ({
      enabled,
      // The switch only exists while festive mode can run.
      available: inSeason || override === "on",
      reducedMotion,
      setEnabled: (on) => {
        writeOff(!on);
        setEnabledState(on);
      },
    }),
    [enabled, inSeason, override, reducedMotion]
  );

  return <FestiveContext.Provider value={value}>{children}</FestiveContext.Provider>;
}

export function useFestive() {
  return useContext(FestiveContext);
}
