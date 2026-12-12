import { createExpenseSchema } from '@fairshare/shared/schemas';
import { useState } from 'react';
import { useCreateExpense, useUpdateExpense } from '../api/expenses.js';
import { useAuth } from '../context/AuthContext.jsx';
import { blankExpenseForm, expenseFormFrom, toExpenseBody } from '../lib/expenseForm.js';
import { useFormSubmission } from '../lib/useFormSubmission.js';
import { Button } from './Button.jsx';
import { FieldError } from './FieldError.jsx';
import { SelectField, TextField } from './Field.jsx';
import { SplitPreview } from './SplitPreview.jsx';

const SPLIT_OPTIONS = [
  { value: 'EQUAL', label: 'Equally' },
  { value: 'EXACT', label: 'Exact amounts' },
  { value: 'PERCENT', label: 'Percentages' },
];

export function NewExpenseForm({ group, onDone }) {
  const { user } = useAuth();
  const createExpense = useCreateExpense(group.id);
  return (
    <ExpenseForm
      title="Add an expense"
      submitLabel="Add expense"
      group={group}
      initialForm={blankExpenseForm(group.members, user)}
      mutation={createExpense}
      onDone={onDone}
    />
  );
}

export function EditExpenseForm({ group, expense, onDone }) {
  const updateExpense = useUpdateExpense(group.id, expense.id);
  return (
    <ExpenseForm
      title={`Edit ${expense.description}`}
      submitLabel="Save changes"
      group={group}
      initialForm={expenseFormFrom(expense)}
      mutation={updateExpense}
      onDone={onDone}
    />
  );
}

/**
 * The form keeps what was typed; toExpenseBody turns it into the request body on every
 * render. That one body drives the live preview, the shared schema's validation on submit and
 * the request itself, so all three always describe the same expense.
 */
function ExpenseForm({ title, submitLabel, group, initialForm, mutation, onDone }) {
  const [form, setForm] = useState(initialForm);
  const { errors, submit } = useFormSubmission(createExpenseSchema, mutation);
  const body = toExpenseBody(form, group.members);

  function update(changes) {
    setForm((current) => ({ ...current, ...changes }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    submit(body, { onSuccess: onDone });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="expense-form-heading"
      className="space-y-6 rounded-lg border border-stone-200 bg-white p-5"
    >
      <h3 id="expense-form-heading" className="text-lg font-semibold tracking-tight">
        {title}
      </h3>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Description"
          value={form.description}
          onChange={(event) => update({ description: event.target.value })}
          error={errors.description}
          placeholder="Groceries"
          className="sm:col-span-2"
          autoFocus
        />
        <TextField
          label="Amount in rupees"
          inputMode="decimal"
          value={form.amount}
          onChange={(event) => update({ amount: event.target.value })}
          error={errors.amountPaise}
          hint="Up to two decimals, for example 1,250.50"
          placeholder="0.00"
        />
        <TextField
          label="Date"
          type="date"
          value={form.spentAt}
          onChange={(event) => update({ spentAt: event.target.value })}
          error={errors.spentAt}
        />
        <SelectField
          label="Paid by"
          value={form.paidBy}
          onChange={(event) => update({ paidBy: event.target.value })}
          error={errors.paidBy}
          className="sm:col-span-2"
        >
          {group.members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </SelectField>
      </div>

      <SplitTypeChoice
        value={form.splitType}
        onChange={(splitType) => update({ splitType })}
        error={errors.splitType}
      />
      <ParticipantList form={form} members={group.members} errors={errors} onChange={update} />
      <SplitPreview body={body} members={group.members} />

      <div className="flex gap-3">
        <Button type="submit" isPending={mutation.isPending} pendingLabel="Saving expense">
          {submitLabel}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function SplitTypeChoice({ value, onChange, error }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-stone-700">Split</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {SPLIT_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-focus-visible:outline-2 has-focus-visible:outline-teal-700 ${
              value === option.value
                ? 'border-teal-700 bg-teal-50 text-teal-900'
                : 'border-stone-300 bg-white text-stone-700'
            }`}
          >
            <input
              type="radio"
              name="splitType"
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="accent-teal-700"
            />
            {option.label}
          </label>
        ))}
      </div>
      <FieldError message={error} />
    </fieldset>
  );
}

/**
 * One row per member: a checkbox for whether they share the expense and, for exact and
 * percentage splits, their portion. Errors arrive keyed by position in the request's splits,
 * which counts only the people included, so each row looks up its own position.
 */
function ParticipantList({ form, members, errors, onChange }) {
  const included = members.filter((member) => form.included.includes(member.id));
  const positionOf = new Map(included.map((member, position) => [member.id, position]));

  function toggle(memberId, isIncluded) {
    const next = isIncluded
      ? [...form.included, memberId]
      : form.included.filter((id) => id !== memberId);
    onChange({ included: next });
  }

  return (
    <fieldset>
      <legend className="text-sm font-medium text-stone-700">Split between</legend>
      <ul className="mt-2 divide-y divide-stone-100 rounded-md border border-stone-200">
        {members.map((member) => {
          const position = positionOf.get(member.id);
          const rowError =
            position === undefined
              ? undefined
              : (errors[`splits.${position}.sharePaise`] ??
                errors[`splits.${position}.basisPoints`] ??
                errors[`splits.${position}.user`]);
          const errorId = `split-error-${member.id}`;
          return (
            <li key={member.id} className="px-3 py-2">
              <div className="flex items-center justify-between gap-4">
                <label className="flex items-center gap-2 text-sm text-stone-800">
                  <input
                    type="checkbox"
                    checked={position !== undefined}
                    onChange={(event) => toggle(member.id, event.target.checked)}
                    className="size-4 accent-teal-700"
                  />
                  {member.name}
                </label>
                {position !== undefined ? (
                  <PortionInput
                    form={form}
                    member={member}
                    onChange={onChange}
                    errorId={rowError ? errorId : undefined}
                  />
                ) : null}
              </div>
              <FieldError id={errorId} message={rowError} />
            </li>
          );
        })}
      </ul>
      <FieldError message={errors.splits} />
    </fieldset>
  );
}

function PortionInput({ form, member, onChange, errorId }) {
  if (form.splitType === 'EQUAL') {
    return null;
  }
  const isExact = form.splitType === 'EXACT';
  const field = isExact ? 'exactShares' : 'percentages';
  const portions = form[field];
  return (
    <div className="flex items-center gap-1 text-sm text-stone-500">
      {isExact ? <span aria-hidden="true">₹</span> : null}
      <input
        inputMode="decimal"
        aria-label={isExact ? `${member.name}'s share in rupees` : `${member.name}'s percentage`}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        value={portions[member.id] ?? ''}
        onChange={(event) =>
          onChange({ [field]: { ...portions, [member.id]: event.target.value } })
        }
        placeholder={isExact ? '0.00' : '0'}
        className={`w-28 rounded-md border bg-white px-2 py-1 text-right text-stone-900 tabular-nums focus:outline-2 focus:outline-teal-700 ${
          errorId ? 'border-red-400' : 'border-stone-300'
        }`}
      />
      {isExact ? null : <span aria-hidden="true">%</span>}
    </div>
  );
}
