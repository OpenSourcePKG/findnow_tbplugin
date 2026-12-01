import {FindnowOptions, loadSettings, splitDirectories, updateSettings} from '../inc/Settings';
import {translatePage} from '../inc/Translation';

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
};

const init = async(): Promise<void> => {
    translatePage();

    const settings = await loadSettings();

    for (const {id, key} of CHECKBOXES) {
        input(id).checked = settings[key];
    }

    for (const {id, key} of TEXT_INPUTS) {
        input(id).value = settings[key];
    }

    updateEnabled();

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