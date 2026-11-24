import {Window} from 'mozilla-webext-types';
import {FindnowBrowser} from '../../../api/findnow/FindnowBrowser';

declare const browser: FindnowBrowser;

/**
 * The edit subject dialog window.
 *
 * The message ID is passed in the URL, the dialog loads the message and the
 * settings itself. This keeps the MV3 background stateless: it may be
 * suspended while the dialog is open.
 */
export class WindowEditsubject {

    /**
     * Open the dialog for a message.
     * @param {number} messageId
     * @returns {Window}
     */
    public static async open(messageId: number): Promise<Window> {
        return browser.windows.create({
            url: `/chrome/content/ui/editsubject.html?messageId=${messageId}`,
            type: 'popup',
            allowScriptsToClose: true,
            width: 420,
            height: 200
        });
    }

}
