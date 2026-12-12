import { formatPaise } from '@fairshare/shared/money';
import { useBalances } from '../api/balances.js';
import { useAuth } from '../context/AuthContext.jsx';
import { EmptyState } from './EmptyState.jsx';
import { QueryError } from './QueryError.jsx';
import { PageSpinner } from './Spinner.jsx';

export function BalancesTab({ group }) {
  const balances = useBalances(group.id);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Balances</h2>
        <p className="mt-1 text-sm text-stone-600">
          What each person has paid, less their share of every expense, after recorded payments.
        </p>
      </div>
      <BalanceList balances={balances} />
    </div>
  );
}

function BalanceList({ balances }) {
  const { user } = useAuth();

  if (balances.isPending) {
    return <PageSpinner label="Loading balances" />;
  }
  if (balances.isError) {
    return <QueryError error={balances.error} onRetry={balances.refetch} />;
  }
  if (balances.data.every(({ netPaise }) => netPaise === 0)) {
    return (
      <EmptyState title="Everyone is square">
        Nobody owes anybody anything. Balances appear here once an expense is added.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-lg border border-stone-200 bg-white">
      {balances.data.map(({ user: member, netPaise }) => (
        <li key={member.id} className="flex items-center justify-between gap-4 px-5 py-4">
          <span className="font-medium text-stone-900">
            {member.name}
            {member.id === user.id ? (
              <span className="ml-2 text-xs font-normal text-stone-500">you</span>
            ) : null}
          </span>
          <BalanceAmount netPaise={netPaise} />
        </li>
      ))}
    </ul>
  );
}

function BalanceAmount({ netPaise }) {
  if (netPaise === 0) {
    return <span className="text-sm text-stone-500">settled up</span>;
  }
  const isOwed = netPaise > 0;
  return (
    <span className="text-right text-sm">
      <span className="text-stone-600">{isOwed ? 'is owed ' : 'owes '}</span>
      <span className={`font-semibold tabular-nums ${isOwed ? 'text-teal-800' : 'text-stone-900'}`}>
        {formatPaise(Math.abs(netPaise))}
      </span>
    </span>
  );
}
