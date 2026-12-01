import {MessageHeader, MessageList} from 'mozilla-webext-types';

/*
 * Manifest V3 message APIs. The bundled mozilla-webext-types package still
 * describes the MV2 API, so the MV3 signatures used here are declared locally.
 */

type MessagesV3 = {
    getRaw(messageId: number, options: {data_format: 'BinaryString';}): Promise<string>;
    delete(messageIds: number[], options: {deletePermanently?: boolean; isUserAction?: boolean;}): Promise<void>;
};

type MessageDisplayV3 = {
    getDisplayedMessages(tabId?: number): Promise<{messages: MessageHeader[];}>;
};

/**
 * In MV3 the folder `type` was replaced by the `specialUse` array.
 */
type MailFolderV3 = {
    specialUse?: string[];
};

const messagesV3 = (): MessagesV3 => browser.messages as unknown as MessagesV3;

/**
 * The messages displayed in a tab (several in the multi-message summary).
 * @param {number} tabId
 * @returns {MessageHeader[]}
 */
export const getDisplayedMessages = async(tabId: number): Promise<MessageHeader[]> => {
    const display = browser.messageDisplay as unknown as MessageDisplayV3;
    const {messages} = await display.getDisplayedMessages(tabId);

    return messages;
};

/**
 * All messages of a (paginated) message list, e.g. the selected messages
 * passed to a menu click.
 * @param {MessageList} list
 * @returns {MessageHeader[]}
 */
export const getAllMessages = async(list: MessageList): Promise<MessageHeader[]> => {
    const messages = [...list.messages];
    let {id} = list;

    // pages must be fetched one after the other
    while (id) {
        // eslint-disable-next-line no-await-in-loop
        const page = await browser.messages.continueList(id);

        messages.push(...page.messages);
        ({id} = page);
    }

    return messages;
};

/**
 * The complete subject from the message headers. MessageHeader.subject lacks
 * the "Re:" prefix, so the header from the full message is preferred.
 * @param {MessageHeader} header
 * @returns {string}
 */
export const getFullSubject = async(header: MessageHeader): Promise<string> => {
    const full = await browser.messages.getFull(header.id);
    const subjects = full.headers?.subject as string[]|undefined;

    return subjects?.[0] ?? header.subject;
};

/**
 * The raw RFC 822 source of a message as a binary string.
 * @param {number} messageId
 * @returns {string}
 */
export const getRawMessage = async(messageId: number): Promise<string> => messagesV3().getRaw(messageId, {data_format: 'BinaryString'});

/**
 * Move a message to the trash (honoring the account's deletion settings) as an
 * undoable user action. External messages and messages already in the trash
 * are left alone.
 * @param {MessageHeader} header
 */
export const moveToTrash = async(header: MessageHeader): Promise<void> => {
    const folder = header.folder as unknown as MailFolderV3|undefined;

    if (!folder || folder.specialUse?.includes('trash')) {
        return;
    }

    await messagesV3().delete([header.id], {deletePermanently: false,
        isUserAction: true});
};