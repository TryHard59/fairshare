import { useState } from 'react';
import { ApiError } from '../api/client.js';

const NO_ERRORS = Object.freeze({});

/**
 * Validates form values with the same zod schema the server uses before sending them, and
 * merges the two sources of field errors into one map keyed by dotted path ("email",
 * "splits.1.sharePaise"). Client errors win while they exist; once the input passes locally,
 * any error the server reports for the same mutation is shown in the same place.
 */
export function useFormSubmission(schema, mutation) {
  const [clientErrors, setClientErrors] = useState(NO_ERRORS);

  function submit(values, options) {
    const result = schema.safeParse(values);
    if (!result.success) {
      mutation.reset();
      setClientErrors(fieldErrorsFrom(result.error.issues));
      return;
    }
    setClientErrors(NO_ERRORS);
    mutation.mutate(result.data, options);
  }

  const hasClientErrors = Object.keys(clientErrors).length > 0;
  const errors = hasClientErrors ? clientErrors : serverFieldErrors(mutation.error);
  return { errors, submit };
}

function serverFieldErrors(error) {
  if (!(error instanceof ApiError)) {
    return NO_ERRORS;
  }
  return fieldErrorsFrom(error.details);
}

// The first message for a path is the one shown; later ones for the same field add nothing a
// person can act on before fixing the first.
function fieldErrorsFrom(issues) {
  const errors = {};
  for (const { path, message } of issues) {
    const key = Array.isArray(path) ? path.join('.') : path;
    errors[key] ??= message;
  }
  return errors;
}
