import {MessageHeader} from 'mozilla-webext-types';
import {buildFilename, joinPath} from './Filename';
import {getRawMessage, moveToTrash} from './Mail';
import {FindnowOptions, defaultDirectories, updateSettings} from './Settings';

/**
 * Options for saveMessageAsEml.
 */
export type SaveOptions = {

    /**
     * Subject used for the file name.
     */
    subject: string;

    /**
     * Move the message to the trash after saving.
     */
    trash: boolean;

    /**
     * Default directory chosen in the save dialog (preselected in the
     * directory picker); omitted: the only default directory, if any.
     */
    directory?: string;
};

/**
 * The entry to preselect in the save dialog: the default directory that
 * contains the last used directory; '' ("other directory") when the last
 * used directory lies outside all of them; the first one when nothing was
 * saved yet.
 * @param {FindnowOptions} settings
 * @returns {string}
 */
export const preselectedDirectory = (settings: FindnowOptions): string => {
    const dirs = defaultDirectories(settings);
    const lastUsed = settings.last_used_directory;
    const containsLastUsed = (dir: string): boolean => {
        const base = dir.replace(/[\\/]+$/u, '');

        return lastUsed === base || lastUsed.startsWith(`${base}/`) || lastUsed.startsWith(`${base}\\`);
    };

    if (lastUsed === '') {
        return dirs[0] ?? '';
    }

    return dirs.find(containsLastUsed) ?? '';
};

/**
 * Let the user pick the destination folder. Preselected: the given default
 * directory, else the only configured one, else the last used folder. Uses
 * the configured subfolder when it exists.
 * @param {FindnowOptions} settings
 * @param {string} [directory] - Default directory chosen in the save dialog.
 * @returns {string|null} null when the user cancelled.
 */
export const pickSaveFolder = async(settings: FindnowOptions, directory?: string): Promise<string|null> => {
    const preselected = directory ?? defaultDirectories(settings)[0] ?? settings.last_used_directory;

    let folder = await browser.findnow.showDirectoryPicker(
        preselected,
        browser.i18n.getMessage('dialogPickSaveFolderTitle'),
        browser.i18n.getMessage('dialogPickSaveFolderButtonOK')
    );

    if (!folder) {
        return null;
    }

    if (settings.export_eml_use_sub_dir && settings.export_eml_sub_dir !== '') {
        const subFolder = await joinPath(folder, settings.export_eml_sub_dir);

        if (await browser.findnow.existPath(subFolder)) {
            folder = subFolder;
        }
    }

    await updateSettings({last_used_directory: folder});

    return folder;
};

/**
 * Ask for the destination folder, save the message as .eml file and
 * optionally move it to the trash.
 * @param {MessageHeader} header
 * @param {FindnowOptions} settings
 * @param {SaveOptions} options
 * @returns {boolean} true when the file was written.
 */
export const saveMessageAsEml = async(
    header: MessageHeader,
    settings: FindnowOptions,
    options: SaveOptions
): Promise<boolean> => {
    const folder = await pickSaveFolder(settings, options.directory);

    if (!folder) {
        return false;
    }

    const filename = buildFilename(header, options.subject, folder, {
        withTime: settings.export_filenames_addtime,
        abbreviation: settings.use_filename_abbreviation ? settings.filename_abbreviation : ''
    });

    const saved = await browser.findnow.saveTo(header.id, {
        savefile: await joinPath(folder, `${filename}.eml`),
        content: await getRawMessage(header.id)
    });

    if (saved && options.trash) {
        await moveToTrash(header);
    }

    return saved;
};