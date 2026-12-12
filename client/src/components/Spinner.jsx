export function Spinner({ label = 'Loading', className = 'size-5' }) {
  return (
    <span role="status" className="inline-flex items-center">
      <svg
        className={`${className} animate-spin text-teal-700`}
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          opacity="0.25"
        />
        <path
          d="M22 12a10 10 0 0 0-10-10"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageSpinner({ label }) {
  return (
    <div className="flex justify-center py-24">
      <Spinner label={label} className="size-8" />
    </div>
  );
}
