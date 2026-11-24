# CLAUDE.md

Instructions for working in this repository. Follow these exactly.

> - All project content — code, comments, docs, notes, commit messages — is written in **English**.
> - The add-on name is spelled **FindNow**. The build artifact is `FindNow-<version>.xpi`.

## Project overview

FindNow Thunderbird add-on (Manifest V3, Thunderbird 140 ESR – 153.*). Saves the
displayed email as an `.eml` file into a folder in the file system, so FindNow
can index it. File-system access (directory picker, path checks, writing the
file) goes through the privileged Experiment API `findnow`
(`src/chrome/api/findnow/`).

## Commands

```bash
npm install                             # dependencies (mozilla-webext-types via file:../)
npx grunt                               # build → dist/ (unpacked) + built/FindNow-<version>.xpi
npm run typecheck                       # tsc --noEmit -p src/tsconfig.json
npm run lint:addon                      # addons-linter on dist/ (Firefox linter: Thunderbird APIs show as UNSUPPORTED_API)
docker compose up                       # Thunderbird ESR (noVNC at http://127.0.0.1:8080)
./redeploy.sh                           # build + install permanently into the dev container + restart
```

## Layout (short)

- `src/chrome/background.ts` — MV3 event page: message display button → save the email (directly or via the subject dialog). Register listeners synchronously at top level; keep no in-memory state.
- `src/chrome/content/inc/Mail/` — `MailV3` (typed MV3 wrappers: `getDisplayedMessages`, `getRaw` as binary string, `delete` options, `specialUse`), `EmlSaver` (shared save flow).
- `src/chrome/api/findnow/` — Experiment API (`schema.json` in `assets/`, `implementation.ts`): directory picker, `existPath`, `saveTo`.
- `src/chrome/content/ui/editsubject.ts` — popup to edit the file name/subject before saving; gets the message ID from `?messageId=`.
- `src/chrome/content/ui/options.ts` — settings page.
- `src/chrome/content/inc/` — settings, subject builder, utilities.
- `assets/` — static add-on files (`manifest.json`, `_locales`, UI, experiment schema), copied to `dist/`.

## Conventions

- `mozilla-webext-types` still describes the MV2 API; declare MV3 signatures locally (see `MailV3`) instead of relying on the MV2 types.
- TypeScript; keep the Experiment API as small as possible — use a built-in
  WebExtension API whenever one exists (ATN review policy).
- The XPI is built reproducibly (fixed timestamps/permissions, `package-lock.json`
  committed), so the same source always yields a byte-identical XPI.
- Keep `version` in `assets/manifest.json` and the README badge in sync; record
  user-visible changes in `CHANGELOG.md`.
- Run the type-check before commits; commit/push only when the user explicitly asks.
