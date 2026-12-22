# Changelog

All notable changes to the FindNow Thunderbird add-on are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/).
Older versions: see the
[version history on addons.thunderbird.net](https://addons.thunderbird.net/addon/findnow/versions/).

## [5.0.5] — 2026-12-22

Requirements: Thunderbird **140 ESR – 153.\*** · Manifest V3

### Fixed

- **Fullscreen in the FindNow tab** (issue 51). The web interface can show
  elements in fullscreen (e.g. an email), but Thunderbird ignores the
  fullscreen requests of web pages. The add-on now handles them for the
  configured FindNow address only: the Thunderbird window goes fullscreen and
  hides its tab bar, spaces toolbar and address bar; Escape or the page's
  button leaves fullscreen again.

## [5.0.4] — 2026-12-17

Requirements: Thunderbird **140 ESR – 153.\*** · Manifest V3

### Changed

- **`strict_max_version` is back (153.\*).** The upload to addons.thunderbird.net
  rejects add-ons with an Experiment API that set no upper version limit
  (issue 48), so the change from 5.0.3 is reverted.

### Build

- The build's webext-linter check no longer skips
  `experiment-missing-strict-max-version`.

## [5.0.3] — 2026-12-16

Requirements: Thunderbird **140 ESR or newer** · Manifest V3

### Added

- **Privacy notes on the settings page.** The "General" tab explains that
  stored emails only go into the chosen folder and are never sent to a server
  (and that there is no telemetry). The "FindNow tab" tab explains what is sent
  to the web interface: only the credentials for automatic sign-in, only to the
  configured https address, which is shown there.

### Changed

- **No upper Thunderbird version limit any more.** The manifest no longer sets
  `strict_max_version`, so FindNow stays installable when Thunderbird is
  updated beyond 153.

### Build

- The build's webext-linter check also skips the resulting
  `experiment-missing-strict-max-version` finding; `npm run lint:webext` still
  reports it.

## [5.0.2] — 2026-12-10

Requirements: Thunderbird **140 ESR – 153.\*** · Manifest V3

### Fixed

- **The FindNow tab icon can no longer freeze a tab.** If another add-on also
  sets the icon of the same page (e.g. an older projektXD add-on on the same
  host), FindNow leaves that icon alone instead of replacing it again and
  again. Before, the two add-ons could replace each other's icon endlessly, so
  the tab hung at full CPU load. Replacing the icon is also rate-limited.

### Build

- **The build checks the XPI with Thunderbird's webext-linter.** `npx grunt`
  runs it when `WEBEXT_LINTER_PATH` is set; any finding fails the build. The
  known `experiment-not-allowed` finding is skipped there, so all other checks
  still run.
- **Thunderbird's webext-linter before every release** (#46).
  `npm run lint:webext` builds the XPI and checks it against Thunderbird's API
  schemas and the ATN review policies
  ([webext-linter](https://github.com/thunderbird/webext-linter)), using the
  same gate script as the projektXD add-on.

## [5.0.1] — 2026-12-03

Requirements: Thunderbird **140 ESR – 153.\*** · Manifest V3

### Changed

- **Redesigned settings page.** Clearer layout with cards and switches, a
  "Saved" indicator and a button to show the password. The note on automatic
  sign-in (how username and password are stored and where they are sent) is
  now shown directly below the switch instead of only as a tooltip.

### Fixed

- The FindNow space in the spaces toolbar is updated correctly on Thunderbird
  153 (it is now addressed by its ID).
- Fewer "sendRemoveListener on closed conduit" messages in the error console
  after the background was suspended.

## [5.0] — 2026-12-03

Requirements: Thunderbird **140 ESR – 153.\*** · Manifest V3

### Changed

- **Manifest V3.** The add-on now uses Manifest V3 and requires Thunderbird
  **140 ESR or newer** (tested to load on 153 ESR). The background runs as a
  non-persistent event page and keeps no state in memory.
- The edit-subject dialog loads the message and the settings itself (the
  message ID is passed in the dialog URL), so it no longer depends on the
  background staying alive while the dialog is open.
- Moving a saved email to the trash is now an undoable user action and still
  honors the account's deletion settings; emails already in the trash are left
  alone (detected via the MV3 `specialUse` folder property).

- **Fewer permissions.** The add-on now only requests the permissions it
  actually uses (`menus`, `messagesRead`, `messagesDelete`, `storage`). The unused
  `accountsRead`, `compose`, `downloads`, `idle`, `messagesModify`,
  `messagesMove`, `tabs` and `theme` permissions were removed.

- **Multiple default directories** (#39). The settings page lists the
  default directories in a table: "+ Add directory" opens the directory
  picker, the trash button removes an entry, and directories that no longer
  exist are marked with a red "!". With one directory FindNow works as before.
  With more than one, storing an email first opens a dialog to choose the
  target directory or "Other directory …" (preselected: the one used last),
  then the directory picker opens in that directory as usual. The edit-subject dialog became this save
  dialog: it shows the directory choice and/or the subject field as needed.

- **Store several emails at once** (#38). New "Store" entry in the context
  menu of the message list (new permission `menus`); the message button also
  stores all emails shown in the multi-message summary. The target directory
  is asked once for all of them. With "edit subject", the dialog offers one
  common name; when it is changed, the files are numbered "<name> (1)",
  "<name> (2)", ... Left unchanged, every email keeps its own subject. A
  failed email does not stop the others; the dialog reports how many were
  saved.

- **FindNow tab in the spaces toolbar** (#4). A new FindNow entry in the
  spaces toolbar on the left opens the FindNow web interface in a tab, like
  the projektXD add-on. The settings page is split into two tabs: "General"
  (all previous settings) and "FindNow tab". The address is set on the
  "FindNow tab" tab (https only; an invalid address is marked at the field).
  Without an address the entry opens the settings page on that tab with a
  hint.
  Optionally the add-on signs in automatically with a stored user name and
  password, also again when the session has expired and the tab is shown.
  For this, access to exactly the configured address is requested ("Activate"
  or when switching on automatic sign-in; optional host permission
  `https://*/*`, new permission `scripting`). Changing the address of a
  configured instance asks first, resets the credentials and revokes access to
  the previous address. The FindNow tab shows the add-on icon.

- **New add-on icon.** The small "FN" lettering (a single 64 px image with a
  wide transparent margin) is replaced by a magnifier that fills the icon, in
  the same style as the projektXD add-on. The icon now ships in 16 / 32 / 48 /
  64 / 96 / 128 px, so it is no longer shown small or blurry in the add-on
  manager, the add-on search and on addons.thunderbird.net; the message button
  uses a mid-grey variant that is readable in the light and the dark theme.

### Fixed

- Existing files are no longer overwritten: when the file name is taken,
  " (2)", " (3)", ... is appended.
- German umlauts and other non-ASCII characters in the subject are kept in
  the file name instead of being replaced by `_` (#37). Only characters that
  are not allowed in file names (`/ \ : , < > * ? " |` and control
  characters) are still replaced.
- Settings saved by an older version no longer miss options added later:
  stored settings are now merged with the defaults.
- FindNow and another web application on the same host (e.g. projektXD
  under `https://host/projektxd/`) no longer interfere (#45): the FindNow tab,
  its icon and the automatic sign-in are bound to the directory of the
  configured URL (`https://host/`, `https://host/findnow/`,
  `https://host/apps/findnow/`, ...) instead of the whole host.

### Internal

- Code simplified: static-only helper classes replaced by small modules
  (`Settings`, `Mail`, `Filename`, `SaveEml`, `Translation`); the settings page
  is driven by a field table; the Experiment API lost its unused
  `buildFilename` schema entry, the `startup` event and the file helper
  classes. About 1,100 fewer lines; the generated file names are unchanged.

### Build

- **The add-on package is now built reproducibly.** Every file in the XPI gets a
  fixed timestamp and fixed permissions (`SOURCE_DATE_EPOCH` overrides the
  timestamp), so building the same source again yields a byte-identical file.
- `package-lock.json` is committed (the `.npmrc` with `package-lock=false` was
  removed), so a build from the source code resolves the same dependency
  versions as the shipped add-on.
- `addons-linter` added as a devDependency; new npm scripts `typecheck` and
  `lint:addon`.
- Dev container: Debian 12 with Thunderbird 153.4.0 ESR; the broken
  `built/Findnow.xpi` bind mount was removed. New `redeploy.sh` installs the
  built XPI permanently into the dev container's profile and restarts
  Thunderbird.

## [4.3]

- Fix a wrong call, remove unused code.
- Remember the last used directory.
