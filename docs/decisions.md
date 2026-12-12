# Decisions

Short records of the choices that shape FairShare: what the options were, which one was picked
and what that costs. The first six are the core design decisions; the rest record smaller
choices made where the brief left room, and the versions the project was built against.

## Money is an integer number of paise

Options: floating-point rupees, a decimal library, or integer paise. Floats cannot represent
most two-decimal amounts exactly, so totals drift by fractions of a paise and shares stop adding
up. A decimal library fixes that but has to be used everywhere, including in MongoDB, which
stores it as a separate type. FairShare stores every amount as a whole number of paise and every
percentage as whole basis points (0 to 10000). Text becomes an integer in exactly one place on
the client (`client/src/lib/expenseForm.js`, using `rupeesToPaise` from `shared/src/money.js`),
and rounding happens only in `computeShares`, by rules that keep the sum exact. The cost is that
amounts must be formatted for display everywhere, which `formatPaise` does.

## No multi-document transactions

Options: wrap writes in MongoDB transactions, or design every write to touch one document. Every
write in this app is a single document: an expense carries its own splits, a settlement is one
record, and adding or removing a member is one conditional update on the group. MongoDB makes a
single-document write atomic, so there is nothing for a transaction to protect, and transactions
would also require a replica set in development and in tests. The cost is that checks spanning
documents are not atomic with the write that follows them. The one that matters is removing a
member: their balance is read, then the group is updated, so an expense recorded in that instant
could leave a former member with a balance. That window is listed under known limitations.

## Idempotency key and a unique index, not a check before writing

Options: look for an existing settlement before inserting one, or let the database refuse
duplicates. A check followed by an insert races: two identical requests can both pass the check.
Each settlement instead carries a client-generated `idempotencyKey`, and the
`{ group, idempotencyKey }` unique index makes the second insert fail with `E11000`, which the
service maps to `409 CONFLICT` ("This payment has already been recorded."). The client keeps one
key per intended payment across double clicks and retries and renews it only after a success. A
test fires two identical requests at once and asserts one `201` and one `409`. The cost is that
the client must generate and keep keys correctly.

## Soft deletes for expenses

Options: delete the document, or stamp it. Deleting would erase the record of what was once owed,
which makes balances impossible to audit after the fact. Deleting an expense sets `deletedAt`;
every read and the balance pipeline filter on `deletedAt: null`, and the compound index
`{ group, deletedAt, spentAt }` keeps those reads cheap. The cost is that deleted expenses stay
in the database indefinitely, and that every query has to remember the filter, which is why the
filter lives in one service.

## Balances from one aggregation pipeline, not a loop in Node

Options: load a group's expenses and settlements into Node and sum them, or ask MongoDB to do the
arithmetic. The pipeline in `server/src/services/balanceService.js` turns each live expense and
each settlement into signed per-person entries, unions the two collections with `$unionWith`,
and sums per person with `$group`. One round trip returns one row per person who has ever been
involved, however many documents there are, and the arithmetic happens next to the data. The
cost is that the pipeline is harder to read than a loop, so `docs/architecture.md` annotates it
stage by stage, and a test checks it against a plain recomputation over 25 generated histories.

## Session JWT in an httpOnly cookie, not an Authorization header

Options: return the token for the client to keep in storage and send as a bearer header, or set
it as a cookie. A token in `localStorage` is readable by any script that runs on the page, so one
injection flaw leaks every session. An `httpOnly`, `SameSite=Lax`, seven-day cookie cannot be
read by scripts, and `SameSite=Lax` keeps it off cross-site form posts and subresource requests.
The cost is that the client and API should share an origin; in development the Vite dev server
proxies `/api` to the API for exactly that reason. There are no refresh tokens, and signing out
clears the cookie but cannot revoke a token that was copied before.

## Smaller choices

**No `asyncHandler` wrapper.** The brief's layout lists one, but Express 5 forwards rejected
promises from async handlers and middleware to the error handler by itself, so a wrapper would
add a file that does nothing. `server/test/errorHandler.test.js` relies on this directly.

**One more error code.** A request body over 100kb is answered `413 PAYLOAD_TOO_LARGE`, which
the brief's table does not list; it is the accurate status, and it still comes out of the single
error handler.

**Who may remove a member.** The brief requires the zero-balance guard but not who may remove
whom. The group's creator may remove anyone else, any member may leave, and the creator cannot be
removed, so a group always keeps one member who can manage it.

**Expenses that name a former member.** A member can only leave with a zero balance, and that
balance has to stay zero: balances list only current members, and nobody can settle with someone
outside the group. So an expense that names a former member can still be renamed or redated, but
its amount, payer and split cannot change and it cannot be deleted (`409`). Re-adding the person
lifts the restriction.

**Who may record a settlement.** Any member, for any two members. Payments often happen outside
the app and whoever is at the keyboard records them.

**Debt simplification is greedy.** See `server/src/services/settlementService.js` and the README:
it is a heuristic with at most `n - 1` payments, not a proven minimum.

**Client forms send what was typed.** Forms validate with the shared zod schema first, then send
the values as entered rather than the schema's parsed output, because parsing changes types (a
date becomes a `Date`) and the server parses the body with the same schema anyway. Edits send only
the fields that changed, plus every money field if any of them changed, so that renaming an
expense never resends its split.

**Known-wrong figures are dropped, not shown.** After anything that moves money, the client resets
the cached balances and suggested payments instead of refetching them in the background, so a
stale total, or a suggested payment that was just recorded, is never shown while new figures load.

**Signing out reloads the sign-in page.** A full page load discards every cached query, so nothing
of one account stays in memory for the next, and no "return to" destination is left behind.

**bcryptjs at cost 12.** The pure JavaScript implementation, so installs need no native toolchain.
At cost 12 a hash takes about half a second, which is why the test timeout is raised.

**Seed through the services.** `npm run seed` builds its demo data with the same schemas and
services as the API, so the demo cannot contain anything a real request could not create.

**Tests count claims, not cases.** Generated and table-driven cases run in loops inside one named
`it()` each, with the case number in every assertion message, so the reported total counts
distinct claims. Generators use plain arithmetic on the case number rather than a pseudo-random
generator, so any failure replays from its number.

## Versions

Installed at build time as the latest stable releases, with no `overrides`, and `npm audit`
reporting no vulnerabilities.

| Package                            | Version                                                              |
| ---------------------------------- | -------------------------------------------------------------------- |
| Node.js (developed on)             | 22.24.0; `engines` requires 22.22.0 or later, React Router 8's floor |
| express                            | 5.3.0                                                                |
| mongoose                           | 9.13.4                                                               |
| MongoDB                            | 7 (`mongo:7` in Docker, 7.0.50 in `mongodb-memory-server` 12.0.0)    |
| zod                                | 4.6.7                                                                |
| jsonwebtoken / bcryptjs            | 9.0.3 / 3.0.3                                                        |
| helmet / cors / cookie-parser      | 9.0.0 / 2.8.6 / 1.4.7                                                |
| express-rate-limit                 | 8.7.6                                                                |
| pino / pino-http                   | 10.4.0 / 11.0.0                                                      |
| react / react-dom                  | 19.3.1                                                               |
| react-router                       | 8.5.4                                                                |
| @tanstack/react-query              | 5.108.7                                                              |
| vite / @vitejs/plugin-react        | 8.4.2 / 6.3.1                                                        |
| tailwindcss / @tailwindcss/vite    | 4.3.5                                                                |
| vitest / @vitest/coverage-v8       | 5.1.2                                                                |
| supertest                          | 7.3.2                                                                |
| eslint / eslint-plugin-react-hooks | 10.17.0 / 7.1.1                                                      |
| prettier                           | 3.10.2                                                               |
| concurrently                       | 10.1.0                                                               |

Neither fallback in the brief was needed: React Router 8 and Tailwind CSS 4 with its Vite plugin
both worked without trouble. React Router 8 raised the Node floor to 22.22.0, and the root
`engines` field was raised to match; `.npmrc` sets `engine-strict`, so an older Node fails at
install with a clear message instead of only printing a warning. Mongoose 9 and React Router 8 changes that affect this code:
pre-hooks no longer receive `next` (none are used), `findOneAndUpdate` takes
`returnDocument: 'after'` rather than `new: true`, and `RouterProvider` is imported from
`react-router/dom` with everything else from `react-router`.
