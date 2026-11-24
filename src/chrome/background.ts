import {FindnowBrowser} from './api/findnow/FindnowBrowser';
import {Settings} from './content/inc/Settings';
import {EmlSaver} from './content/inc/Mail/EmlSaver';
import {MailV3} from './content/inc/Mail/MailV3';
import {Debug} from './content/inc/Utils/Debug';
import {WindowEditsubject} from './content/inc/Window/WindowEditsubject';

declare const browser: FindnowBrowser;

/**
 * Background (MV3 event page). Listeners are registered synchronously at the
 * top level, so Thunderbird can wake the suspended background for them. No
 * state is kept in memory between events.
 */
browser.messageDisplayAction.onClicked.addListener(async(tab) => {
    if (Debug.is()) {
        console.log(`Findnow::background: message display action in tab ${tab.id}`);
    }

    if (!tab.id) {
        return;
    }

    const header = await MailV3.getDisplayedMessage(tab.id);

    if (!header) {
        return;
    }

    const settings = await new Settings().get();

    if (settings.allow_edit_subject) {
        await WindowEditsubject.open(header.id);
        return;
    }

    try {
        await EmlSaver.save(header, settings, header.subject, settings.move_to_trash);
    } catch (e) {
        console.error('Findnow::background: saving the email failed', e);
    }
});
