import {MessageHeader} from 'mozilla-webext-types';
import {buildFilename, joinPath} from './Filename';
import {getRawMessage, moveToTrash} from './Mail';
import {FindnowOptions, defaultDirectories, updateSettings} from './Settings';

/**
 * Options for saveMessagesAsEml.
 */
export type SaveOptions = {

    /**
     * Name used instead of the subjects. With several messages it is
     * numbered " (1)", " (2)", ... Omitted: each message keeps its subject.
     */
    subject?: string;

    /**
     * Move the messages to the trash after saving.
     */
    trash: boolean;

    /**
     * Default directory chosen in the save dialog (preselected in the
     * directory picker); omitted: the only default directory, if any.
     */
    directory?: string;
};

/**
 * Result of saveMessagesAsEml.
 */
export type SaveResult = {
    saved: number;
    failed: number;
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
 * A not yet existing .eml path in a folder: "<name>.eml", otherwise
 * "<name> (2).eml", "<name> (3).eml", ...
 * @param {string} folder
 * @param {string} name - File name without extension.
 * @returns {string}
 */
export const uniqueEmlPath = async(folder: string, name: string): Promise<string> => {
    let path = await joinPath(folder, `${name}.eml`);

    // each candidate depends on the previous check
    /* eslint-disable no-await-in-loop */
    for (let n = 2; await browser.findnow.existPath(path); n++) {
        path = await joinPath(folder, `${name} (${n}).eml`);
    }
    /* eslint-enable no-await-in-loop */

    return path;
};

/**
 * Save one message into a folder and optionally move it to the trash.
 * @param {MessageHeader} header
 * @param {string} folder
 * @param {string} filename - File name without extension.
 * @param {boolean} trash
 * @returns {boolean} true when the file was written.
 */
const saveOne = async(header: MessageHeader, folder: string, filename: string, trash: boolean): Promise<boolean> => {
    try {
        const saved = await browser.findnow.saveTo(header.id, {
            savefile: await uniqueEmlPath(folder, filename),
            content: await getRawMessage(header.id)
        });

        if (saved && trash) {
            await moveToTrash(header);
        }

        return saved;
    } catch (e) {
        console.error('FindNow: saving the email failed', header.id, e);
        return false;
    }
};

/**
 * Ask once for the destination folder and save all messages into it as .eml
 * files; existing files are never overwritten. A failed message does not
 * stop the others.
 * @param {MessageHeader[]} headers
 * @param {FindnowOptions} settings
 * @param {SaveOptions} options
 * @returns {SaveResult|null} null when the user cancelled.
 */
export const saveMessagesAsEml = async(
    headers: MessageHeader[],
    settings: FindnowOptions,
    options: SaveOptions
): Promise<SaveResult|null> => {
    const folder = await pickSaveFolder(settings, options.directory);

    if (!folder) {
        return null;
    }

    const numbered = options.subject !== undefined && headers.length > 1;
    const result: SaveResult = {saved: 0,
        failed: 0};

    // one after the other: the unique file names depend on the files already written
    for (const [i, header] of headers.entries()) {
        const filename = buildFilename(header, options.subject ?? header.subject, folder, {
            withTime: settings.export_filenames_addtime,
            abbreviation: settings.use_filename_abbreviation ? settings.filename_abbreviation : '',
            counter: numbered ? i + 1 : undefined
        });

        // eslint-disable-next-line no-await-in-loop
        if (await saveOne(header, folder, filename, options.trash)) {
            result.saved++;
        } else {
            result.failed++;
        }
    }

    return result;
};

/**
 * Save a single message (see saveMessagesAsEml).
 * @param {MessageHeader} header
 * @param {FindnowOptions} settings
 * @param {SaveOptions} options
 * @returns {boolean} true when the file was written.
 */
export const saveMessageAsEml = async(
    header: MessageHeader,
    settings: FindnowOptions,
    options: SaveOptions
): Promise<boolean> => (await saveMessagesAsEml([header], settings, options))?.saved === 1;