"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// The prerendered layout can have a different path from the browser.
export function useClientPathname() {
  const pathname = usePathname();
  return useSyncExternalStore(subscribe, () => pathname, () => null);
}
