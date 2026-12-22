import {hostPattern, isHttpsUrl, normalizeUrl, originOf} from '../inc/FindnowWeb';
import {FindnowOptions, loadSettings, splitDirectories, updateSettings} from '../inc/Settings';
import {translatePage} from '../inc/Translation';
import {refreshFavicon, refreshFullscreen} from '../inc/WebTabs';

type BooleanKey = {[K in keyof FindnowOptions]: FindnowOptions[K] extends boolean ? K : never}[keyof FindnowOptions];
type StringKey = {[K in keyof FindnowOptions]: FindnowOptions[K] extends string ? K : never}[keyof FindnowOptions];

/**
 * Checkboxes: element ID → setting, plus the elements the checkbox enables.
 */
const CHECKBOXES: {id: string; key: BooleanKey; enables?: string[];}[] = [
    {id: 'use_export_eml_dir',
        key: 'export_eml_use_dir',
        enables: ['export_eml_dirs']},
    {id: 'use_export_eml_sub_dir',
        key: 'export_eml_use_sub_dir',
        enables: ['export_eml_sub_dir']},
    {id: 'add_time_checkbox',
        key: 'export_filenames_addtime'},
    {id: 'use_filename_abbreviation',
        key: 'use_filename_abbreviation',
        enables: ['filename_abbreviation']},
    {id: 'allow_edit_subject',
        key: 'allow_edit_subject'},
    {id: 'move_to_trash',
        key: 'move_to_trash'}
];

/**
 * Text inputs: element ID → setting.
 */
const TEXT_INPUTS: {id: string; key: StringKey;}[] = [
    {id: 'export_eml_sub_dir',
        key: 'export_eml_sub_dir'},
    {id: 'filename_abbreviation',
        key: 'filename_abbreviation'}
];

const input = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;

let savedTimer = 0;

/**
 * Briefly show the "Saved" indicator in the page header.
 */
const flashSaved = (): void => {
    const indicator = document.getElementById('save_indicator');

    if (!indicator) {
        return;
    }

    indicator.classList.add('is-visible');
    window.clearTimeout(savedTimer);
    savedTimer = window.setTimeout(() => indicator.classList.remove('is-visible'), 1500);
};

/**
 * Enable or disable the elements that depend on the checkboxes.
 */
const updateEnabled = (): void => {
    for (const {id, enables} of CHECKBOXES) {
        for (const dependent of enables ?? []) {
            input(dependent).disabled = !input(id).checked;
        }
    }
};

/**
 * Default directories shown in the table (stored one per line).
 */
let dirs: string[] = [];

/**
 * Show the default directories as table rows, each with a remove button;
 * directories that no longer exist are marked with "!".
 */
const renderDirs = async(): Promise<void> => {
    const removeTitle = browser.i18n.getMessage('optionsButtonRemoveDirectory');
    const missingTitle = browser.i18n.getMessage('optionsDirectoryMissing');
    const exists = await Promise.all(dirs.map(async(dir) => browser.findnow.existPath(dir)));
    const rows = dirs.map((dir, i) => {
        const row = document.createElement('tr');
        const mark = row.insertCell();
        const path = row.insertCell();
        const button = document.createElement('button');
        const icon = document.createElement('img');

        mark.className = 'mark';

        if (!exists[i]) {
            row.classList.add('missing');
            mark.textContent = '!';
            mark.title = missingTitle;
            path.title = missingTitle;
        }

        path.className = 'path';
        path.textContent = dir;
        icon.src = 'images/trash.svg';
        icon.alt = removeTitle;
        button.type = 'button';
        button.className = 'remove';
        button.title = removeTitle;
        button.dataset.dir = dir;
        button.append(icon);
        row.insertCell().append(button);

        return row;
    });

    document.querySelector('#export_eml_dirs_table tbody')?.replaceChildren(...rows);
    document.getElementById('export_eml_dirs_table')!.hidden = dirs.length === 0;
    document.getElementById('export_eml_dirs_empty')!.hidden = dirs.length > 0;
};

/**
 * Store the default directories and show them again.
 * @param {string[]} newDirs
 */
const saveDirs = async(newDirs: string[]): Promise<void> => {
    dirs = newDirs;
    await updateSettings({export_eml_dir: dirs.join('\n')});
    flashSaved();
    await renderDirs();
};

/**
 * Save all settings shown on the page.
 */
const save = async(): Promise<void> => {
    const changes: Partial<FindnowOptions> = {};

    for (const {id, key} of CHECKBOXES) {
        changes[key] = input(id).checked;
    }

    for (const {id, key} of TEXT_INPUTS) {
        changes[key] = input(id).value;
    }

    await updateSettings(changes);
    flashSaved();
};

type PermissionsApi = {
    contains(permissions: {origins: string[];}): Promise<boolean>;
    request(permissions: {origins: string[];}): Promise<boolean>;
    remove(permissions: {origins: string[];}): Promise<boolean>;
};

const permissions = (): PermissionsApi => browser.permissions as unknown as PermissionsApi;

const element = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/**
 * Result of taking over the URL typed into the URL field.
 */
type UrlCommit = 'unchanged'|'committed'|'invalid'|'needsConfirm';

/**
 * FindNow web interface card: URL (https only), host access, credentials and
 * auto-login. Credentials belong to one instance: changing the URL of a
 * configured instance asks first, then resets them and revokes the old host
 * access.
 * @param {FindnowOptions} settings the loaded settings, kept up to date here
 */
const initWeb = (settings: FindnowOptions): void => {
    const url = input('findnow_url');
    const username = input('username');
    const password = input('password');
    const autologin = input('autologin');
    const dialog = element<HTMLDialogElement>('url_change_dialog');
    // URL the favicon content script was last registered for
    let faviconUrl = settings.findnow_url;

    const fill = (): void => {
        url.value = settings.findnow_url;
        username.value = settings.username;
        // the password is never shown again, the placeholder tells that one is stored
        password.value = '';
        password.placeholder = settings.password ? '••••••••' : '';
        autologin.checked = settings.autologin;

        // privacy card: the only place sign-in data is sent to
        const origin = isHttpsUrl(settings.findnow_url) ? originOf(settings.findnow_url) : null;
        element('privacy_web_host').textContent = origin ?? browser.i18n.getMessage('optionsPrivacyWebNoHost');
    };

    const showInvalid = (invalid: boolean): void => {
        url.classList.toggle('invalid', invalid);
        element('url_invalid').hidden = !invalid;
    };

    const refreshStatus = async(): Promise<void> => {
        const pattern = isHttpsUrl(settings.findnow_url) ? hostPattern(settings.findnow_url) : null;
        const granted = pattern !== null && await permissions().contains({origins: [pattern]});

        element('permission_ok').hidden = !granted;
        element('permission_missing').hidden = granted || pattern === null;

        // the button stays, so access can be requested again; less prominent once granted
        element('permission_grant').classList.toggle('btn-primary', !granted);
        element('permission_grant').classList.toggle('btn-secondary', granted);
    };

    const saveWeb = async(): Promise<void> => {
        settings.username = username.value;

        if (password.value !== '') {
            settings.password = password.value;
        }

        settings.autologin = autologin.checked;
        await updateSettings({findnow_url: settings.findnow_url,
            username: settings.username,
            password: settings.password,
            autologin: settings.autologin});
        flashSaved();
        fill();
        await refreshStatus();

        // done here instead of a storage.onChanged listener in the background (#45)
        if (settings.findnow_url !== faviconUrl) {
            faviconUrl = settings.findnow_url;
            await refreshFavicon();
            await refreshFullscreen();
        }
    };

    // synchronous: called right before permissions.request(), which needs the user gesture
    const commitUrl = (): UrlCommit => {
        const newUrl = url.value.trim();

        if (normalizeUrl(newUrl) === normalizeUrl(settings.findnow_url)) {
            showInvalid(false);
            return 'unchanged';
        }

        if (newUrl !== '' && !isHttpsUrl(newUrl)) {
            showInvalid(true);
            return 'invalid';
        }

        showInvalid(false);

        if (settings.findnow_url !== '' && (settings.username !== '' || settings.password !== '' || settings.autologin)) {
            return 'needsConfirm';
        }

        settings.findnow_url = newUrl;
        return 'committed';
    };

    const openDialog = (): void => {
        if (dialog.open) {
            return;
        }

        element('url_change_old').textContent = settings.findnow_url;
        element('url_change_new').textContent = url.value.trim();
        dialog.dataset.newUrl = url.value.trim();
        dialog.showModal();
    };

    const confirmUrlChange = async(newUrl: string): Promise<void> => {
        const oldPattern = hostPattern(settings.findnow_url);

        settings.findnow_url = newUrl;
        settings.username = '';
        settings.password = '';
        settings.autologin = false;
        fill();
        await saveWeb();

        // access to the previous instance is no longer needed
        if (oldPattern && oldPattern !== hostPattern(newUrl)) {
            await permissions().remove({origins: [oldPattern]});
            await refreshStatus();
        }
    };

    // grant host access for the configured origin (within the user gesture)
    const requestAccess = (onDone: (granted: boolean) => void): void => {
        const pattern = hostPattern(settings.findnow_url);

        if (!pattern || !isHttpsUrl(settings.findnow_url)) {
            showInvalid(true);
            onDone(false);
            return;
        }

        permissions().request({origins: [pattern]}).then(onDone).catch((e) => {
            console.error('FindNow: permission request failed', e);
            onDone(false);
        });
    };

    fill();
    refreshStatus().then();

    element('url_change_cancel').addEventListener('click', () => dialog.close('cancel'));
    element('url_change_confirm').addEventListener('click', () => dialog.close('confirm'));
    // fires for both buttons and Esc
    dialog.addEventListener('close', () => {
        const newUrl = dialog.dataset.newUrl ?? '';

        delete dialog.dataset.newUrl;

        if (dialog.returnValue === 'confirm') {
            confirmUrlChange(newUrl).then();
        } else {
            fill();
        }

        dialog.returnValue = '';
    });

    url.addEventListener('change', () => {
        const result = commitUrl();

        if (result === 'committed') {
            saveWeb().then();
        } else if (result === 'needsConfirm') {
            openDialog();
        }
    });

    username.addEventListener('change', () => {
        saveWeb().then();
    });
    password.addEventListener('change', () => {
        saveWeb().then();
    });

    element('toggle_password').addEventListener('click', () => {
        const show = password.type === 'password';

        password.type = show ? 'text' : 'password';
        element('toggle_password').classList.toggle('is-visible', show);
    });

    element('permission_grant').addEventListener('click', () => {
        const result = commitUrl();

        if (result === 'needsConfirm') {
            openDialog();
        } else if (result !== 'invalid') {
            requestAccess(() => {
                saveWeb().then();
            });
        }
    });

    // auto-login needs host access: request it right in the toggle's user gesture
    autologin.addEventListener('change', () => {
        if (!autologin.checked) {
            saveWeb().then();
            return;
        }

        const result = commitUrl();

        if (result === 'invalid' || result === 'needsConfirm') {
            autologin.checked = false;

            if (result === 'needsConfirm') {
                openDialog();
            }
            return;
        }

        requestAccess((granted) => {
            autologin.checked = granted;
            saveWeb().then();
        });
    });
};

/**
 * Tabs of the settings page: "common" (saving emails) and "web" (FindNow tab).
 * The selected tab is kept in the URL fragment, so a reload stays on it. The
 * spaces button without a configured URL opens "web" (?unconfigured=1).
 */
const initTabs = (): void => {
    const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('#tabs [role="tab"]'));

    const select = (name: string, focus: boolean): void => {
        const tab = tabs.find((candidate) => candidate.dataset.tab === name) ?? tabs[0];

        for (const candidate of tabs) {
            const selected = candidate === tab;

            candidate.setAttribute('aria-selected', String(selected));
            candidate.tabIndex = selected ? 0 : -1;
            element(candidate.getAttribute('aria-controls')!).hidden = !selected;
        }

        if (focus) {
            tab.focus();
        }

        history.replaceState(null, '', `#${tab.dataset.tab}`);
    };

    for (const tab of tabs) {
        tab.addEventListener('click', () => select(tab.dataset.tab!, false));
        tab.addEventListener('keydown', (event) => {
            const index = tabs.indexOf(tab);
            const next = {
                ArrowRight: (index + 1) % tabs.length,
                ArrowLeft: (index - 1 + tabs.length) % tabs.length,
                Home: 0,
                End: tabs.length - 1
            }[event.key];

            if (next !== undefined) {
                event.preventDefault();
                select(tabs[next].dataset.tab!, true);
            }
        });
    }

    const unconfigured = new URLSearchParams(window.location.search).has('unconfigured');

    element('unconfigured_hint').hidden = !unconfigured;
    select(unconfigured ? 'web' : window.location.hash.slice(1), false);
};

const init = async(): Promise<void> => {
    translatePage();
    initTabs();

    const settings = await loadSettings();

    for (const {id, key} of CHECKBOXES) {
        input(id).checked = settings[key];
    }

    for (const {id, key} of TEXT_INPUTS) {
        input(id).value = settings[key];
    }

    updateEnabled();
    initWeb(settings);

    for (const id of [...CHECKBOXES, ...TEXT_INPUTS].map((entry) => entry.id)) {
        input(id).addEventListener('change', () => {
            updateEnabled();
            save().then();
        });
    }

    dirs = splitDirectories(settings.export_eml_dir);
    await renderDirs();

    // one listener for the remove buttons of all rows
    document.getElementById('export_eml_dirs_table')!.addEventListener('click', (event) => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button.remove');

        if (button?.dataset.dir !== undefined) {
            saveDirs(dirs.filter((dir) => dir !== button.dataset.dir)).then();
        }
    });

    input('eml_dir_add').onclick = async(): Promise<void> => {
        const path = await browser.findnow.showDirectoryPicker(
            dirs[dirs.length - 1] ?? '',
            browser.i18n.getMessage('optionsDialogPickDefaultFolderTitle'),
            browser.i18n.getMessage('optionsDialogPickDefaultFolderButtonOK')
        );

        if (path && !dirs.includes(path)) {
            await saveDirs([...dirs, path]);
        }
    };
};

window.addEventListener('load', () => {
    init().then();
});