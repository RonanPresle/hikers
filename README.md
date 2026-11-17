# Hikers

Catalogue of hikes in Quebec.

## Setup

pnpm workspace with four packages: `web/` (frontend), `api/` (Lambda
handlers), `web-server/` (Lambda serving the frontend) and `infra/` (CDK).
Requires [nvm](https://github.com/nvm-sh/nvm) and pnpm. The Node version
is pinned in `.nvmrc`, the pnpm version in the root `package.json`.

```sh
nvm install     # install and use the Node version from .nvmrc
npm install -g pnpm@12
pnpm install    # from the root, installs all packages
```

Commands, from the root (run in every package):

- `pnpm test`: run the tests.
- `pnpm typecheck`: check TypeScript types.
- `pnpm build`: build for production.
- `pnpm lint`: lint the code.

Run a command in one package with `--filter`, e.g. `pnpm --filter api test`.
New packages are added to `pnpm-workspace.yaml`; they must not have their
own lockfile.

## Frontend

The React + TypeScript app lives in `web/`.

```sh
pnpm --filter web dev   # start the app locally
```

The app fetches its data from `/api`. In dev, Vite proxies `/api` to a
deployed stack: set its URL (the `AppUrl` stack output) in `web/.env.local`
(gitignored):

```sh
VITE_API_PROXY_TARGET=https://<api-id>.execute-api.ca-central-1.amazonaws.com
```

Without it, `/api` calls fail in dev.

## CI

`.github/workflows/ci.yml` runs lint, typecheck, test, build and infra synth on every
pull request, in a single job named `ci`. On `main`, CD reuses it (see
[Deploy to dev](#deploy-to-dev)).

One-time setup, so a PR with a failing `ci` cannot be merged:

1. On GitHub, open **Settings → Rules → Rulesets → New ruleset → New branch ruleset**.
2. Name it (e.g. `main`), set **Enforcement status** to **Active**.
3. Under **Target branches**, add **Include default branch**.
4. Enable **Require status checks to pass**, then **Add checks** and select `ci`
   (the check appears once the workflow has run at least once).
5. Click **Create**.

### GitHub OIDC access to AWS

CI assumes the role `dev-hikers-github-deploy` (output of the
`shared-github-deploy-roles` stack in `platform-infra`) via OIDC, without
long-lived keys. The role trusts only jobs in Environment `dev` on `main`.

One-time setup of the Environment:

1. On GitHub, open **Settings → Environments → New environment**, name it `dev`.
2. Under **Deployment branches and tags**, choose **Selected branches and
   tags** and add the branch `main`.
3. Under **Environment variables**, add (no secrets):
   - `AWS_DEPLOY_ROLE_ARN`: `arn:aws:iam::<ACCOUNT_ID>:role/dev-hikers-github-deploy`
   - `AWS_REGION`: `ca-central-1`

To check the access, run `.github/workflows/aws-oidc-check.yml` on `main`
(**Actions → AWS OIDC check → Run workflow**, or):

```sh
gh workflow run aws-oidc-check.yml --ref main
```

It runs `aws sts get-caller-identity` with the assumed role. On another
branch, GitHub rejects the job before it starts (Environment branch rule).
If the role cannot be assumed, the job logs its OIDC `sub` claim to compare
with the role's trust policy.

### Deploy to dev

`.github/workflows/cd.yml` runs on push to `main`: it reuses `ci.yml`, then
the `deploy-dev` job (Environment `dev`) builds `web/` and runs
`cdk deploy -c env=dev --require-approval never` with the OIDC role.
Deploys never overlap or get cancelled. The app URL (`AppUrl` stack output)
is the job output `app-url` and the `dev` Environment URL.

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
`config.json5` is shared (account ID, region), `config.<env>.json5` overrides
it per environment. Adding an environment means adding a `config.<env>.json5`
file and its name to `ENVIRONMENTS` in `infra/src/config.ts`. Resources are
named `<env>-hikers-<purpose>` and tagged `env` and `app`.

Build the frontend first (`pnpm --filter web build`): `cdk synth`, `diff`
and `deploy` bundle `web/dist` into the web Lambda.

Commands, from the root:

```sh
pnpm --filter infra cdk:synth                       # synth the dev env
pnpm --filter infra cdk:diff -c env=rpesandbox      # diff your sandbox env
pnpm --filter infra cdk:deploy -c env=rpesandbox    # deploy your sandbox env
```

`cdk:diff` and `cdk:deploy` require `AWS_PROFILE` exported and `aws sso login`, see
[AWS setup](#aws-setup).
