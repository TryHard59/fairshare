import { useSyncExternalStore } from 'react';
import { currentToasts, dismissToast, subscribeToToasts } from '../lib/toasts.js';

export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToToasts, currentToasts);

  return (
    <div
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 sm:items-end"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-md border border-red-200 bg-white p-4 text-sm shadow-lg"
        >
          <p className="flex-1 text-stone-800">{toast.message}</p>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="rounded text-stone-500 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            Dismiss
          </button>
        </div>
      ))}
    </div>
  );
}
