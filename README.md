# Hikers

Catalogue of hikes in Quebec.

## Frontend

The React + TypeScript app lives in `web/`. Requires [nvm](https://github.com/nvm-sh/nvm)
and pnpm. The Node version is pinned in `.nvmrc`.

```sh
nvm install     # install and use the Node version from .nvmrc
npm install -g pnpm@12
cd web
pnpm install
pnpm dev        # start the app locally
```

Other commands, from `web/`:

- `pnpm test`: run the tests.
- `pnpm typecheck`: check TypeScript types.
- `pnpm build`: build for production.
- `pnpm lint`: lint the code.

## CI

`.github/workflows/ci.yml` runs lint, typecheck, test and build on every
pull request and on push to `main`, in a single job named `ci`.

One-time setup, so a PR with a failing `ci` cannot be merged:

1. On GitHub, open **Settings → Rules → Rulesets → New ruleset → New branch ruleset**.
2. Name it (e.g. `main`), set **Enforcement status** to **Active**.
3. Under **Target branches**, add **Include default branch**.
4. Enable **Require status checks to pass**, then **Add checks** and select `ci`
   (the check appears once the workflow has run at least once).
5. Click **Create**.
