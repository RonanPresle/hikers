# Hikers

Catalogue of hikes in Quebec.

## Setup

pnpm workspace with five packages: `web/` (frontend), `api/` (Lambda
handlers), `web-server/` (Lambda serving the frontend), `infra/` (CDK) and
`e2e/` (Playwright end-to-end tests).
Requires [nvm](https://github.com/nvm-sh/nvm) and pnpm. The Node version
is pinned in `.nvmrc`, the pnpm version in the root `package.json`.

```sh
nvm install     # install and use the Node version from .nvmrc
npm install -g pnpm@12
pnpm install    # from the root, installs all packages
```

Commands, from the root:

- `pnpm test`: run the unit tests (all packages except `e2e/`).
- `pnpm test:e2e`: run the Playwright end-to-end tests (requires `BASE_URL`, see
  [E2E](#e2e)).
- `pnpm test:all`: run unit tests then end-to-end tests.
- `pnpm typecheck`: check TypeScript types in every package.
- `pnpm build`: build for production in every package.
- `pnpm lint`: lint the code in every package.
- `pnpm seed <table>`: load the seed dataset into a table (see [Seed data](#seed-data)).

Run a command in one package with `--filter`, e.g. `pnpm --filter api test`.
New packages are added to `pnpm-workspace.yaml`; they must not have their
own lockfile.

## Frontend

The React + TypeScript app lives in `web/`.

```sh
pnpm --filter web dev   # start the app locally
```

The app fetches its auth config from `/auth-config.json` and its data from
`/api`. In dev, Vite proxies `/api` and `/auth-config.json` to a deployed
stack so local dev signs in against that stack's Cognito client: set its URL
(the `AppUrl` stack output) in `web/.env.local` (gitignored):

```sh
VITE_API_PROXY_TARGET=https://<api-id>.execute-api.ca-central-1.amazonaws.com
```

Without it, auth config loading and `/api` calls fail in dev.

## Seed data

`pnpm seed <table>` loads a small dataset of Parks and Trails
(`api/src/seed/fixture.ts`) into the named DynamoDB table, for example
`dev-hikers-data` or the sandbox table of `sb-rpe-hikers`. Run it from the
root. It uses the caller's AWS credentials and region (`AWS_PROFILE`,
`AWS_REGION`, ...), so the caller needs write access to the table.

The fixture items have fixed ids and are upserted by key, with their name
locks. Running the command twice leaves the same items, and items that are not
in the fixture are never read or changed. If the table already holds a Park or
Trail with the same name under another id, the command stops with an error.
The platform-infra cutover script calls this command (`CUTOVER_SEED_CMD`).

## CI

`.github/workflows/ci.yml` calls `rpsi-common` CI (`.github/actions/ci`:
lint, typecheck, test, build and infra synth) and `cdk-diff` (posts a sticky
PR comment using `dev-hikers-github-diff`) on every pull request.

One-time setup, so a PR with a failing `ci` cannot be merged:

1. On GitHub, open **Settings → Rules → Rulesets → New ruleset → New branch ruleset**.
2. Name it (e.g. `main`), set **Enforcement status** to **Active**.
3. Under **Target branches**, add **Include default branch**.
4. Enable **Require status checks to pass**, then **Add checks** and select `ci`
   (the check appears once the workflow has run at least once).
5. Click **Create**.

### GitHub OIDC access to AWS

Workflows assume `dev-hikers-github-diff` and `dev-hikers-github-deploy`
(managed in `platform-infra`) via OIDC, without long-lived keys. Both roles
trust only `rpsi-common` workflows via the repository's customized OIDC `sub`
claim (`job_workflow_ref`); deploy also requires Environment `dev`.

One-time setup of the Environment:

1. On GitHub, open **Settings → Environments → New environment**, name it `dev`.
2. Under **Deployment branches and tags**, choose **Selected branches and
   tags** and add the branch `main`.
3. Under **Environment secrets**, add `E2E_USER_EMAIL` (`<e2e-user-email>`)
   and `E2E_USER_PASSWORD` (`<e2e-user-password>`) for the post-deploy E2E
   user.

### Deploy to dev

`.github/workflows/cd.yml` calls `rpsi-common` CD on push to `main`: it builds
once (`.github/actions/ci` and `.github/actions/build`, uploading
`infra/cdk.out`), writes `cdk diff` to the run summary, then deploys that
exact artifact (`.github/actions/deploy`) to Environment `dev`. After deploy
succeeds, `e2e-dev` runs in Environment `dev` using the `E2E_USER_EMAIL` and
`E2E_USER_PASSWORD` secrets against the deployed `AppUrl` and uploads the
Playwright report on failure, without traces and with secrets redacted. Runs queue in trigger order and are
never cancelled.

### Preview environments

Every push to a PR deploys `pr-<n>-hikers` and runs the same E2E steps
(`.github/actions/e2e`) on it, in the check `preview e2e`. The stack is deleted
when the PR closes, and a daily sweep removes leftovers. The workflows call
`rpsi-common` and use the roles `preview-hikers-*` (managed in
`platform-infra`). See [`docs/agents/e2e-preview.md`](docs/agents/e2e-preview.md).

One-time setup: a GitHub Environment named `preview`, with no branch
restriction, holding the `E2E_USER_EMAIL` and `E2E_USER_PASSWORD` secrets of a
user of the preview Cognito pool.

## AWS setup

All environments (dev, sandboxes, prod later) share a single AWS account in
`ca-central-1`. This setup is manual and done once per account. Replace
`<ACCOUNT_ID>` with the 12-digit account ID committed in
`infra/config/config.json5`.

Requires the [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html).

### 1. Secure the root user

1. Sign in as root, open **IAM → Security credentials**.
2. Assign an **MFA device** to root.
3. Make sure root has **no access keys** (delete any).
4. From now on, don't use root for daily work.

### 2. Enable IAM Identity Center (SSO)

1. Open **AWS Organizations** and click **Create an organization**. Don't
   create any member account: Organizations is only needed for Identity Center.
2. Switch the console region to **Canada (Central) ca-central-1**, open
   **IAM Identity Center** and click **Enable**.
3. **Users → Add user**: create your user and accept the email invitation
   (set a password and MFA).
4. **Permission sets → Create permission set → Predefined →
   AdministratorAccess**, session duration **8 hours**.
5. **AWS accounts**: select the account, **Assign users or groups**, pick your
   user and the `AdministratorAccess` permission set.
6. On the Identity Center **Dashboard**, copy the **AWS access portal URL**.

### 3. Configure the AWS CLI

```sh
aws configure sso --profile <aws-profile>
# SSO session name: <sso-session>
# SSO start URL: <AWS access portal URL>
# SSO region: ca-central-1
# Registration scopes: sso:account:access (default)
# Then pick the account and AdministratorAccess role,
# default region: ca-central-1, output: json
export AWS_PROFILE=<aws-profile>
aws sso login
aws sts get-caller-identity   # must show your SSO role
```

Name the profile and session after the account, not the project (e.g.
`<alias>-admin` / `<alias>`): other projects in the same account reuse them.
All AWS commands in this README assume `AWS_PROFILE=<aws-profile>` is
exported. Run `aws sso login` again when the session expires.

### 4. Budget alert

1. Open **Billing and Cost Management → Budgets → Create budget**.
2. Choose **Customize (advanced) → Cost budget**, period **Monthly**,
   recurring, fixed amount **$10**.
3. Add two alert thresholds, each sending an email to you:
   - **80%** of budgeted amount, trigger **Actual**.
   - **100%** of budgeted amount, trigger **Forecasted**.
4. Create the budget.

### 5. Bootstrap CDK

Once per account and region, shared by all environments:

```sh
npx aws-cdk@latest bootstrap aws://<ACCOUNT_ID>/ca-central-1
```

It creates the `CDKToolkit` CloudFormation stack.

## API

The Lambda handlers (TypeScript) live in `api/`. Install and commands: see
[Setup](#setup).

## Web server

The Lambda that serves the built frontend (`web/dist`) through the HTTP API
lives in `web-server/`. CloudFront is not available on our AWS accounts.

## Infra

The CDK app (TypeScript) lives in `infra/`. Config is in `infra/config/`:
`config.json5` is shared (account ID, region). The env name (`-c env=<env>`)
is parsed into a privilege tier, and each tier has its own override file:

| Env | Tier | Stack | Override file |
| --- | --- | --- | --- |
| `dev` (no dash) | CD (1a), chain `dev-hikers-*` | `dev-hikers` | `config.dev.json5` |
| `sb-<user>` (`^sb-[a-z0-9]{1,8}$`) | sandbox (1b), chain `sandbox-hikers-*` | `sb-<user>-hikers` | `config.sandbox.json5`, shared by every sandbox |
| `pr-<number>` | preview (2), chain `preview-hikers-*` | `pr-<number>-hikers` | `config.preview.json5` |

Anything else is rejected. The tier sets the stack name, the synthesizer (chain
roles, asset bucket and `hikers/` prefix, no lookup role), the path
(`/<tier>/hikers/<env>/`) and boundary of the roles the stack creates, and the
retention: in a sandbox or a preview, tables and log groups are `DESTROY` and
nothing is deletion protected. See `infra/src/tier.ts`. Resources are named
`<env>-hikers-<purpose>` and tagged `env` and `app`.

Build the frontend first (`pnpm --filter web build`): `cdk synth`, `diff`
and `deploy` bundle `web/dist` into the web Lambda.

Commands, from the root:

```sh
pnpm --filter infra cdk:synth                       # synth the dev env
```

### Deploy a sandbox

Sign in with the admin SSO session (`aws sso login`, `AWS_PROFILE` exported, see
[AWS setup](#aws-setup)), then from `infra/`:

```sh
pnpm exec cdk diff -c env=sb-<user>
pnpm exec cdk deploy sb-<user>-hikers -c env=sb-<user>
pnpm exec cdk destroy sb-<user>-hikers -c env=sb-<user>
```

`<user>` is 1 to 8 lowercase letters or digits, for example `sb-rpe`. The
deploy goes through the sandbox chain and publishes to the sandbox asset bucket.


## E2E

The Playwright tests (TypeScript, Chromium) live in `e2e/` and run against a
deployed stage (for example your sandbox `sb-<user>`).

One-time browser install (add `--with-deps` on Linux for OS libraries):

```sh
pnpm --filter e2e exec playwright install chromium
```

Set the deployed `AppUrl` stack output for your sandbox and the test user
credentials in `e2e/.env.local` (gitignored):

```sh
BASE_URL=https://<api-id>.execute-api.ca-central-1.amazonaws.com
E2E_USER_EMAIL=<e2e-user-email>
E2E_USER_PASSWORD=<e2e-user-password>
```

Then run from the root (or pass the variables inline):

```sh
pnpm test:e2e
# or
BASE_URL=https://<api-id>.execute-api.ca-central-1.amazonaws.com \
  E2E_USER_EMAIL=<e2e-user-email> \
  E2E_USER_PASSWORD=<e2e-user-password> \
  pnpm --filter e2e test
```
