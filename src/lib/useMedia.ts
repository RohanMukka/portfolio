import { useCallback, useSyncExternalStore } from "react";

/** Whether a media query matches, kept up to date as the window changes. */
export const useMedia = (query: string) =>
  useSyncExternalStore(
    useCallback(
      (fn: () => void) => {
        const list = window.matchMedia(query);
        list.addEventListener("change", fn);
        return () => list.removeEventListener("change", fn);
      },
      [query],
    ),
    () => window.matchMedia(query).matches,
  );
