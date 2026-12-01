import {getDisplayedMessage} from './content/inc/Mail';
import {saveMessageAsEml} from './content/inc/SaveEml';
import {defaultDirectories, loadSettings} from './content/inc/Settings';

/*
 * Background (MV3 event page). Listeners are registered synchronously at the
 * top level, so Thunderbird can wake the suspended background for them. No
 * state is kept in memory between events.
 */

browser.messageDisplayAction.onClicked.addListener(async(tab) => {
    if (!tab.id) {
        return;
    }

    const header = await getDisplayedMessage(tab.id);

    if (!header) {
        return;
    }

    const settings = await loadSettings();
    const chooseDirectory = defaultDirectories(settings).length > 1;

    if (settings.allow_edit_subject || chooseDirectory) {
        // The dialog loads message and settings itself, the background may be suspended meanwhile.
        await browser.windows.create({
            url: `/chrome/content/ui/savedialog.html?messageId=${header.id}`,
            type: 'popup',
            allowScriptsToClose: true,
            width: 420,
            height: settings.allow_edit_subject && chooseDirectory ? 260 : 200
        });
        return;
    }

    try {
        await saveMessageAsEml(header, settings, {subject: header.subject,
            trash: settings.move_to_trash});
    } catch (e) {
        console.error('FindNow: saving the email failed', e);
    }
});