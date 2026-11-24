import {MessageHeader} from 'mozilla-webext-types';
import {buildFilename, joinPath} from './Filename';
import {getRawMessage, moveToTrash} from './Mail';
import {FindnowOptions, updateSettings} from './Settings';

/**
 * Let the user pick the destination folder (preselected: the default folder
 * or the last used one). Uses the configured subfolder when it exists.
 * @param {FindnowOptions} settings
 * @returns {string|null} null when the user cancelled.
 */
export const pickSaveFolder = async(settings: FindnowOptions): Promise<string|null> => {
    const preselected = settings.export_eml_use_dir ? settings.export_eml_dir : settings.last_used_directory;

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
 * @param {string} subject - Subject used for the file name.
 * @param {boolean} trash - Move the message to the trash after saving.
 * @returns {boolean} true when the file was written.
 */
export const saveMessageAsEml = async(
    header: MessageHeader,
    settings: FindnowOptions,
    subject: string,
    trash: boolean
): Promise<boolean> => {
    const folder = await pickSaveFolder(settings);

    if (!folder) {
        return false;
    }

    const filename = buildFilename(header, subject, folder, {
        withTime: settings.export_filenames_addtime,
        abbreviation: settings.use_filename_abbreviation ? settings.filename_abbreviation : ''
    });

    const saved = await browser.findnow.saveTo(header.id, {
        savefile: await joinPath(folder, `${filename}.eml`),
        content: await getRawMessage(header.id)
    });

    if (saved && trash) {
        await moveToTrash(header);
    }

    return saved;
};