import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { ApiError } from '../api/client.js';
import { Button } from '../components/Button.jsx';
import { HOME_PATH } from '../lib/destinations.js';

/**
 * The route-level error boundary: anything thrown while rendering a page ends here instead of
 * leaving a blank screen. A request id, when there is one, lets a report be matched to the
 * server's log.
 */
export function RouteErrorPage() {
  const error = useRouteError();
  const { title, message, requestId } = describe(error);

  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 text-stone-600">{message}</p>
      {requestId ? <p className="mt-2 text-xs text-stone-500">Reference: {requestId}</p> : null}
      <div className="mt-8 flex justify-center gap-3">
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Try again
        </Button>
        <Link
          to={HOME_PATH}
          reloadDocument
          className="inline-flex items-center rounded-md px-4 py-2 text-sm font-medium text-teal-700 hover:underline"
        >
          Go to your groups
        </Link>
      </div>
    </main>
  );
}

function describe(error) {
  if (isRouteErrorResponse(error)) {
    return {
      title: `${error.status} ${error.statusText}`,
      message: 'This page could not be shown.',
    };
  }
  if (error instanceof ApiError) {
    return { title: 'Something went wrong', message: error.message, requestId: error.requestId };
  }
  return {
    title: 'Something went wrong',
    message: 'An unexpected error stopped this page from loading.',
  };
}
