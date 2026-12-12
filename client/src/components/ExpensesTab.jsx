import { formatPaise } from '@fairshare/shared/money';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { EXPENSES_PER_PAGE, useDeleteExpense, useExpensePage } from '../api/expenses.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatCalendarDay } from '../lib/dates.js';
import { Button } from './Button.jsx';
import { EmptyState } from './EmptyState.jsx';
import { EditExpenseForm, NewExpenseForm } from './ExpenseForm.jsx';
import { QueryError } from './QueryError.jsx';
import { PageSpinner } from './Spinner.jsx';

const SPLIT_LABELS = { EQUAL: 'Split equally', EXACT: 'Exact amounts', PERCENT: 'By percentage' };

export function ExpensesTab({ group }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = pageFrom(searchParams);
  const expenses = useExpensePage(group.id, page);
  const [editing, setEditing] = useState(null);

  function goToPage(nextPage) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('page', String(nextPage));
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight">Expenses</h2>
        {editing === null ? (
          <Button onClick={() => setEditing({ expense: null })}>Add expense</Button>
        ) : null}
      </div>

      {editing?.expense === null ? (
        <NewExpenseForm group={group} onDone={() => setEditing(null)} />
      ) : null}
      {editing?.expense ? (
        <EditExpenseForm
          key={editing.expense.id}
          group={group}
          expense={editing.expense}
          onDone={() => setEditing(null)}
        />
      ) : null}

      <ExpenseList
        group={group}
        expenses={expenses}
        page={page}
        onEdit={(expense) => setEditing({ expense })}
        onPageChange={goToPage}
      />
    </div>
  );
}

function ExpenseList({ group, expenses, page, onEdit, onPageChange }) {
  if (expenses.isPending) {
    return <PageSpinner label="Loading expenses" />;
  }
  if (expenses.isError) {
    return <QueryError error={expenses.error} onRetry={expenses.refetch} />;
  }
  const { data: items, meta } = expenses.data;
  if (meta.total === 0) {
    return (
      <EmptyState title="No expenses yet">
        Add the first one, and FairShare will work out who owes whom.
      </EmptyState>
    );
  }
  if (items.length === 0) {
    return (
      <EmptyState title="Nothing on this page">
        <Button variant="secondary" onClick={() => onPageChange(1)}>
          Back to the first page
        </Button>
      </EmptyState>
    );
  }
  return (
    <div className={expenses.isPlaceholderData ? 'opacity-60' : undefined}>
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-lg border border-stone-200 bg-white">
        {items.map((expense) => (
          <ExpenseRow key={expense.id} group={group} expense={expense} onEdit={onEdit} />
        ))}
      </ul>
      <Pagination page={page} total={meta.total} onPageChange={onPageChange} />
    </div>
  );
}

function ExpenseRow({ group, expense, onEdit }) {
  const { user } = useAuth();
  const deleteExpense = useDeleteExpense(group.id);
  const myShare = expense.splits.find((split) => split.user.id === user.id);
  const mayModify = expense.createdBy === user.id || group.createdBy === user.id;

  function confirmAndDelete() {
    if (window.confirm(`Delete "${expense.description}"? Balances will be recalculated.`)) {
      deleteExpense.mutate(expense.id);
    }
  }

  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-medium text-stone-900">{expense.description}</p>
        <p className="mt-1 text-sm text-stone-600">
          {formatCalendarDay(expense.spentAt)} · Paid by {expense.paidBy.name} ·{' '}
          {SPLIT_LABELS[expense.splitType]} between {expense.splits.length}
        </p>
      </div>
      <div className="flex items-center gap-4 sm:justify-end">
        <div className="text-right">
          <p className="font-semibold text-stone-900 tabular-nums">
            {formatPaise(expense.amountPaise)}
          </p>
          <p className="text-xs text-stone-500 tabular-nums">
            {myShare ? `Your share ${formatPaise(myShare.sharePaise)}` : 'Not your expense'}
          </p>
        </div>
        {mayModify ? (
          <div className="flex gap-1">
            <Button
              variant="quiet"
              onClick={() => onEdit(expense)}
              aria-label={`Edit ${expense.description}`}
            >
              Edit
            </Button>
            <Button
              variant="quiet"
              onClick={confirmAndDelete}
              isPending={deleteExpense.isPending}
              pendingLabel="Deleting"
              aria-label={`Delete ${expense.description}`}
            >
              Delete
            </Button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

function Pagination({ page, total, onPageChange }) {
  const pageCount = Math.ceil(total / EXPENSES_PER_PAGE);
  if (pageCount <= 1) {
    return null;
  }
  return (
    <nav aria-label="Expense pages" className="mt-4 flex items-center justify-between text-sm">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        Previous
      </Button>
      <span className="text-stone-600">
        Page {page} of {pageCount}
      </span>
      <Button
        variant="secondary"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}

function pageFrom(searchParams) {
  const page = Number(searchParams.get('page'));
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}
