import { useId } from 'react';
import { FieldError } from './FieldError.jsx';

const controlClasses =
  'mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm shadow-xs focus:outline-2 focus:outline-offset-0 focus:outline-teal-700';

/**
 * A label, a control, an optional hint and an optional error, wired together so the label
 * names the control and the hint and error are announced with it.
 */
export function Field({ label, error, hint, className = '', children }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-stone-700">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy || undefined,
        className: `${controlClasses} ${error ? 'border-red-400' : 'border-stone-300'}`,
      })}
      {hint ? (
        <p id={hintId} className="mt-1 text-xs text-stone-500">
          {hint}
        </p>
      ) : null}
      <FieldError id={errorId} message={error} />
    </div>
  );
}

export function TextField({ label, error, hint, className, ...inputProps }) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(controlProps) => <input {...controlProps} {...inputProps} />}
    </Field>
  );
}

export function SelectField({ label, error, hint, className, children, ...selectProps }) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(controlProps) => (
        <select {...controlProps} {...selectProps}>
          {children}
        </select>
      )}
    </Field>
  );
}
