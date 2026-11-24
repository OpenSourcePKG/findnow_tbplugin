import {MessageHeader} from 'mozilla-webext-types';
import {FindnowBrowser} from '../../api/findnow/FindnowBrowser';
import {EmlSaver} from '../inc/Mail/EmlSaver';
import {Settings} from '../inc/Settings';
import {FindnowOptions} from '../inc/Types/FindnowOptions';
import {Subject} from '../inc/Utils/Subject';
import {Translation} from '../inc/Utils/Translation';

declare const browser: FindnowBrowser;

/**
 * Edit subject dialog. The message ID comes from the URL (?messageId=).
 */
export class Editsubject {

    /**
     * The message to save.
     * @member {MessageHeader|null}
     */
    protected static _header: MessageHeader|null = null;

    /**
     * The settings.
     * @member {FindnowOptions|null}
     */
    protected static _settings: FindnowOptions|null = null;

    /**
     * On load: read the message ID, load message and settings, fill the form.
     */
    public static async onLoad(): Promise<void> {
        Translation.lang();

        const btnSave = document.getElementById('editsubject_save') as HTMLButtonElement|null;
        const btnCancel = document.getElementById('editsubject_cancel') as HTMLButtonElement|null;

        if (btnCancel) {
            btnCancel.onclick = (): void => {
                window.close();
            };
        }

        const messageId = Number(new URLSearchParams(window.location.search).get('messageId'));

        if (!Number.isInteger(messageId) || messageId <= 0) {
            console.error('Findnow::Editsubject: missing or invalid messageId');
            window.close();
            return;
        }

        Editsubject._header = await browser.messages.get(messageId);
        Editsubject._settings = await new Settings().get();

        const mTt = document.getElementById('move_to_trash') as HTMLInputElement|null;

        if (mTt && Editsubject._settings.move_to_trash) {
            mTt.checked = true;
        }

        const subText = document.getElementById('subject_text') as HTMLInputElement|null;

        if (subText) {
            subText.value = await Subject.getSubject(messageId);
        }

        if (btnSave) {
            btnSave.onclick = async(): Promise<void> => {
                btnSave.disabled = true;
                await Editsubject.save();
            };
        }
    }

    /**
     * Save the email with the edited subject and close the dialog.
     */
    public static async save(): Promise<void> {
        const mTt = document.getElementById('move_to_trash') as HTMLInputElement|null;
        const subText = document.getElementById('subject_text') as HTMLInputElement|null;

        if (Editsubject._header && Editsubject._settings) {
            try {
                await EmlSaver.save(
                    Editsubject._header,
                    Editsubject._settings,
                    subText ? subText.value : '',
                    mTt ? mTt.checked : false
                );
            } catch (e) {
                console.error('Findnow::Editsubject: saving the email failed', e);
            }
        }

        window.close();
    }

}

window.addEventListener('load', () => {
    Editsubject.onLoad().then();
}, false);
