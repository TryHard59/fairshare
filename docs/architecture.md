# Architecture

This document is for someone who needs to understand FairShare well enough to explain and
defend it. It follows one real request from the browser to the database and back, then covers
the two pieces of business logic most worth studying: the balance aggregation and the debt
simplification.

## The three workspaces

```
shared/   pure functions and zod schemas, imported by both sides
server/   Express API over MongoDB
client/   React single-page app
```

`shared/` is the reason the client and server agree. It holds three modules:

- `money.js` converts between typed text and integer paise, and formats paise for display.
- `splits.js` holds `computeShares`, which turns an expense into per-person shares, and
  `findSplitIssues`, which lists every reason a split cannot be computed.
- `schemas.js` holds a zod schema for every request body.

The server validates requests with these schemas and computes stored shares with
`computeShares`. The client validates forms with the same schemas and draws the live split
preview with the same `computeShares`. A rule therefore lives in one place, and a rejected
request and the form's preview describe a problem in the same words.

On the server, each layer has one job:

| Layer          | Job                                                                              |
| -------------- | -------------------------------------------------------------------------------- |
| `routes/`      | Map a method and path to its middleware chain and controller                     |
| `middleware/`  | Cross-cutting checks: authentication, group membership, input validation, errors |
| `controllers/` | Read validated input, call one service, send the response envelope. No logic     |
| `services/`    | All business rules. Pure functions where possible                                |
| `models/`      | Mongoose schemas, indexes and the JSON shape every document takes in a response  |

## Request lifecycle: `POST /api/groups/:groupId/expenses`

Recording an expense touches every layer, so it is the request worth tracing. The example
below is "Groceries, ₹100 paid by Asha, split equally between Asha, Rohan and Meera".

### 1. In the browser

The form in `client/src/components/ExpenseForm.jsx` stores exactly what the person typed: the
amount `"100"`, the date as `"2026-12-13"`, and percentages and exact shares as text, keyed
by person. On every render, `toExpenseBody` (`client/src/lib/expenseForm.js`) builds the body
that would be sent. It is the form boundary, the only place rupees become paise:

```json
{
  "description": "Groceries",
  "amountPaise": 10000,
  "paidBy": "<asha id>",
  "spentAt": "2026-12-13",
  "splitType": "EQUAL",
  "splits": [{ "user": "<asha id>" }, { "user": "<rohan id>" }, { "user": "<meera id>" }]
}
```

The same body drives the live preview. `previewSplit` (`client/src/lib/splitPreview.js`) calls
`findSplitIssues`, then `computeShares`, and shows ₹33.34, ₹33.33 and ₹33.33, marking the share
that received the remaining paise. Throughout this example, Asha's id sorts first, so the extra
paise is hers. If the split cannot be computed yet, for example because
exact shares are ₹1 short, the preview lists the reason instead.

On submit, `useFormSubmission` (`client/src/lib/useFormSubmission.js`) parses the body with the
shared `createExpenseSchema`:

- If parsing fails, the errors are mapped by path (`description`, `splits.1.sharePaise`) to the
  inputs they belong to, and nothing is sent.
- If it passes, the mutation from `useCreateExpense` (`client/src/api/expenses.js`) calls
  `apiClient.post` (`client/src/api/client.js`), the only `fetch` in the client. It sends the
  session cookie with `credentials: 'include'`.

In development, the Vite dev server proxies `/api` to the Express server
(`client/vite.config.js`). The browser sees one origin, so the `SameSite=Lax` session cookie
is first-party.

### 2. Application-wide middleware (`server/src/app.js`)

Every request passes through these in order:

1. `requestLogger` (pino-http) gives the request a UUID, returns it in `X-Request-Id`, and logs
   the request with the session cookie redacted.
2. `helmet` sets security headers.
3. `cors` admits only `CLIENT_ORIGIN`, with credentials.
4. `express.json({ limit: '100kb' })` parses the body. A larger body exits with
   `413 PAYLOAD_TOO_LARGE`, and malformed JSON with `400 VALIDATION_FAILED`.
5. `cookieParser` makes the session cookie readable.

### 3. The route chain (`server/src/routes/groups.js`)

The group router applies `requireAuth` to every route it owns. Every route below `/:groupId`
also passes through `requireGroupMember`, so membership is checked once, ahead of all of them.
For this request the chain is:

```
requireAuth -> requireGroupMember -> validate({ body: createExpenseSchema }) -> createExpense
```

**`requireAuth`** (`server/src/middleware/auth.js`) reads the `fairshare_session` cookie.

- No cookie: `401 UNAUTHENTICATED`.
- `findSessionUser` (`server/src/services/authService.js`) verifies the JWT, accepting only
  HS256, and loads the user. A malformed, tampered or expired token throws a
  `JsonWebTokenError`, which becomes 401. A valid token for a deleted account is also 401.
- On success, the user is attached as `req.user`.

**`requireGroupMember`** (`server/src/middleware/requireGroupMember.js`) parses `:groupId`.

- Not a 24-character lowercase hex id: `400 INVALID_ID`.
- Group not found: `404 NOT_FOUND`.
- Group exists but the caller is not in `members`: `403 FORBIDDEN`. The message reveals
  nothing about the group, not even its name.
- On success, the group document is attached as `req.group`, so later layers never query it
  again.

Membership is checked before validation, so someone outside the group learns nothing about it
from validation messages.

**`validate`** (`server/src/middleware/validate.js`) parses the body with `createExpenseSchema`.
The schema is a discriminated union on `splitType`, so each split type accepts only the
per-person portion it reads. Its `superRefine` runs `findSplitIssues`, which reports:

- an amount outside ₹0.01 to ₹1,00,00,000;
- no participants;
- a person repeated in the split;
- a negative or fractional portion;
- exact shares that miss the total, even by one paise;
- percentages that do not add up to exactly 100%.

Any failure throws a `ZodError`, which becomes `400 VALIDATION_FAILED` with one `details` entry
per problem. For example:

```json
{
  "path": "splits",
  "message": "Splits must sum to the total of ₹100.00. They add up to ₹99.99, ₹0.01 short."
}
```

On success, the parsed body is `req.valid.body`. Its `spentAt` is now a `Date` at midnight UTC.

### 4. Controller (`server/src/controllers/expenseController.js`)

`createExpense` is three lines: it passes `req.group`, `req.user` and `req.valid.body` to the
service and responds `201` with `{ data: expense }`. Controllers never read the raw `req.body`,
make decisions or catch errors.

### 5. Service (`server/src/services/expenseService.js`)

`recordExpense` checks the one thing the schema cannot know: whether everyone on the expense
belongs to this group. `assertEveryoneIsAMember` collects a detail for the payer
(`paidBy`) and for each participant (`splits.N.user`) who is not a member. Any such detail
exits with `400 VALIDATION_FAILED`, and the form shows each detail on its row.

It then calls `computeShares` (`shared/src/splits.js`), which runs `findSplitIssues` again and
throws a `SplitError` (also mapped to 400) if anything is wrong. The server therefore never
relies on the route having validated first. Then it computes:

- **EQUAL**: every share is the amount integer-divided by the number of people. The leftover
  paise, fewer than the number of people, go one each to the people with the lowest user ids.
  10000 paise across three is 3334, 3333 and 3333.
- **EXACT**: the shares as given. They have already been checked to add up exactly.
- **PERCENT**: the largest-remainder method. Each person gets the floor of
  `amount × basisPoints / 10000`. The leftover paise go one each to the largest fractional
  remainders, with ties going to the lower id. Everything is computed in integers.

In every case the shares add up to `amountPaise` exactly. The unit tests check this over
hundreds of generated cases.

### 6. Model (`server/src/models/Expense.js`)

`Expense.create` stores the expense, its computed `splits` and `createdBy`. The schema checks
again at the storage boundary: amounts must be whole numbers of at least 1, and a validator
requires the shares to sum to the amount. No code path can store an expense whose shares
disagree with its total; one that tried would get a Mongoose `ValidationError`, which becomes
`400 VALIDATION_FAILED`. The service then populates `paidBy` and `splits.user` with names.

### 7. Response

The controller sends `201 { "data": { ... } }`. Every model's `toJSON` transform
(`server/src/models/schemaHelpers.js`) renames `_id` to `id`, drops `__v` and always strips
`passwordHash`. That holds even for a query that explicitly selected the hash.

### 8. Back in the browser

The mutation's `onSuccess`:

- invalidates the group's expense pages, which refetch while the current page stays on screen;
- resets the cached balances and suggested payments. Those figures are now known to be wrong,
  so they are dropped rather than shown while new ones load.

The form closes.

### Where each failure leaves

Express 5 forwards an error thrown in any async handler or middleware to the error handler,
so no layer catches errors. `server/src/middleware/errorHandler.js` is the only code that
formats an error response:

| Failure                                                    | Raised by            | Response                               |
| ---------------------------------------------------------- | -------------------- | -------------------------------------- |
| Body over 100kb                                            | `express.json`       | 413 `PAYLOAD_TOO_LARGE`                |
| Body is not JSON                                           | `express.json`       | 400 `VALIDATION_FAILED`                |
| No session cookie, or bad or expired token                 | `requireAuth`        | 401 `UNAUTHENTICATED`                  |
| Malformed group id                                         | `requireGroupMember` | 400 `INVALID_ID`                       |
| Group does not exist                                       | `requireGroupMember` | 404 `NOT_FOUND`                        |
| Caller is not a member                                     | `requireGroupMember` | 403 `FORBIDDEN`                        |
| Body fails the schema, including splits that do not add up | `validate`           | 400 `VALIDATION_FAILED` with `details` |
| Payer or participant is not a member                       | `recordExpense`      | 400 `VALIDATION_FAILED` with `details` |
| Split cannot be computed                                   | `computeShares`      | 400 `VALIDATION_FAILED` with `details` |
| Document fails Mongoose validation                         | `Expense.create`     | 400 `VALIDATION_FAILED`                |
| Anything unexpected, such as the database being down       | anywhere             | 500 `INTERNAL_ERROR`                   |

Every error body has the same shape: `code`, `message`, optional `details`, and the
`requestId`. A 500 is logged in full against that `requestId`, and the client receives only a
generic message, never a stack trace or a driver message.

On the client:

- `apiClient` turns any error body into an `ApiError`. An unreachable server becomes
  `NETWORK_ERROR`.
- An `ApiError` that has `details` is shown next to the offending inputs.
- Any other mutation failure is shown as a toast.
- A 401 on any query clears the session. The route guard then sends the person to sign in,
  remembering where they were.

## Balance aggregation

`computeBalances` in `server/src/services/balanceService.js` computes every member's net
position with one aggregation pipeline:

```
net = expenses they paid + settlements they paid
    - their shares of expenses - settlements they received
```

The idea is to turn every expense and settlement into signed ledger entries, one per person it
touches, and sum them per person. The pipeline runs on the expenses collection and pulls
settlements in with `$unionWith`, so one query covers both collections.

**Stage 1: `$match { group, deletedAt: null }`** keeps the group's live expenses. Soft-deleted
expenses drop out here. The compound index `{ group: 1, deletedAt: 1, spentAt: -1 }` serves
this match.

**Stage 2: `$project`** replaces each expense with an `entries` array:

- one positive entry for the payer, for the full amount;
- one negative entry per participant, for their share.

Asha paying 10000 split three ways becomes:

```
[ { user: asha, amountPaise: +10000 },
  { user: asha, amountPaise: -3334 }, { user: rohan, amountPaise: -3333 },
  { user: meera, amountPaise: -3333 } ]
```

The entries of one expense always sum to zero, because the shares sum to the amount.

**Stage 3: `$unionWith`** appends the group's settlements, each projected the same way: the
payer (`from`) gets a positive entry and the payee (`to`) a negative one. Rohan paying Asha
3333 becomes `[{ rohan, +3333 }, { asha, -3333 }]`, which also sums to zero. A payment raises
the payer's net towards zero and lowers the payee's.

**Stage 4: `$unwind: '$entries'`** turns each array into one document per entry.

**Stage 5: `$group { _id: '$entries.user', netPaise: { $sum: '$entries.amountPaise' } }`**
sums the entries per person. In the example, Asha nets 10000 - 3334 - 3333 = +3333,
Rohan -3333 + 3333 = 0, and Meera -3333.

In parallel, the service fetches the members' names. It then lists every current member in
the group's own order, giving a net of 0 to anyone with no entries.

**Why the nets always sum to zero.** Every expense and every settlement contributes entries
that cancel out, so the sum over everyone is zero by construction. `balanceService.test.js`
checks this over generated histories. It also compares each net against a plain recomputation
in JavaScript, so a mistake in the pipeline cannot hide behind a total that still balances.

**Why an aggregation and not a loop in Node.** A loop would ship every expense and settlement
the group ever had to the API server on every balance read, so the cost of a read would grow
with the group's history. The pipeline does the arithmetic inside MongoDB, next to the data,
and returns one small row per person. It also avoids a second round trip for settlements. The
cost is readability, which is why each stage is described here.

## Debt simplification

`simplifyDebts` in `server/src/services/settlementService.js` turns the nets into a payment
plan:

1. Take the person owed the most and the person who owes the most.
2. Have the debtor pay the creditor `min(debt, credit)`.
3. Remove whoever that settles, and repeat.

Every payment settles at least one person, and the last payment settles two. So `n` people
with a non-zero balance need at most `n - 1` payments. Each round scans the remaining people
once, so building the plan is O(n²). Ties go to the lower user id, so the same balances always
give the same plan.

This is a heuristic, not a guaranteed minimum. The fewest payments possible is `n` minus the
largest number of disjoint groups whose nets each sum to zero, because each such group can
settle internally. Finding that partition contains the subset-sum problem, so it is NP-hard.
Greedy is optimal in common cases but not all of them:

- For nets +8, +6, -6, -5 and -3, greedy makes four payments.
- Three would do: -6 pays +6, then -5 and -3 pay +8.

`settlementService.test.js` checks this counterexample. It also checks, over 100 generated
balance sets, that every plan zeroes every net with at most `n - 1` payments.

`simplifyDebts` refuses nets that do not sum to zero instead of producing a plan that cannot
balance.

## Recording a settlement

`POST /api/groups/:groupId/settlements` takes the same route chain as an expense, then calls
`recordSettlement`:

1. It checks that both people are members.
2. It inserts the settlement. The body carries an `idempotencyKey` that the client generates
   with `crypto.randomUUID()` and keeps until the payment succeeds, so a double click or a
   retry sends the same key.
3. The unique index `{ group: 1, idempotencyKey: 1 }` makes a second insert with that key fail
   with `E11000`.
4. `conflictOnDuplicateKey` (`server/src/utils/mongoErrors.js`) turns that failure into
   `409 CONFLICT`: "This payment has already been recorded."

There is no check before the insert, because two concurrent requests could both pass it. A
test sends two identical requests at once and gets one 201 and one 409.

## Authorization rules

| Action                                                                                  | Who may do it                                                                                         |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Read or write anything under `/api/groups/:groupId`                                     | A member of the group (`requireGroupMember`)                                                          |
| Add a member by email                                                                   | Any member. The person must already have an account                                                   |
| Remove someone                                                                          | The group's creator may remove anyone else; any member may leave; the creator cannot be removed (409) |
| Remove anyone whose net is not zero                                                     | Nobody: 409, with the amount owed in the message                                                      |
| Edit or delete an expense                                                               | Its `createdBy` or the group's `createdBy`; anyone else gets 403                                      |
| Change the amount, payer or split of, or delete, an expense naming someone who has left | Nobody: 409. Its description and date can still change                                                |

The last rule follows from the removal guard. A former member's balance must stay zero, and
nobody can settle with someone outside the group.
