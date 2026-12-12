import { createGroupSchema } from '@fairshare/shared/schemas';
import { useState } from 'react';
import { Link } from 'react-router';
import { useCreateGroup, useGroups } from '../api/groups.js';
import { Button } from '../components/Button.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { TextField } from '../components/Field.jsx';
import { QueryError } from '../components/QueryError.jsx';
import { PageSpinner } from '../components/Spinner.jsx';
import { useFormSubmission } from '../lib/useFormSubmission.js';

export function GroupsPage() {
  const groups = useGroups();

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Your groups</h1>
        <p className="mt-1 text-stone-600">
          A group is everyone who shares a set of costs: a flat, a trip, a team lunch.
        </p>
      </header>
      <CreateGroupForm />
      <section aria-labelledby="group-list-heading">
        <h2 id="group-list-heading" className="sr-only">
          Groups you belong to
        </h2>
        <GroupList groups={groups} />
      </section>
    </div>
  );
}

function GroupList({ groups }) {
  if (groups.isPending) {
    return <PageSpinner label="Loading your groups" />;
  }
  if (groups.isError) {
    return <QueryError error={groups.error} onRetry={groups.refetch} />;
  }
  if (groups.data.length === 0) {
    return (
      <EmptyState title="No groups yet">
        Create one above for your flat or your next trip, then add the people you share costs with.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-lg border border-stone-200 bg-white">
      {groups.data.map((group) => (
        <li key={group.id}>
          <Link
            to={`/groups/${group.id}`}
            className="block px-5 py-4 hover:bg-stone-50 focus-visible:bg-stone-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-700"
          >
            <span className="font-medium text-stone-900">{group.name}</span>
            <span className="mt-1 block text-sm text-stone-600">
              {group.members.map((member) => member.name).join(', ')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function CreateGroupForm() {
  const createGroup = useCreateGroup();
  const { errors, submit } = useFormSubmission(createGroupSchema, createGroup);
  const [name, setName] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    submit({ name }, { onSuccess: () => setName('') });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-3 rounded-lg border border-stone-200 bg-white p-5 sm:flex-row sm:items-start"
    >
      <TextField
        label="New group name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={errors.name}
        placeholder="Flat 4B"
        className="flex-1"
      />
      <Button
        type="submit"
        isPending={createGroup.isPending}
        pendingLabel="Creating group"
        className="sm:mt-6"
      >
        Create group
      </Button>
    </form>
  );
}
