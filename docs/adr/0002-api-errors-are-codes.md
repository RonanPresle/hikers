# API errors are codes, the web words them

The UI is French only, and its copy belongs to the web. So an API error body carries no wording: `error` is a stable code (`park_name_taken`, `invalid_trail`…) and each refused field is an issue with its `path`, a `code` and the bound the wording needs (`min`, `max`, `inclusive`). For example: `{ "error": "invalid_trail", "issues": [{ "path": "lengthKm", "code": "too_small", "min": 0, "inclusive": false }] }`. The web holds the one French label per code in `web/src/i18n/fr.ts`, with a French fallback for a code it doesn't know.

## Considered Options

- **French messages in the API**: puts UI copy in the backend, and every wording change becomes an API change.
- **English messages translated by the web**: matching on English sentences is brittle; zod's messages change between versions.
- **Generic French text for every refusal**: loses which rule each field broke.

## Consequences

- The codes are a contract: renaming one is a breaking change for the web. The API types them (`ErrorCode`, `ValidationIssue` in `api/src/http/responses.ts`) and maps zod's issues to them, so a zod upgrade doesn't leak into the body.
