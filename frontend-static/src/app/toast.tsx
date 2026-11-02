import { useSyncExternalStore } from 'react';
import { ToastContainer } from '@/components/ui/Toast';
import type { ToastData, ToastKind } from '@/components/ui/Toast';
import { makeId } from '@/utils/id';

const AUTO_DISMISS_MS = 5000;

let toasts: ToastData[] = [];
const listeners = new Set<() => void>();

function setToasts(next: ToastData[]) {
  toasts = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function dismiss(id: string) {
  setToasts(toasts.filter((t) => t.id !== id));
}

function show(kind: ToastKind, title: string, message?: string) {
  const id = makeId('toast');
  setToasts([...toasts, { id, kind, title, message }]);
  window.setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
}

export const toast = {
  show,
  success: (title: string, message?: string) => show('success', title, message),
  error: (title: string, message?: string) => show('error', title, message),
  info: (title: string, message?: string) => show('info', title, message),
};

export function useToast() {
  return toast;
}

export function Toaster() {
  const current = useSyncExternalStore(subscribe, () => toasts);
  return <ToastContainer toasts={current} onDismiss={dismiss} />;
}
