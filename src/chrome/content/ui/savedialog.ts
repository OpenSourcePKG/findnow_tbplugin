import {getFullSubject} from '../inc/Mail';
import {preselectedDirectory, saveMessageAsEml} from '../inc/SaveEml';
import {defaultDirectories, loadSettings} from '../inc/Settings';
import {translatePage} from '../inc/Translation';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/**
 * Save dialog: choose one of several default directories and/or edit the
 * subject before saving. The message ID comes from the URL (?messageId=).
 */
const init = async(): Promise<void> => {
    translatePage();

    const directorySelect = byId<HTMLSelectElement>('directory');
    const subjectInput = byId<HTMLInputElement>('subject_text');
    const trashCheckbox = byId<HTMLInputElement>('move_to_trash');
    const saveButton = byId<HTMLButtonElement>('savedialog_save');

    byId<HTMLButtonElement>('savedialog_cancel').onclick = (): void => window.close();

    const messageId = Number(new URLSearchParams(window.location.search).get('messageId'));

    if (!Number.isInteger(messageId) || messageId <= 0) {
        console.error('FindNow: save dialog without a valid messageId');
        window.close();
        return;
    }

    const header = await browser.messages.get(messageId);
    const settings = await loadSettings();
    const dirs = defaultDirectories(settings);
    const chooseDirectory = dirs.length > 1;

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

    trashCheckbox.checked = settings.move_to_trash;
    subjectInput.value = settings.allow_edit_subject ? await getFullSubject(header) : header.subject;

    saveButton.onclick = async(): Promise<void> => {
        saveButton.disabled = true;

        try {
            await saveMessageAsEml(header, settings, {
                subject: subjectInput.value,
                trash: trashCheckbox.checked,
                directory: chooseDirectory ? directorySelect.value || settings.last_used_directory : undefined
            });
        } catch (e) {
            console.error('FindNow: saving the email failed', e);
        }

        window.close();
    };
};

window.addEventListener('load', () => {
    init().then();
});