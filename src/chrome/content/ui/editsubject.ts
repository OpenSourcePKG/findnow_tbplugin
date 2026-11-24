import {getFullSubject} from '../inc/Mail';
import {saveMessageAsEml} from '../inc/SaveEml';
import {loadSettings} from '../inc/Settings';
import {translatePage} from '../inc/Translation';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/**
 * Edit subject dialog. The message ID comes from the URL (?messageId=).
 */
const init = async(): Promise<void> => {
    translatePage();

    const subjectInput = byId<HTMLInputElement>('subject_text');
    const trashCheckbox = byId<HTMLInputElement>('move_to_trash');
    const saveButton = byId<HTMLButtonElement>('editsubject_save');

    byId<HTMLButtonElement>('editsubject_cancel').onclick = (): void => window.close();

    const messageId = Number(new URLSearchParams(window.location.search).get('messageId'));

    if (!Number.isInteger(messageId) || messageId <= 0) {
        console.error('FindNow: edit subject dialog without a valid messageId');
        window.close();
        return;
    }

    const header = await browser.messages.get(messageId);
    const settings = await loadSettings();

    trashCheckbox.checked = settings.move_to_trash;
    subjectInput.value = await getFullSubject(header);

    saveButton.onclick = async(): Promise<void> => {
        saveButton.disabled = true;

        try {
            await saveMessageAsEml(header, settings, subjectInput.value, trashCheckbox.checked);
        } catch (e) {
            console.error('FindNow: saving the email failed', e);
        }

        window.close();
    };
};

window.addEventListener('load', () => {
    init().then();
});