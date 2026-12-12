/**
 * A tiny store for transient notices. It lives outside React so the query client, which is
 * created before any component mounts, can report a failed mutation from anywhere.
 */
const TOAST_LIFETIME_MS = 6000;

const listeners = new Set();
let toasts = [];
let nextToastId = 1;

export function showToast(message) {
  const toast = { id: nextToastId, message };
  nextToastId += 1;
  toasts = [...toasts, toast];
  notifyListeners();
  setTimeout(() => dismissToast(toast.id), TOAST_LIFETIME_MS);
}

export function dismissToast(id) {
  toasts = toasts.filter((toast) => toast.id !== id);
  notifyListeners();
}

export function subscribeToToasts(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function currentToasts() {
  return toasts;
}

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}
