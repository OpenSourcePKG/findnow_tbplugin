import {getFullSubject} from '../inc/Mail';
import {preselectedDirectory, saveMessagesAsEml} from '../inc/SaveEml';
import {defaultDirectories, loadSettings} from '../inc/Settings';
import {translatePage} from '../inc/Translation';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/**
 * Message IDs from the URL (?messageIds=1,2,3).
 * @returns {number[]} empty when the parameter is missing or invalid.
 */
const messageIdsFromUrl = (): number[] => {
    const ids = (new URLSearchParams(window.location.search).get('messageIds') ?? '').split(',').map(Number);

    return ids.every((id) => Number.isInteger(id) && id > 0) ? ids : [];
};

/**
 * Save dialog for one or several messages: choose one of several default
 * directories and/or edit the name before saving.
 */
const init = async(): Promise<void> => {
    translatePage();

    const directorySelect = byId<HTMLSelectElement>('directory');
    const subjectInput = byId<HTMLInputElement>('subject_text');
    const trashCheckbox = byId<HTMLInputElement>('move_to_trash');
    const saveButton = byId<HTMLButtonElement>('savedialog_save');
    const cancelButton = byId<HTMLButtonElement>('savedialog_cancel');

    cancelButton.onclick = (): void => window.close();

    const messageIds = messageIdsFromUrl();

    if (messageIds.length === 0) {
        console.error('FindNow: save dialog without valid messageIds');
        window.close();
        return;
    }

    const headers = await Promise.all(messageIds.map(async(id) => browser.messages.get(id)));
    const settings = await loadSettings();
    const dirs = defaultDirectories(settings);
    const chooseDirectory = dirs.length > 1;
    const multiple = headers.length > 1;

    if (multiple) {
        document.title = browser.i18n.getMessage('dialogSaveHeadingMultiple', [`${headers.length}`]);
        byId('subject_label').textContent = browser.i18n.getMessage('dialogSaveSubjectMultiple');
    }

    byId('directory_container').hidden = !chooseDirectory;
    byId('subject_container').hidden = !settings.allow_edit_subject;

    if (chooseDirectory) {
        // value '': "other directory", the picker starts in the last used directory
        directorySelect.append(
            ...dirs.map((dir) => new Option(dir, dir)),
            new Option(browser.i18n.getMessage('dialogSaveOtherDirectory'), '')
        );
        directorySelect.value = preselectedDirectory(settings);
    }

    /*
     * Several messages: the subject of the first one is only a suggestion;
     * left unchanged, each message keeps its own subject.
     */
    const suggestedSubject = multiple ? headers[0].subject : await getFullSubject(headers[0]);

    trashCheckbox.checked = settings.move_to_trash;
    subjectInput.value = suggestedSubject;

    saveButton.onclick = async(): Promise<void> => {
        saveButton.disabled = true;

        const changed = settings.allow_edit_subject && (!multiple || subjectInput.value !== suggestedSubject);

        try {
            const result = await saveMessagesAsEml(headers, settings, {
                subject: changed ? subjectInput.value : undefined,
                trash: trashCheckbox.checked,
                directory: chooseDirectory ? directorySelect.value || settings.last_used_directory : undefined
            });

            if (result && result.failed > 0) {
                // keep the dialog open to report the failed messages
                const message = byId('result');

                message.textContent = browser.i18n.getMessage('dialogSaveFailed', [`${result.saved}`, `${headers.length}`]);
                message.hidden = false;
                saveButton.hidden = true;
                cancelButton.textContent = browser.i18n.getMessage('dialogSaveClose');
                return;
            }
        } catch (e) {
            console.error('FindNow: saving the emails failed', e);
        }

        window.close();
    };
};

window.addEventListener('load', () => {
    init().then();
});