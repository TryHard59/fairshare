import { useAuth } from '../context/AuthContext.jsx';

export function GroupsPage() {
  const { user } = useAuth();

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Groups</h1>
      <p className="mt-2 text-stone-600">Signed in as {user.name}.</p>
    </section>
  );
}
