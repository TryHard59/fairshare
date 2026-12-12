# FairShare

A shared-expense tracker for flatmates and trip groups.

When a group shares costs, people lose track of who paid for what, and settling up turns into a
pile of small, error-prone payments. FairShare records each expense with a flexible split,
works out exactly what everyone is owed to the paise, and reduces the whole tangle to a short
list of payments that clears it.

The flow is: register, create a group, add members by email, log expenses with a split rule,
read the balances, press "Settle up" for a payment plan, record a payment, and watch the
balances update.

## Features

- **Accounts.** Register, sign in and sign out. The session is a JWT in an httpOnly cookie.
  Signed-out visitors are sent to the sign-in page and returned to where they were going.
- **Groups.** Create a group and add people by the email they registered with. The group's
  creator can remove other members and anyone can leave, but never while money is owed to or
  by them.
- **Expenses with three split rules.**
  - Equal: the remainder paise go to people in a fixed order.
  - Exact amounts: they must add up to the total to the paise.
  - Percentages: they must add up to exactly 100%.
- **Live split preview.** As you type, the add-expense form shows each person's exact share,
  using the same function the server uses to store it, and marks who received a remainder
  paise.
- **Editing and deleting.** The person who added an expense, or the group's creator, can edit
  or delete it. Deleting is a soft delete, so the record survives. The expense list is paged.
- **Balances.** Every member's net position, computed by one MongoDB aggregation.
- **Settle up.** A suggested payment plan with at most one payment fewer than the number of
  people with a balance. Each suggestion can be recorded in one click, or any payment can be
  entered by hand. Recorded payments are listed below. A double submission is recorded only
  once.
- **Careful failure handling.**
  - Every list has an empty state and every view has a loading state.
  - Server-side field errors appear next to the input they concern. Other failures appear
    as a toast.
  - A route-level error page handles crashes, and unknown paths get a 404 page.

## Tech stack

| Layer      | Choice                                                                    |
| ---------- | ------------------------------------------------------------------------- |
| Runtime    | Node.js 22 (22.22 or later), ES modules throughout, npm workspaces        |
| API        | Express 5.3, helmet 9, cors, cookie-parser, express-rate-limit 8, pino 10 |
| Database   | MongoDB 7 via Mongoose 9.13                                               |
| Auth       | jsonwebtoken 9 (HS256), bcryptjs 3 (cost 12)                              |
| Frontend   | React 19.3, React Router 8.5, TanStack Query 5, Vite 8.4                  |
| Validation | zod 4.6, with one set of schemas shared by client and server              |
| Styling    | Tailwind CSS 4.3 via `@tailwindcss/vite`                                  |
| Tests      | Vitest 5.1 with v8 coverage, Supertest 7, mongodb-memory-server 12        |
| Tooling    | ESLint 10 (flat config), Prettier 3, concurrently                         |

Exact versions and the reasoning behind them are in [docs/decisions.md](docs/decisions.md).

## Architecture

FairShare is three npm workspaces:

- `shared/` holds pure functions and zod schemas, imported by both sides.
- `server/` is the Express API over MongoDB.
- `client/` is a React single-page app.

The two rules a reviewer is most likely to probe live in `shared/`, so the client and server
cannot disagree about them:

- what a valid request is, in `schemas.js`;
- how an expense becomes per-person shares, in `computeShares` in `splits.js`.

Money is an integer number of paise everywhere, and percentages are integer basis points. A
value is converted from typed text exactly once, at the form boundary.

On the server:

- routes declare a middleware chain;
- middleware handles authentication, group membership, validation and errors;
- controllers only read validated input, call one service and send the response;
- services hold every business rule;
- models carry the schemas, the indexes and the JSON shape of every response.

Responses are `{ "data": ... }`, with `meta` when paged. Errors are always
`{ "error": { code, message, details?, requestId } }`, produced by one error handler.

### Request lifecycle: recording an expense

`POST /api/groups/:groupId/expenses`, from the browser to the database and back:

1. **Form.** The add-expense form keeps exactly what was typed. `toExpenseBody` converts rupees
   to paise and percentages to basis points, and the live preview runs `computeShares` on that
   body. On submit, the body is checked with the shared `createExpenseSchema`. If it fails,
   errors appear next to their inputs and nothing is sent.
2. **API client.** `apiClient.post` sends the body with the session cookie. In development the
   Vite dev server proxies `/api` to Express, so the cookie stays first-party.
3. **App middleware.** A request id is assigned and logged, then helmet, strict CORS, a 100kb
   JSON body limit and the cookie parser run.
4. **`requireAuth`.** Verifies the session JWT and loads the user. Otherwise: 401.
5. **`requireGroupMember`.** Loads the group and checks that the caller belongs to it. A
   malformed id is 400, an unknown group 404, and a non-member 403 that reveals nothing about
   the group.
6. **`validate`.** Parses the body with the same `createExpenseSchema`. Splits that miss the
   total by one paise, percentages that do not reach 100%, repeated people and bad amounts are
   400 `VALIDATION_FAILED`, with one `details` entry per problem.
7. **Controller.** `createExpense` passes the group, user and validated body to the service.
8. **Service.** `recordExpense` checks that the payer and every participant are members, then
   calls `computeShares`. Equal splits give the remainder to the lowest ids; percentage splits
   use the largest-remainder method. Either way, the shares add up to the total exactly.
9. **Model.** `Expense.create` checks the invariant once more at the storage boundary and
   stores the expense.
10. **Response.** `201 { data }`. Every model's `toJSON` maps `_id` to `id` and never includes a
    password hash.
11. **Cache.** The client refetches the expense list and drops the cached balances and
    suggested payments, which are now known to be wrong.

Any error thrown along the way goes straight to the single error handler. Express 5 forwards
rejections from async handlers, so no layer catches errors. A 500 is logged in full against
the request id, and the client gets only a generic message.

[docs/architecture.md](docs/architecture.md) traces this request in full, including the exit
point of every failure mode. It also annotates the balance aggregation stage by stage and
explains the debt simplification. [docs/decisions.md](docs/decisions.md) records the design
choices and their trade-offs.

### Balances and settling up

**Balances.** One aggregation pipeline per group turns every live expense and every settlement
into signed per-person entries and sums them per person:

```
net = paid for expenses + paid in settlements - shares of expenses - received in settlements
```

Every expense and settlement contributes entries that cancel out, so the nets of a group
always sum to zero.

**Settling up.** The suggested plan comes from a greedy algorithm: the largest debtor pays the
largest creditor as much as settles one of them, and this repeats until everyone is at zero.
Each payment settles at least one person, so `n` people with a balance need at most `n - 1`
payments. Building the plan is O(n²).

**The plan is a heuristic, not a proven minimum.** Finding the fewest possible payments means
splitting the balances into as many separate zero-sum groups as possible, which is NP-hard. It
contains subset-sum. Greedy is optimal in the common cases but not all of them:

- For nets of +8, +6, -6, -5 and -3, greedy makes four payments.
- Three would do: -6 pays +6, then -5 and -3 pay +8.

Greedy is never worse than `n - 1` payments.

**Recording a payment.** Duplicate payments are refused by a client-generated idempotency key
and a unique index on `{ group, idempotencyKey }`. A replay fails on the index and is answered
409, with no check-then-insert race.

### Folder structure

```
.
├── package.json              workspace root: scripts only
├── docker-compose.yml        MongoDB 7 for local development
├── .env.example
├── eslint.config.js
├── vitest.config.js          one test run over shared and server, with coverage
├── docs/
│   ├── architecture.md       request lifecycle, aggregation pipeline, debt simplification
│   ├── decisions.md          design decisions and their trade-offs, versions used
│   ├── ai-usage.md
│   └── screenshots/
├── shared/src/
│   ├── money.js              paise and rupee conversion and formatting, integers only
│   ├── splits.js             computeShares and findSplitIssues
│   └── schemas.js            zod schemas for every request body
├── server/
│   ├── src/
│   │   ├── index.js          process entry: connect to MongoDB, listen, shut down cleanly
│   │   ├── app.js            Express app factory with no side effects, used by the tests
│   │   ├── config/           env.js (validated at boot), db.js
│   │   ├── models/           User, Group, Expense, Settlement, shared JSON transform
│   │   ├── validators/       shared body schemas plus URL id and pagination schemas
│   │   ├── middleware/       auth, requireGroupMember, validate, rateLimit, errorHandler
│   │   ├── controllers/      parse, call a service, respond
│   │   ├── services/         auth, group, expense, balance, settlement logic
│   │   ├── routes/           /api/health, /api/auth, /api/groups
│   │   ├── utils/            AppError, logger, session cookie, Mongo error mapping
│   │   └── scripts/seed.js   demo data
│   └── test/                 integration tests (Supertest) and service tests
└── client/src/
    ├── main.jsx, App.jsx     providers and routes
    ├── api/                  apiClient, query client, query keys, query and mutation hooks
    ├── context/              AuthContext
    ├── components/           tabs, forms, split preview, shared UI pieces
    ├── pages/                login, register, groups, group, 404, route error page
    └── lib/                  form submission, the expense form boundary, dates, toasts
```

## Setup and installation

You need:

- **Node.js 22.22 or later**, with the npm that ships with it. `npm install` refuses older
  versions, because React Router 8 requires 22.22.
- **Docker**, to run MongoDB locally. Alternatively, any MongoDB 7 instance, such as a free
  MongoDB Atlas cluster, with `MONGODB_URI` pointed at it.

On a clean clone:

```sh
git clone https://github.com/TryHard59/fairshare.git
cd fairshare
npm install
cp .env.example .env            # PowerShell: Copy-Item .env.example .env
```

Then generate a session secret and paste it in as `JWT_SECRET` in `.env`:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The server validates its environment at boot. It refuses to start if a variable is missing or
malformed, if `JWT_SECRET` is still the placeholder, or if `JWT_SECRET` is shorter than 32
characters.

| Variable        | Example                               | Purpose                                            |
| --------------- | ------------------------------------- | -------------------------------------------------- |
| `NODE_ENV`      | `development`                         | `development`, `test` or `production`              |
| `PORT`          | `4000`                                | API port. The Vite dev server proxies `/api` to it |
| `MONGODB_URI`   | `mongodb://localhost:27017/fairshare` | MongoDB connection string                          |
| `CLIENT_ORIGIN` | `http://localhost:5173`               | The one origin CORS admits                         |
| `JWT_SECRET`    | 64 hex characters                     | Signs session tokens                               |

## How to run

### Database (Docker)

```sh
docker compose up -d
```

This starts MongoDB 7 on `localhost:27017`, with its data in a named volume.
`docker compose down` stops it; add `-v` to discard the data as well.

### Demo data

```sh
npm run seed
```

**This drops the database named in `MONGODB_URI`**, then creates four people, two groups,
twelve expenses covering every split type, and one recorded payment. It refuses to run when
`NODE_ENV` is `production`. Every demo account uses the password `fairshare-demo`:

| Email               | Groups                      |
| ------------------- | --------------------------- |
| `asha@example.com`  | Flat 4B (creator), Goa trip |
| `rohan@example.com` | Flat 4B, Goa trip (creator) |
| `meera@example.com` | Flat 4B                     |
| `kabir@example.com` | Goa trip                    |

### Development

```sh
npm run dev
```

Open <http://localhost:5173>. This starts the API on `PORT`, restarting it on changes, and the
Vite dev server, which proxies `/api` to it. `npm run dev:server` and `npm run dev:client`
start either half alone.

### Tests

```sh
npm test
```

No MongoDB is needed. The integration tests start an in-memory MongoDB 7.0.50 through
`mongodb-memory-server`. The first run downloads that binary and caches it, so it needs an
internet connection and is slower. `npm run test:watch` reruns tests as files change.

The suite has **136 tests in 14 files**:

- Unit tests over `shared/` and the services:
  - the split sum invariant for every split type, including hundreds of generated cases;
  - basis points that do not reach 10000;
  - balance nets summing to zero over generated histories;
  - debt plans zeroing every net in at most `n - 1` payments.
- Supertest integration tests over the HTTP API:
  - register, login, `/me` and logout;
  - every error status the API defines: 400, 401, 403, 404, 409, 413, 429 and 500;
  - one-paise split mismatches;
  - replayed and concurrent idempotency keys;
  - the three-person happy path from expenses to a settled group;
  - the member-removal guard.

Generated cases run inside one named test each, so the count reflects distinct claims, not
generated inputs.

**Coverage** is measured over `shared/src` and `server/src/services` only, which is the business
logic. It is not whole-repository coverage. On the last run it was:

| Measure    | Covered    | Percent |
| ---------- | ---------- | ------- |
| Statements | 287 of 290 | 98.96%  |
| Branches   | 115 of 120 | 95.83%  |
| Functions  | 96 of 96   | 100%    |
| Lines      | 267 of 270 | 98.88%  |

The integration tests also exercise the routes, middleware, controllers and models, but those
directories are not part of the measured figure. The client has no automated tests; it was
verified by a manual pass over every flow in a browser.

### Lint, format and build

```sh
npm run lint      # ESLint over the whole repository; fails on any warning
npm run format    # Prettier
npm run build     # production bundle of the client in client/dist
```

To run the API without file watching, use `npm start --workspace server`. The repository
contains no production hosting setup; see the limitations below.

## Known limitations

- **Debt simplification is a heuristic.** The greedy plan uses at most `n - 1` payments, but is
  not always the fewest possible. See above.
- **Single currency.** Everything is in rupees (INR), with no currency conversion.
- **No refresh tokens.** A session is a seven-day JWT. Signing out clears the cookie, but the
  server cannot revoke a token that was copied before then.
- **Settlements are group-level.** A payment reduces a balance; it cannot be recorded against
  a specific expense.
- **No email delivery.** Adding a member requires that they already have an account.
- **No real-time updates.** Another member's changes appear when the app next refetches, for
  example after your own change or when the window regains focus.
- **Deleted expenses are never purged,** and there is no screen to view or restore them.
- **Expenses that name a former member are partly frozen.** A member can only leave with a zero
  balance, and nobody can settle with someone outside the group. So such an expense can still
  be renamed or redated, but its amount, payer and split cannot change and it cannot be
  deleted. Re-adding the person lifts this. Found during the manual pass.
- **Removal is not atomic with expense writes.** Removing a member checks their balance, then
  updates the group. No multi-document transactions are used, so an expense recorded in that
  instant could leave a former member with a balance.
- **Concurrent edits to one expense are last-write-wins.** There is no version check.
- **A stale destination after a session expires.** Signing in again returns to the page that
  was open. If a different person signs in on that browser, they land on a group they may not
  belong to and see a "not a member" message. Signing out explicitly does not have this
  problem.
- **No production hosting setup.** The client calls the API at the relative path `/api`, and
  the session cookie is `SameSite=Lax`. In production the built client and the API must be
  served from one origin, for example behind a reverse proxy. The repository includes no such
  configuration.
- **The auth rate limiter keeps its counts in memory.** It resets on restart and is not shared
  between multiple server processes.

## Screenshots

These were taken during a session with the demo data, after some expenses had been added and
changed, so the figures differ from those of a fresh `npm run seed`.

Signing in with a demo account:

![Sign-in page](docs/screenshots/sign-in.png)

The groups list, with the form for creating a group:

![Groups list](docs/screenshots/groups-list.png)

A group's expenses, covering all three split rules. Edit and Delete appear only on the expenses
the signed-in person may change:

![Group expenses](docs/screenshots/group-expenses.png)

Adding an expense of ₹1,000 split equally three ways. The live preview gives the leftover paise
to one person, so the shares add up to exactly ₹1,000.00:

![Add-expense form with live split preview](docs/screenshots/add-expense-split-preview.png)

The same group's balances: who is owed and who owes. The amounts cancel out exactly:

![Balances](docs/screenshots/balances.png)

Settle up: the suggested payments that clear every balance, each recordable in one click, and a
form for recording any other payment:

![Settle up](docs/screenshots/settle-up.png)

## AI development experience

_To be written by the repository owner._

## Specific tasks where Code0 was used

_To be written by the repository owner; see [docs/ai-usage.md](docs/ai-usage.md)._
