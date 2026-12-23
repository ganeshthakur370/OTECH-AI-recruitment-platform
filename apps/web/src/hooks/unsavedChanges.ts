import { useEffect, useSyncExternalStore } from "react";

const dirtyForms = new Map<string, boolean>();
const listeners = new Set<() => void>();
let dirtySnapshot = false;

function publish(): void {
  const next = [...dirtyForms.values()].some(Boolean);
  if (next === dirtySnapshot) return;
  dirtySnapshot = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): boolean {
  return dirtySnapshot;
}

export function useUnsavedChanges(key: string, isDirty: boolean): void {
  useEffect(() => {
    dirtyForms.set(key, isDirty);
    publish();
    return () => {
      dirtyForms.delete(key);
      publish();
    };
  }, [key, isDirty]);
}

export function useHasUnsavedChanges(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
