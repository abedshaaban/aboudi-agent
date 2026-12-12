import * as Schema from "effect/Schema";

import { useLocalStorage } from "./useLocalStorage";

/**
 * Per-device preference: when on, the root route shows the home page instead of
 * auto-starting a draft thread. Defaults on; turn it off to get the stock
 * straight-to-thread behavior.
 */
export function useStartOnHomePage() {
  return useLocalStorage("t3code.startOnHomePage", true, Schema.Boolean);
}
