import { addMemberSchema } from '@fairshare/shared/schemas';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAddMember, useRemoveMember } from '../api/groups.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HOME_PATH } from '../lib/destinations.js';
import { useFormSubmission } from '../lib/useFormSubmission.js';
import { Button } from './Button.jsx';
import { TextField } from './Field.jsx';

export function MembersPanel({ group }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const removeMember = useRemoveMember(group.id);
  const isCreator = group.createdBy === user.id;

  function remove(member) {
    const leaving = member.id === user.id;
    removeMember.mutate(member.id, {
      onSuccess: () => {
        if (leaving) {
          navigate(HOME_PATH);
        }
      },
    });
  }

  return (
    <section
      aria-labelledby="members-heading"
      className="rounded-lg border border-stone-200 bg-white p-5"
    >
      <h2
        id="members-heading"
        className="text-sm font-semibold tracking-wide text-stone-500 uppercase"
      >
        Members
      </h2>
      <ul className="mt-3 divide-y divide-stone-100">
        {group.members.map((member) => (
          <li key={member.id} className="flex items-center justify-between gap-4 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-stone-900">
                {member.name}
                {member.id === group.createdBy ? (
                  <span className="ml-2 text-xs font-normal text-stone-500">created the group</span>
                ) : null}
              </p>
              <p className="truncate text-xs text-stone-500">{member.email}</p>
            </div>
            <RemoveButton
              member={member}
              group={group}
              user={user}
              isCreator={isCreator}
              isPending={removeMember.isPending && removeMember.variables === member.id}
              onRemove={remove}
            />
          </li>
        ))}
      </ul>
      <AddMemberForm groupId={group.id} />
    </section>
  );
}

// Mirrors the server's rule: the creator may remove anyone else, and anyone else may leave.
function RemoveButton({ member, group, user, isCreator, isPending, onRemove }) {
  if (member.id === group.createdBy) {
    return null;
  }
  const isSelf = member.id === user.id;
  if (!isCreator && !isSelf) {
    return null;
  }
  return (
    <Button
      variant="quiet"
      onClick={() => onRemove(member)}
      isPending={isPending}
      pendingLabel={isSelf ? 'Leaving' : `Removing ${member.name}`}
      aria-label={isSelf ? 'Leave this group' : `Remove ${member.name}`}
    >
      {isSelf ? 'Leave' : 'Remove'}
    </Button>
  );
}

function AddMemberForm({ groupId }) {
  const addMember = useAddMember(groupId);
  const { errors, submit } = useFormSubmission(addMemberSchema, addMember);
  const [email, setEmail] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    submit({ email }, { onSuccess: () => setEmail('') });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mt-4 flex flex-col gap-3 border-t border-stone-100 pt-4 sm:flex-row sm:items-start"
    >
      <TextField
        label="Add someone by email"
        type="email"
        autoComplete="off"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
        hint="They need a FairShare account already."
        placeholder="name@example.com"
        className="flex-1"
      />
      <Button
        type="submit"
        variant="secondary"
        isPending={addMember.isPending}
        pendingLabel="Adding member"
        className="sm:mt-6"
      >
        Add member
      </Button>
    </form>
  );
}
