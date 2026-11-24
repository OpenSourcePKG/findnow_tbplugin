import {MessageHeader} from 'mozilla-webext-types';
import {FindnowBrowser} from '../../../api/findnow/FindnowBrowser';

declare const browser: FindnowBrowser;

/**
 * Manifest V3 message API surface used by FindNow. The bundled type package
 * still describes the MV2 API, so the MV3 signatures are declared here.
 */
type MessagesV3 = {
    getRaw(messageId: number, options: {data_format: 'BinaryString'}): Promise<string>;
    delete(messageIds: number[], options: {deletePermanently?: boolean; isUserAction?: boolean}): Promise<void>;
};

type MessageDisplayV3 = {
    getDisplayedMessages(tabId?: number): Promise<{messages: MessageHeader[]}>;
};

/**
 * MV3 folder: `type` was replaced by the `specialUse` array.
 */
type MailFolderV3 = {
    specialUse?: string[];
};

/**
 * Typed wrappers around the Thunderbird MV3 message APIs.
 */
export class MailV3 {

    /**
     * Return the single message displayed in a tab, or null when none or
     * several messages are displayed.
     * @param {number} tabId
     * @returns {MessageHeader|null}
     */
    public static async getDisplayedMessage(tabId: number): Promise<MessageHeader|null> {
        const display = browser.messageDisplay as unknown as MessageDisplayV3;
        const list = await display.getDisplayedMessages(tabId);

        if (list.messages.length === 1) {
            return list.messages[0];
        }

        return null;
    }

    /**
     * Return the raw RFC 822 source of a message as a binary string.
     * @param {number} messageId
     * @returns {string}
     */
    public static async getRaw(messageId: number): Promise<string> {
        const messages = browser.messages as unknown as MessagesV3;

        return messages.getRaw(messageId, {data_format: 'BinaryString'});
    }

    /**
     * Is the message stored in a trash folder?
     * @param {MessageHeader} header
     * @returns {boolean}
     */
    public static isInTrash(header: MessageHeader): boolean {
        const folder = header.folder as unknown as MailFolderV3|undefined;

        return Boolean(folder && folder.specialUse && folder.specialUse.includes('trash'));
    }

    /**
     * Move a message to the trash (honoring the account's deletion settings),
     * as an undoable user action. Messages without a folder (external) and
     * messages already in the trash are left alone.
     * @param {MessageHeader} header
     */
    public static async moveToTrash(header: MessageHeader): Promise<void> {
        if (!header.folder || MailV3.isInTrash(header)) {
            return;
        }

        const messages = browser.messages as unknown as MessagesV3;

        await messages.delete([header.id], {
            deletePermanently: false,
            isUserAction: true
        });
    }

}
