import {BrowsingContext, Components as C, ExtensionMail, nsIFile, Services as S} from 'mozilla-webext-types';
import {IFindnow, SaveToOptions} from './IFindnow';

declare const Components: C;
declare const Services: S;
declare const ExtensionAPI: any;

const {classes: Cc, interfaces: Ci} = Components;

/**
 * nsIFileOutputStream flags: PR_WRONLY (0x02) | PR_CREATE_FILE (0x08) | PR_TRUNCATE (0x20).
 */
const WRITE_CREATE_TRUNCATE = 0x2A;

/**
 * An nsIFile for a path (the file does not need to exist).
 * @param {string} path
 * @returns {nsIFile}
 */
const toFile = (path: string): nsIFile => {
    const file = Cc['@mozilla.org/file/local;1'].createInstance(Ci.nsIFile);

    file.initWithPath(path);

    return file;
};

/**
 * Browsing context of the most recent open window, used as parent of the file picker.
 * @returns {BrowsingContext|null}
 */
const getParentContext = (): BrowsingContext|null => {
    const recent = Services.wm.getMostRecentWindow(null) as any;

    if (recent && !recent.closed && recent.browsingContext) {
        return recent.browsingContext;
    }

    const windows = Services.wm.getEnumerator('');

    while (windows.hasMoreElements()) {
        const win = windows.getNext();

        if (win && !win.closed && win.browsingContext) {
            return win.browsingContext;
        }
    }

    return null;
};

/**
 * FindNow Experiment API: file system access the WebExtension APIs do not offer.
 */
export default class implementation extends ExtensionAPI {

    public extension!: ExtensionMail;

    public getAPI(): {findnow: IFindnow;} {
        return {
            findnow: {

                showDirectoryPicker: async(defaultPath: string, dlgTitle: string, btnTitle: string): Promise<string|null> => {
                    const parent = getParentContext();

                    if (!parent) {
                        console.error('FindNow: no window for the directory picker');
                        return null;
                    }

                    const fp = Cc['@mozilla.org/filepicker;1'].createInstance(Ci.nsIFilePicker);

                    fp.init(parent, dlgTitle, Ci.nsIFilePicker.modeGetFolder);

                    if (btnTitle !== '') {
                        fp.okButtonLabel = btnTitle;
                    }

                    if (defaultPath !== '') {
                        try {
                            const dir = toFile(defaultPath);

                            if (dir.exists() && dir.isDirectory()) {
                                fp.displayDirectory = dir;
                            }
                        } catch (e) {
                            console.warn('FindNow: invalid default directory', defaultPath, e);
                        }
                    }

                    const result = await new Promise((resolve) => {
                        fp.open(resolve);
                    });

                    return result === Ci.nsIFilePicker.returnOK ? fp.file.path : null;
                },

                existPath: async(path: string): Promise<boolean> => {
                    try {
                        return path.trim() !== '' && toFile(path).exists();
                    } catch (e) {
                        console.warn('FindNow: invalid path', path, e);
                        return false;
                    }
                },

                saveTo: async(messageId: number, options: SaveToOptions): Promise<boolean> => {
                    if (!this.extension.messageManager.get(messageId)) {
                        return false;
                    }

                    try {
                        const stream = Cc['@mozilla.org/network/file-output-stream;1'].createInstance(Ci.nsIFileOutputStream);

                        stream.init(toFile(options.savefile), WRITE_CREATE_TRUNCATE, 0o664, 0);
                        stream.write(options.content, options.content.length);
                        stream.close();

                        return true;
                    } catch (e) {
                        console.error('FindNow: writing the file failed', options.savefile, e);
                        return false;
                    }
                }

            }
        };
    }

}