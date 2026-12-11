/**
 * The shape every document takes in an API response: `id` instead of `_id`, no version key,
 * and never a password hash, even when a query explicitly selected one.
 */
export function apiJson(schema) {
  schema.set('toJSON', { versionKey: false, transform: toApiShape });
}

export const wholeNumber = {
  validator: Number.isSafeInteger,
  message: '{PATH} must be a whole number.',
};

function toApiShape(doc, ret) {
  const { _id, passwordHash, ...fields } = ret;
  return { id: String(_id), ...fields };
}
