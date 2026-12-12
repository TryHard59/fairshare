import { formatPaise, rupeesToPaise } from '@fairshare/shared/money';
import { createSettlementSchema } from '@fairshare/shared/schemas';
import { useState } from 'react';
import {
  useRecordSettlement,
  useRecordedSettlements,
  useSuggestedSettlements,
} from '../api/balances.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatMoment } from '../lib/dates.js';
import { useFormSubmission } from '../lib/useFormSubmission.js';
import { useIdempotencyKey } from '../lib/useIdempotencyKey.js';
import { Button } from './Button.jsx';
import { EmptyState } from './EmptyState.jsx';
import { SelectField, TextField } from './Field.jsx';
import { QueryError } from './QueryError.jsx';
import { PageSpinner } from './Spinner.jsx';

export function SettleUpTab({ group }) {
  return (
    <div className="space-y-10">
      <SuggestedPayments group={group} />
      <RecordPaymentForm group={group} />
      <RecordedPayments group={group} />
    </div>
  );
}

function SuggestedPayments({ group }) {
  const suggestions = useSuggestedSettlements(group.id);

  return (
    <section aria-labelledby="suggested-heading" className="space-y-4">
      <div>
        <h2 id="suggested-heading" className="text-lg font-semibold tracking-tight">
          Suggested payments
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          A short list of payments that clears every balance. Record each one once it has been paid.
        </p>
      </div>
      <SuggestionList group={group} suggestions={suggestions} />
    </section>
  );
}

function SuggestionList({ group, suggestions }) {
  if (suggestions.isPending) {
    return <PageSpinner label="Working out payments" />;
  }
  if (suggestions.isError) {
    return <QueryError error={suggestions.error} onRetry={suggestions.refetch} />;
  }
  if (suggestions.data.length === 0) {
    return (
      <EmptyState title="Nothing to settle">
        Everyone is square, so no payments are needed.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-lg border border-stone-200 bg-white">
      {suggestions.data.map((suggestion) => (
        <SuggestedPayment
          key={`${suggestion.from.id}-${suggestion.to.id}-${suggestion.amountPaise}`}
          group={group}
          suggestion={suggestion}
        />
      ))}
    </ul>
  );
}

function SuggestedPayment({ group, suggestion }) {
  const recordSettlement = useRecordSettlement(group.id);
  const [idempotencyKey, renewIdempotencyKey] = useIdempotencyKey();
  const { from, to, amountPaise } = suggestion;

  function record() {
    recordSettlement.mutate(
      { from: from.id, to: to.id, amountPaise, idempotencyKey },
      { onSuccess: renewIdempotencyKey },
    );
  }

  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-stone-800">
        <span className="font-medium">{from.name}</span> pays{' '}
        <span className="font-medium">{to.name}</span>{' '}
        <span className="font-semibold tabular-nums">{formatPaise(amountPaise)}</span>
      </p>
      <Button
        variant="secondary"
        onClick={record}
        isPending={recordSettlement.isPending}
        pendingLabel="Recording payment"
        aria-label={`Record ${from.name} paying ${to.name} ${formatPaise(amountPaise)}`}
      >
        Record payment
      </Button>
    </li>
  );
}

/**
 * For a payment that differs from the suggestions, such as part of a debt. Amounts are typed
 * in rupees and become paise here, at the form boundary.
 */
function RecordPaymentForm({ group }) {
  const { user } = useAuth();
  const recordSettlement = useRecordSettlement(group.id);
  const { errors, submit } = useFormSubmission(createSettlementSchema, recordSettlement);
  const [idempotencyKey, renewIdempotencyKey] = useIdempotencyKey();
  const firstOther = group.members.find((member) => member.id !== user.id) ?? group.members[0];
  const [form, setForm] = useState({ from: user.id, to: firstOther.id, amount: '' });

  function update(changes) {
    setForm((current) => ({ ...current, ...changes }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    const settlement = {
      from: form.from,
      to: form.to,
      amountPaise: rupeesToPaise(form.amount),
      idempotencyKey,
    };
    submit(settlement, {
      onSuccess: () => {
        renewIdempotencyKey();
        update({ amount: '' });
      },
    });
  }

  return (
    <section aria-labelledby="record-heading" className="space-y-4">
      <h2 id="record-heading" className="text-lg font-semibold tracking-tight">
        Record a different payment
      </h2>
      <form
        onSubmit={handleSubmit}
        noValidate
        className="grid gap-4 rounded-lg border border-stone-200 bg-white p-5 sm:grid-cols-3"
      >
        <SelectField
          label="Who paid"
          value={form.from}
          onChange={(event) => update({ from: event.target.value })}
          error={errors.from}
        >
          {group.members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Paid to"
          value={form.to}
          onChange={(event) => update({ to: event.target.value })}
          error={errors.to}
        >
          {group.members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Amount in rupees"
          inputMode="decimal"
          value={form.amount}
          onChange={(event) => update({ amount: event.target.value })}
          error={errors.amountPaise}
          placeholder="0.00"
        />
        <div className="sm:col-span-3">
          <Button
            type="submit"
            isPending={recordSettlement.isPending}
            pendingLabel="Recording payment"
          >
            Record payment
          </Button>
        </div>
      </form>
    </section>
  );
}

function RecordedPayments({ group }) {
  const settlements = useRecordedSettlements(group.id);

  return (
    <section aria-labelledby="recorded-heading" className="space-y-4">
      <h2 id="recorded-heading" className="text-lg font-semibold tracking-tight">
        Recorded payments
      </h2>
      <RecordedList settlements={settlements} />
    </section>
  );
}

function RecordedList({ settlements }) {
  if (settlements.isPending) {
    return <PageSpinner label="Loading recorded payments" />;
  }
  if (settlements.isError) {
    return <QueryError error={settlements.error} onRetry={settlements.refetch} />;
  }
  if (settlements.data.length === 0) {
    return (
      <EmptyState title="No payments recorded yet">
        Payments you record here count towards everyone&apos;s balance.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-lg border border-stone-200 bg-white">
      {settlements.data.map((settlement) => (
        <li key={settlement.id} className="flex items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="text-stone-800">
              <span className="font-medium">{settlement.from.name}</span> paid{' '}
              <span className="font-medium">{settlement.to.name}</span>
            </p>
            <p className="mt-1 text-xs text-stone-500">{formatMoment(settlement.settledAt)}</p>
          </div>
          <span className="font-semibold text-stone-900 tabular-nums">
            {formatPaise(settlement.amountPaise)}
          </span>
        </li>
      ))}
    </ul>
  );
}
