# Coding standards

These are the rules to keep in mind when writing or reviewing code in this repo. Each rule gives the essence and, where it helps, an example from this codebase.

If a rule can be checked mechanically, it belongs in oxlint or CI as well as here. This file is for rules that need judgement. The shared oxlint rules live in `.oxlintrc.standards.json`, which every package's `.oxlintrc.json` extends. `pnpm lint` runs them with type information (`oxlint --type-aware`, through `oxlint-tsgolint`), which checks 2.1, 3.1 and 3.3.

## 1. Types

### 1.1 Every `any` is a leak

- Give a known shape a named type. Give an unknown shape `unknown`, then narrow it.
- A type assertion (`as T`, `<T>x`, `x!`) is a hidden `any`: it silences the compiler without checking anything. Narrow instead. `as const` and `satisfies` are fine.
- No `@ts-ignore` or `@ts-expect-error` in production code.
- In tests, a cast to build a partial fake of a third-party type (for example `{ send } as unknown as DynamoClient`) is tolerated. Prefer a typed factory when one exists.

### 1.2 Validate untrusted data once, at the edge

- Data from outside the program is `unknown` until it is validated. That includes request bodies, path parameters, DynamoDB items, `fetch` responses and environment variables.
- Parse it with a zod schema where it enters, and pass typed values inward. Inner code trusts its types and does not re-check them.
- Example: `res.Item as TrailItem` would trust whatever is stored in the table. `api/src/db/trails.ts` parses each item with `trailItemSchema` instead.

## 2. Control flow

### 2.1 A switch over a union names every member

- Give every member of the union its own `case`, even when several share a branch.
- Don't add a `default`. It silently absorbs members added later. Without one, TypeScript reports the member you forgot.

### 2.2 Functions stay simple

- Keep cyclomatic complexity at or below 15.
- Over the limit, extract helpers or move the decision into a lookup table. Don't silence the linter.

## 3. Errors and async

### 3.1 Throw `Error`s, not values

- Throw an `Error` or a subclass. A thrown string or plain object loses its stack trace and fails `instanceof Error`.
- Name expected domain failures with a subclass (`ParkNotFoundError`, `ParkConflictError`). Handlers map them to HTTP responses through `api/src/http/responses.ts`. Unexpected errors are rethrown, never swallowed.

### 3.2 API errors are codes, worded by the web

- The API answers with error codes, never with text. The web words every code in `web/src/i18n/fr.ts` (ADR 0002).
- Keep feedback as specific as the API's code allows. A change that shows a user less specific feedback than before is a regression, even if the text is now translated.

### 3.3 Every promise is awaited, handled, or marked `void`

- Await a promise, or `.catch` it where it is created.
- In a Lambda, the runtime can freeze as soon as the handler returns. Work that wasn't awaited may never finish, and its errors are lost.
- For intentional fire-and-forget (mostly in the browser), write `void promise`.
- Don't pass an async function where a void callback is expected, such as `forEach` or a React event handler, unless it handles its own errors.

## 4. Function signatures

- Be suspicious of optional parameters. Callers forget them, and the default is silently wrong for them.
- Prefer a required parameter. Correctness beats backward compatibility.

## 5. Module design

### 5.1 Deep modules

- Give a module a small interface and a rich implementation.
- Avoid shallow modules made of pass-through functions. Hide complexity inside instead of spreading it across callers.

### 5.2 Global APIs have one owner

- Access `process.env`, `fetch`, `Date`, `Math.random`, timers, `console` and `localStorage` in one place per concern, and inject them elsewhere.
- Example: `getTableName(env = process.env)` in `api/src/db/client.ts` is the only reader of the table name.
- Example: `internalError` in `api/src/http/responses.ts` is the API's only `console` caller. oxlint's `no-console` allows that file only.

### 5.3 Design for testability

1. Accept dependencies rather than creating them (for example, repositories take `RepoOptions` with an optional `client`).
2. Return results rather than producing side effects.
3. Keep the surface small.

## 6. Domain consistency

- When a change alters what an entity is (a new status or category, a renamed or newly required field), update every validation schema, filter, count and display that shows it.
- Drift between them produces results that are silently wrong.

## 7. Testing

- Test behaviour through public interfaces, not implementation details.
- Mock only at system boundaries: the AWS SDK, the network, time and randomness. Never mock your own modules. If that is hard, the interface needs redesigning.
- Every test must be able to fail for a plausible bug a user would see. If you can't name that bug, don't write the test.
- E2E tests create their own data and clean it up, even when they fail. Previews aren't seeded, so a test never relies on data that is already there.
- Never merge with `preview e2e` red or pending. Read its results only through `gh pr checks`, `gh run view --log-failed` and the report artifact (`docs/agents/e2e-preview.md`).
- A UI change updates `e2e/tests` for every role, accessible name, label or route it changes, in the same PR.
