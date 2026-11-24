import {MessageHeader} from 'mozilla-webext-types';
import {FindnowBrowser} from '../../../api/findnow/FindnowBrowser';
import {SubjectBuilder} from '../Subject/SubjectBuilder';
import {SubjectBuilderFormat} from '../Subject/SubjectBuilderFormat';
import {FindnowOptions} from '../Types/FindnowOptions';
import {Folder} from '../Utils/Folder';
import {Path} from '../Utils/Path';
import {MailV3} from './MailV3';

declare const browser: FindnowBrowser;

/**
 * Save a message as .eml file into the file system.
 */
export class EmlSaver {

    /**
     * Ask for the destination folder, save the message and optionally move it
     * to the trash.
     * @param {MessageHeader} header
     * @param {FindnowOptions} settings
     * @param {string} subject - Subject used for the file name.
     * @param {boolean} moveToTrash
     * @returns {boolean} true when the file was written.
     */
    public static async save(
        header: MessageHeader,
        settings: FindnowOptions,
        subject: string,
        moveToTrash: boolean
    ): Promise<boolean> {
        const fileDest = await Folder.getSaveFolder(settings);

        if (fileDest === '') {
            return false;
        }

        const filename = await SubjectBuilder.buildFilename(header.id, {
            subject,
            dirPath: fileDest,
            filenames_toascii: true,
            cutFilename: true,
            use_abbreviation: settings.use_filename_abbreviation,
            abbreviation: settings.filename_abbreviation,
            add_time_to_name: settings.export_filenames_addtime,
            cutSubject: true,
            filenameFormat: SubjectBuilderFormat.SIMPLE,
            use_iso_date: true,
            pattern: ''
        });

        const newfile = await Path.join(fileDest, `${filename}.eml`);
        const msgContent = await MailV3.getRaw(header.id);

        const saved = await browser.findnow.saveTo(header.id, {
            savefile: newfile,
            content: msgContent
        });

        if (saved && moveToTrash) {
            await MailV3.moveToTrash(header);
        }

        return saved;
    }

}
