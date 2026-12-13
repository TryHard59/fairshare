# AI usage log

This log records how the Code0 (CodeZero) VS Code extension was used while building FairShare.
Each entry corresponds to one checkpoint in the build and was written up from the session
itself. Where a session led to a change in the code, the entry cites the commit.

## 1. Auditing authentication and session handling with the Security Reviewer (Checkpoint A)

### Task

Check the authentication and session handling before submitting.

### What I asked Code0

Switched the agent to Security Reviewer and asked: "Is my login and session handling safe?"

### What it produced

One MEDIUM finding at 9/10 confidence: logout clears only the client cookie and does not revoke an
issued JWT, so a stolen token stays usable until its seven-day expiry. It listed what it checked and
found sound: bcrypt at cost 12 with a dummy hash for unknown accounts, generic login errors,
credential rate limiting, HS256-only verification, validated secret configuration, and httpOnly /
SameSite=Lax cookies that are Secure in production. It reported no false positives and noted
explicitly that the dummy bcrypt hash is not a leaked password. Overall risk: low to moderate.

### What I verified or corrected independently

I checked its three main claims rather than taking them on trust. authService.js does pin
algorithms: [TOKEN_ALGORITHM] with HS256 on verification, so algorithm confusion is genuinely
closed. sessionCookie.js does set httpOnly and sameSite 'lax', with secure only in production. And
the revocation gap was already in the README's Known limitations as "No refresh tokens" — so the
review confirmed a trade-off I had already documented rather than finding something new.

### Outcome

No code change. Implementing revocation means server-side sessions or a token blocklist, which is a
design change rather than a fix, and the limitation is already stated.

## 2. Finding and fixing a gap in the split logic with the Test Writer (Checkpoint B)

### Task

Check for gaps in the test suite before submitting.

### What I asked Code0

Switched the agent to Test Writer and asked which edge cases the tests missed across
expenseService.js, settlementService.js and shared/src/splits.js. Later in the session I asked
again, more plainly: "Any obvious gaps in my tests?"

### What it produced

The first run listed around twenty cases across the four modules. One was that findSplitIssues
throws a TypeError rather than a SplitError when the participant list is missing or not an array.
The second run repeated much of the same list, added that the client has no automated tests, and
reported the suite as strong at 137 passing tests and 98.96% statement coverage.

### What I verified or corrected independently

The TypeError was real: findSplitIssues read participants.length with no guard. But the impact I
expected did not hold. Posting splits as null, "x" and {} to the running API all returned 400
VALIDATION_FAILED, because the route schema rejects them before the function runs, and the client
form always builds an array, so the live preview cannot pass a non-array either. It was a latent gap
in a shared function, not a reachable 500, and the commit message says so. Of the rest, several were
already covered: splits.test.js already asserts on a fractional EXACT share of 1100.5, which the
second run claimed was untested, and by then it was also re-reporting the null-participant case that
had already been fixed. Others — NaN values and duplicate user ids reaching simplifyDebts — guard
against inputs that cannot occur, because balances come from the aggregation pipeline rather than
from a request. Its point that the client has no automated tests was already in Known limitations.
Two suggestions were genuine and small: no test signs a valid token with no sub claim, and the
password-length test uses 80 bytes, so nothing covers the exact 72/73-byte bcrypt boundary.

### Outcome

Fixed in 03a73b0: a missing or non-array participant list now produces the same issue as an empty
one, and computeShares throws a SplitError instead of a TypeError. The new test was run against the
old code first and failed with the TypeError, confirming it catches the bug. The suite went from 136
to 137 tests. Nothing else was changed — the remaining suggestions were either already covered,
unreachable, or too marginal to act on, and the two genuine gaps are recorded as future work.

## 3. Checking the architecture document against the code with the Graph and Functions views (Checkpoint D)

### Task

Check that docs/architecture.md actually matches the code.

### What I asked Code0

Used the Graph and Functions views, and asked the chat: "How does an expense get created? Show me
the flow."

### What it produced

The Graph view drew the repository as three clusters — client, server and shared — with shared/src
as the only module both the client and server depend on, and the server layered routes → controllers
→ services → models. The Functions view traced the routes module: requests enter at index.js,
auth.js and groups.js, pass through app.js, then auth.js, rateLimit.js, validate.js,
requireGroupMember.js and params.js, before reaching the controllers.

### What I verified or corrected independently

Neither view on its own told the whole story. The Functions trace stopped at the controllers and
never reached services, models or the shared workspace, so it confirmed the middleware chain but not
the rest of the request. The Graph view was what showed shared/src being depended on from both
sides, which is the reason the project is a three-workspace monorepo at all. Taken together they
matched what docs/architecture.md describes, and I found nothing in the document that was out of
date.

### Outcome

No change to the architecture document. Both views were saved into docs/screenshots and added to the
README's Architecture section.

## 4. Reviewing the whole repository with the PR Reviewer (Checkpoint E)

### Task

Final review of the whole repository before submitting.

### What I asked Code0

Switched the agent to PR Reviewer and asked: "Is this ready to submit? Anything broken or missing
tests?"

### What it produced

A "not quite ready" verdict with two issues: a time-of-check-to-time-of-use race in member removal,
where the zero-balance check and the removal itself are separate writes; and a missing
docs/screenshots/balances-settle-up.png. It confirmed 137 tests passing at 98.96% statements, with
lint, build and npm audit clean and origin/main matching HEAD.

### What I verified or corrected independently

The race is real, and it was already in Known limitations as "Removal is not atomic with expense
writes". Closing it needs either a transaction, which would require a replica set I had deliberately
avoided since every write in this app is a single document, or a conditional update that cannot
express a balance computed by aggregation across other collections. So it is a design change, not a
fix, and I accepted it as a documented limitation. The screenshot finding was a false positive: it
had read CLAUDE.md, my own internal build specification, as though it were the client's brief, and I
had deliberately replaced that one combined image with two separate ones. Its most useful
observation was the one it listed last, that two Code0-generated images were still untracked.

### Outcome

Committed the untracked images and added them to the README. No code changes. The review confirmed
the build is green and that the one remaining gap is a known, documented trade-off.
