![Version](https://img.shields.io/badge/Version-5.0.2-blue)
[![License: GPL 3.0](https://img.shields.io/badge/License-GPL%203.0-red.png)](https://opensource.org/licenses/GPL-3.0)
![Thunderbird: 140.0+](https://img.shields.io/badge/Thunderbird-140.0%2B-brightgreen)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue)
![Webpack](https://img.shields.io/badge/Webpack-yes-yellow)
![Grunt](https://img.shields.io/badge/Grunt-yes-yellow)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/OpenSourcePKG/findnow_tbplugin)

# FindNow Thunderbird Addon
<p align="center">
<img src="doc/images/tbfindnowlogo.png" width="300px" style="border-radius: 15px;transition: transform .2s;object-fit: cover;">
<br><br>
The FindNow plugin helps to store emails from Thunderbird in the file system as eml. These can then be scanned by FindNow.
</p>

* [FindNow on Addons.thunderbird.net](https://addons.thunderbird.net/addon/findnow/)
* [Click here to view this add-on’s version history](https://addons.thunderbird.net/addon/findnow/versions/).



# Maintainer
This is a project of Pegenau GmbH & Co. KG

https://www.pegenau.de/

### Version
* Thunderbird 140 ESR or newer
* Manifest V3

# Developer environment
## Docker
```shell
docker compose up
```
You can now access the Thunderbird via [http://localhost:8080](http://localhost:8080).

## NPM
First install all npm packets for grunt.
```shell
npm install
```

## Webpack
Webpack recreates the code with the typescript compiler and puts it together correctly.

## Grunt
The Gruntfile builds the unpacked add-on into ```dist/``` and the package ```built/FindNow-<version>.xpi```.
The XPI is built reproducibly: the same source always yields a byte-identical file.
When `WEBEXT_LINTER_PATH` is set (see below), the build then checks the XPI
with Thunderbird's webext-linter: any finding fails the build, a tool failure
(e.g. no network) only warns unless `WEBEXT_LINT_STRICT=1`. The known
`experiment-not-allowed` and `experiment-missing-strict-max-version` findings
are skipped there (`WEBEXT_LINT_ACCEPTED` in the Gruntfile), so all other
checks still run; `npm run lint:webext` does not skip them.

Open the Terminal:
```shell
npx grunt
```

## Checks
```shell
npm run typecheck   # TypeScript type-check
npm run lint:addon  # addons-linter on dist/
npm run lint:webext # Thunderbird webext-linter on the built XPI (before every release)
```

`lint:webext` builds the XPI and checks it with Thunderbird's own
[webext-linter](https://github.com/thunderbird/webext-linter) (Thunderbird API
schemas and the ATN review policies), the same gate as in the projektXD add-on
(`tools/webext-lint-gate.sh`). It fails on any error-severity finding (exit 1)
and when the tool itself fails (exit 2; it downloads its schemas into
`.webext-linter-cache/` once a day, so it needs the network). Items for the
human ATN reviewer are not findings; see them with `node verify.js <xpi>` in the
linter clone.

One-time setup:
```shell
git clone https://github.com/thunderbird/webext-linter.git
(cd webext-linter && npm install)
export WEBEXT_LINTER_PATH=/abs/path/to/webext-linter
```

Known findings:

- `experiment-not-allowed` — ATN currently does not accept new submissions with
  their own Experiment API, and FindNow needs `findnow` for file system access.
  The gate reports this error until it is settled with ATN.
- `experiment-missing-strict-max-version` — the manifest deliberately sets no
  `strict_max_version`, so the add-on stays installable on newer Thunderbird
  versions. The webext-linter (and ATN policy) expects it for add-ons with an
  Experiment API, since internal APIs can change between major versions; check
  FindNow on every new Thunderbird release.

### Known warnings on the ATN upload page
The upload page on addons.thunderbird.net reports the results of Mozilla's
Firefox `addons-linter` (the same tool as `npm run lint:addon`). It only knows
Firefox's permissions and APIs, and no manifest key switches it to Thunderbird.
These findings are expected and can be ignored:

- `/permissions: Invalid permissions "messagesDelete"` / `"messagesRead"` —
  valid Thunderbird permissions (`messagesRead`: read and save the email,
  `messagesDelete`: move it to the trash after saving).
- `UNSUPPORTED_API` for `messages.*`, `messageDisplayAction.*` and `findnow.*` —
  Thunderbird APIs and the add-on's own Experiment API.
- `MANIFEST_FIELD_PRIVILEGED` for `/experiment_apis` — see
  `experiment-not-allowed` above.
- `MISSING_DATA_COLLECTION_PERMISSIONS` — a Firefox manifest check;
  Thunderbird's webext-linter does not report it.

The check that matters for the ATN review is `npm run lint:webext`.

## Redeploy into the dev container
```shell
./redeploy.sh
```
Builds the add-on, installs it permanently into the Thunderbird profile of the running container and restarts Thunderbird, so the add-on settings survive restarts.

# FAQ
### How find current used Profile
1. Go in Help
2. Go to Information and Error...
3. Go "Profile" -> Open direktory


### setStringPref 0x8000ffff
Check your default variable type, a boolean can not save a string and except a 0x8000ffff error on component.

# Contributors

Special thanks to the following contributors:

<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
	<tr>
		<td style="text-align: center;">
			<a href="https://github.com/Choppel">
				<img src="https://avatars.githubusercontent.com/u/14126324?v=4" width="80" alt=""/>
				<br /><sub><b>Choppel</b></sub>
			</a>
		</td>
		<td style="text-align: center;">
			<a href="https://github.com/jobisoft">
				<img src="https://avatars.githubusercontent.com/u/5830621?v=4" width="80" alt=""/>
				<br /><sub><b>John Bieling</b></sub>
			</a>
		</td>
		<td style="text-align: center;">
			<a href="https://github.com/arai-a">
				<img src="https://avatars.githubusercontent.com/u/6299746?v=4" width="80" alt=""/>
				<br /><sub><b>arai-a</b></sub>
			</a>
		</td>
	</tr>
</table>
<!-- markdownlint-enable -->
<!-- prettier-ignore-end -->

# Credits:
* John Bieling (john@thunderbird.net)
* ImportExportTools NG (https://github.com/thundernest/import-export-tools-ng)
