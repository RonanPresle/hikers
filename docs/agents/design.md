# Design source

The look of Hikers comes from the **Hikers** artifact on claude.ai: https://claude.ai/artifact/W5toRU5qu4sc7yz4gSd4DC (it replaced the standalone Claude Design project `6fbc9b35-…`).

- Screens: `project/Hikers.dc.html` (the Catalogue screen is the one labelled "Sentiers").
- Design system (**Organic**): `project/_ds/organic-4e66865c-a986-4f46-908c-451f426b9a40/`, with `styles.css` (tokens and component classes) and `readme.md` (usage rules).
- Read the latest version, even when an issue names an older one, and record the version you used in the PR body.
- Read these files with the Artifact tool's `read` action and its `path` / `paths` parameter. DesignSync is only for `/design-sync`.
- `web` holds a vendored copy of `styles.css`. Its header comment records the source version and sha256; a re-sync compares that hash with the artifact's file listing (`scope: "files"`).
