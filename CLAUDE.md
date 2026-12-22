# CLAUDE.md

Instructions for working in this repository. Follow these exactly.

> - All project content — code, comments, docs, notes, commit messages — is written in **English**.
> - The add-on name is spelled **FindNow**. The build artifact is `FindNow-<version>.xpi`.

## Project overview

FindNow Thunderbird add-on (Manifest V3, Thunderbird 140 ESR – 153.*; `strict_max_version` is required for Experiment APIs). Saves the
displayed email as an `.eml` file into a folder in the file system, so FindNow
can index it. File-system access (directory picker, path checks, writing the
file) goes through the privileged Experiment API `findnow`
(`src/chrome/api/findnow/`).

## Commands

```bash
npm install                             # dependencies (mozilla-webext-types via file:../)
npx grunt                               # build → dist/ (unpacked) + built/FindNow-<version>.xpi, then webext-linter if WEBEXT_LINTER_PATH is set (skips the accepted experiment-not-allowed)
npm run typecheck                       # tsc --noEmit -p src/tsconfig.json
npx eslint -c src/.eslintrc.json 'src/**/*.ts'  # code style
npm run lint:addon                      # addons-linter on dist/ (Firefox linter: Thunderbird APIs show as UNSUPPORTED_API)
npm run lint:webext                     # build + Thunderbird webext-linter on the XPI (needs WEBEXT_LINTER_PATH); run before every release
docker compose up                       # Thunderbird ESR (noVNC at http://127.0.0.1:8080)
./redeploy.sh                           # build + install permanently into the dev container + restart
npm run test:smoke                      # save flow in headless Thunderbird (Docker), KEEP=1 keeps the temp dir
```

## Layout (short)

- `src/chrome/background.ts` — MV3 event page: message display button and message list context menu (`menus`, created in `runtime.onInstalled`) → save the emails, or open the save dialog (`?messageIds=1,2,3`) when the subject may be edited or several default directories exist. Also the FindNow space (`ensureSpace()`, always pointing at the fixed launcher page), auto-login on FindNow tabs (`tabs.onUpdated`/`onActivated`) and the favicon content script for the configured origin. Register listeners synchronously at top level; keep no in-memory state.
- `src/chrome/content/inc/` — plain functions, no static-only classes:
  - `Settings.ts` — `FindnowOptions`, `loadSettings()` (merged with defaults), `updateSettings(changes)`, `defaultDirectories()` (`export_eml_dir` holds one directory per line).
  - `Mail.ts` — MV3 message API wrappers (`getDisplayedMessages`, `getAllMessages` for paginated lists, `getRaw` as binary string, `delete` options, `specialUse`).
  - `Filename.ts` — `buildFilename()`, `formatDate()`, `sanitizeFilename()`, `joinPath()`.
  - `SaveEml.ts` — `pickSaveFolder()`, `preselectedDirectory()`, `uniqueEmlPath()` (never overwrites, appends " (2)"), `saveMessagesAsEml()` (the shared save flow, one picker for all messages, counter for a common name).
  - `Translation.ts` — `translatePage()` for `data-i18n` attributes.
  - `FindnowWeb.ts` — web interface: `launcherTarget()`, https/origin checks, `apiUrl()`, sign-in API `isLoggedIn()` / `login()` (`backend/main/Init`, `backend/main/Login` like projektXD, but the login body is `{user: {name, password}}`).
- `src/chrome/content/ui/launcher.ts` — target of the FindNow space: redirects to the configured https URL, otherwise to the settings page (`?unconfigured=1`). The space URL never changes, since updating it navigates the space's open tab.
- `src/chrome/content/scripts/favicon.ts` — content script that puts the add-on icon on the FindNow tab (the web interface sets an empty favicon).
- `src/chrome/content/ui/savedialog.ts` — save dialog for one or several emails: choose one of several default directories and/or edit the (common) name before saving.
- `src/chrome/content/ui/options.ts` — settings page, driven by the `CHECKBOXES` / `TEXT_INPUTS` tables; `initWeb()` handles the web interface card (URL, host access via `permissions.request` inside the user gesture, credentials, auto-login, URL change dialog).
- `src/chrome/api/findnow/` — Experiment API (`implementation.ts`, `IFindnow.d.ts`; schema in `assets/chrome/api/findnow/schema.json`): `showDirectoryPicker`, `existPath`, `saveTo`, `setFullscreenPages` (registers the `FindnowFullscreen` JSWindowActor pair `FullscreenParent.ts` / `FullscreenChild.ts` for the instance patterns, served from a `chrome://findnow/` package and built as `.sys.mjs` ES modules; Thunderbird itself ignores `requestFullscreen()` of web content, #51). `WebTabs.ts` `refreshFullscreen()` is called on install/start and when the settings page changes the URL.
- `src/test/smoke.ts` + `test/` — smoke test: replaces the background script in a test build (`test/smoke-test.sh`, `test/webpack.smoke.js`, `test/fixtures/`).
- `tools/webext-lint-gate.sh` — webext-linter gate for `npm run lint:webext` (copy of the projektXD gate: exit 1 on errors, 2 on tool failure).
- `src/chrome/globals.d.ts` — global `browser` type (WebExtension API + `browser.findnow`).
- Icons: source `doc/images/findnow-icon.svg` → `doc/images/build-icons.sh` renders the committed `assets/chrome/content/images/findnow-<size>.png`; the message button uses `findnow-action.svg` (mid grey: Thunderbird ignores `theme_icons`/`context-fill` for this button).
- `assets/` — static add-on files (`manifest.json`, `_locales`, UI, experiment schema), copied to `dist/`.

## Conventions

- `mozilla-webext-types` still describes the MV2 API; declare MV3 signatures locally (see `Mail.ts`) instead of relying on the MV2 types.
- Prefer small exported functions over classes with only static members; keep ESLint clean (`npx eslint -c src/.eslintrc.json 'src/**/*.ts'`).
- TypeScript; keep the Experiment API as small as possible — use a built-in
  WebExtension API whenever one exists (ATN review policy).
- The XPI is built reproducibly (fixed timestamps/permissions, `package-lock.json`
  committed), so the same source always yields a byte-identical XPI.
- Keep `version` in `assets/manifest.json` and the README badge in sync; record
  user-visible changes in `CHANGELOG.md`.
- Run the type-check before commits; commit/push only when the user explicitly asks.
