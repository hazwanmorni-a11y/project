"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Per-viewer value kept in localStorage (falls back to memory when storage is
 * blocked, e.g. private mode). Safe for SSR: the server always renders `fallback`.
 */
const memory = new Map<string, unknown>();
const listeners = new Set<() => void>();

function read<T>(key: string, fallback: T): T {
  if (memory.has(key)) return memory.get(key) as T;
  let value: T = fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) value = JSON.parse(raw) as T;
  } catch {
    // blocked or corrupt: use fallback
  }
  memory.set(key, value);
  return value;
}

export function writeStoredValue<T>(key: string, value: T): void {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable: memory copy still works for this visit
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key) memory.delete(e.key); // another tab changed it: re-read
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useStoredValue<T>(key: string, fallback: T): [T, (value: T) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key, fallback),
    () => fallback,
  );
  const set = useCallback((next: T) => writeStoredValue(key, next), [key]);
  return [value, set];
}
