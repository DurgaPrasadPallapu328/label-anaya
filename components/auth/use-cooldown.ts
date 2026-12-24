"use client";

import { useEffect, useState } from "react";

export function useCooldown() {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setRemaining(remaining - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);
  return { remaining, start: (seconds = 60) => setRemaining(Math.max(60, Math.ceil(seconds))) };
}
