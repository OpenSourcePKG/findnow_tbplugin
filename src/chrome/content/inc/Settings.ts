/**
 * FindNow settings, stored in browser.storage.local under the key "findnow".
 */
export type FindnowOptions = {
    export_eml_use_dir: boolean;
    // default directories, one per line
    export_eml_dir: string;
    export_eml_use_sub_dir: boolean;
    export_eml_sub_dir: string;
    export_filenames_addtime: boolean;
    use_filename_abbreviation: boolean;
    filename_abbreviation: string;
    allow_edit_subject: boolean;
    move_to_trash: boolean;

    // FindNow web interface (space in the spaces toolbar), https only
    findnow_url: string;
    username: string;
    password: string;
    autologin: boolean;

    // remembered by the add-on, not shown in the settings
    last_used_directory: string;
};

const DEFAULTS: FindnowOptions = {
    export_eml_use_dir: false,
    export_eml_dir: '',
    export_eml_use_sub_dir: false,
    export_eml_sub_dir: '',
    export_filenames_addtime: true,
    use_filename_abbreviation: false,
    filename_abbreviation: '',
    allow_edit_subject: false,
    move_to_trash: false,
    findnow_url: '',
    username: '',
    password: '',
    autologin: false,
    last_used_directory: ''
};

/**
 * Load the settings; missing keys fall back to the defaults.
 * @returns {FindnowOptions}
 */
export const loadSettings = async(): Promise<FindnowOptions> => {
    const {findnow} = await browser.storage.local.get('findnow');

    return {...DEFAULTS,
        ...findnow as Partial<FindnowOptions>|undefined};
};

/**
 * Change some settings and keep all others.
 * @param {Partial<FindnowOptions>} changes
 */
export const updateSettings = async(changes: Partial<FindnowOptions>): Promise<void> => {
    await browser.storage.local.set({findnow: {...await loadSettings(),
        ...changes}});
};

/**
 * Split the default directories field: one directory per line, surrounding
 * whitespace and empty lines ignored.
 * @param {string} text
 * @returns {string[]}
 */
export const splitDirectories = (text: string): string[] => text.split(/\r?\n/u).map((dir) => dir.trim()).filter((dir) => dir !== '');

/**
 * The configured default directories; empty when they are switched off.
 * @param {FindnowOptions} settings
 * @returns {string[]}
 */
export const defaultDirectories = (settings: FindnowOptions): string[] => {
    if (!settings.export_eml_use_dir) {
        return [];
    }

    return splitDirectories(settings.export_eml_dir);
};