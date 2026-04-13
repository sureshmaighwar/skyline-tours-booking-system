import type { ReactNode } from "react";

/** Native: no Google Identity script — children only. */
export function GoogleAuthBridge({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
