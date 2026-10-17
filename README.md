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
