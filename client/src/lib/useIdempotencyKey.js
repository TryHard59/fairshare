import { useState } from 'react';

/**
 * One key per intended payment. Every submission of the same payment, a double click or a
 * retry after a lost response, carries the same key, so the server records it once and
 * refuses the rest with 409. Renew the key once a payment succeeds, so the next one is new.
 */
export function useIdempotencyKey() {
  const [key, setKey] = useState(() => crypto.randomUUID());
  return [key, () => setKey(crypto.randomUUID())];
}
