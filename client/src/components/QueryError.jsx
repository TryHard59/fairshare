import { Button } from './Button.jsx';

/** The error state of a view whose data failed to load, with a way to ask again. */
export function QueryError({ error, onRetry }) {
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-6 py-8 text-center">
      <p className="font-medium text-red-800">{error.message}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry} className="mt-4">
          Try again
        </Button>
      ) : null}
    </div>
  );
}
