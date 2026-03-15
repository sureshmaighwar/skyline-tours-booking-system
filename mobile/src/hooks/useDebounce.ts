/**
 * useDebounce: debounce a value (e.g. search input) with configurable delay.
 * RTL-safe; use for search, filters, etc.
 */
import { useState, useEffect, useCallback, useRef } from "react";

export function useDebounce<T>(value: T, delayMs: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debouncedValue;
}

/** Debounce a callback (e.g. onSearch) so it's not called on every keystroke. */
export function useDebouncedCallback<T extends (...args: unknown[]) => unknown>(
  callback: T,
  delayMs: number
): T {
  const timeoutIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  const debounced = useCallback(
    ((...args: Parameters<T>) => {
      if (timeoutIdRef.current) clearTimeout(timeoutIdRef.current);
      timeoutIdRef.current = setTimeout(() => {
        callbackRef.current(...args);
        timeoutIdRef.current = null;
      }, delayMs);
    }) as T,
    [delayMs]
  );

  useEffect(() => () => { if (timeoutIdRef.current) clearTimeout(timeoutIdRef.current); }, []);
  return debounced;
}
