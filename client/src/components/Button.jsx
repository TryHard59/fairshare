import { Spinner } from './Spinner.jsx';

const variantClasses = {
  primary: 'bg-teal-700 text-white hover:bg-teal-800 disabled:bg-teal-700/60',
  secondary:
    'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 disabled:text-stone-400',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:text-red-300',
  quiet: 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 disabled:text-stone-400',
};

/**
 * A button that shows a spinner and refuses further clicks while its action is pending, which
 * is the first line of defence against double submissions.
 */
export function Button({
  variant = 'primary',
  isPending = false,
  pendingLabel = 'Working',
  type = 'button',
  className = '',
  disabled,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || isPending}
      aria-busy={isPending}
      className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {isPending ? <Spinner label={pendingLabel} className="size-4" /> : null}
      {children}
    </button>
  );
}
