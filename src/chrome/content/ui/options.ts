import {FindnowOptions, loadSettings, updateSettings} from '../inc/Settings';
import {translatePage} from '../inc/Translation';

type BooleanKey = {[K in keyof FindnowOptions]: FindnowOptions[K] extends boolean ? K : never}[keyof FindnowOptions];
type StringKey = {[K in keyof FindnowOptions]: FindnowOptions[K] extends string ? K : never}[keyof FindnowOptions];

/**
 * Checkboxes: element ID → setting, plus the elements the checkbox enables.
 */
const CHECKBOXES: {id: string; key: BooleanKey; enables?: string[];}[] = [
    {id: 'use_export_eml_dir',
        key: 'export_eml_use_dir',
        enables: ['export_eml_dir', 'eml_dir_button']},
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
    {id: 'export_eml_dir',
        key: 'export_eml_dir'},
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

    input('eml_dir_button').onclick = async(): Promise<void> => {
        const path = await browser.findnow.showDirectoryPicker(
            input('export_eml_dir').value,
            browser.i18n.getMessage('optionsDialogPickDefaultFolderTitle'),
            browser.i18n.getMessage('optionsDialogPickDefaultFolderButtonOK')
        );

        if (path) {
            input('export_eml_dir').value = path;
            await save();
        }
    };
};

window.addEventListener('load', () => {
    init().then();
});