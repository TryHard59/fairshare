import { Link } from 'react-router';
import { HOME_PATH } from '../lib/destinations.js';

export function NotFoundPage() {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <p className="text-sm font-medium text-teal-700">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-3 text-stone-600">There is nothing at this address.</p>
      <Link to={HOME_PATH} className="mt-8 inline-block font-medium text-teal-700 hover:underline">
        Go to your groups
      </Link>
    </main>
  );
}
