import {BrowsingContext, Components as C, ExtensionMail, nsIFile, Services as S} from 'mozilla-webext-types';
import {IFindnow, SaveToOptions} from './IFindnow';

declare const Components: C;
declare const Services: S;
declare const ExtensionAPI: any;
declare const ChromeUtils: {
    registerWindowActor(name: string, options: object): void;
    unregisterWindowActor(name: string): void;
};

const {classes: Cc, interfaces: Ci} = Components;

/**
 * nsIFileOutputStream flags: PR_WRONLY (0x02) | PR_CREATE_FILE (0x08) | PR_TRUNCATE (0x20).
 */
const WRITE_CREATE_TRUNCATE = 0x2A;

/**
 * Name of the fullscreen JSWindowActor pair (FullscreenParent.ts / FullscreenChild.ts).
 */
const FULLSCREEN_ACTOR = 'FindnowFullscreen';

/**
 * chrome:// package of the actor modules: JSWindowActor modules need a
 * chrome:// or resource:// URL, which content processes can load as well.
 */
const CHROME_PACKAGE = 'findnow';

/**
 * Registration of the chrome:// package (null while the actor is not registered).
 */
let chromeHandle: {destruct(): void;}|null = null;

/**
 * Unregister the fullscreen actor and the chrome:// package, if registered.
 */
const unregisterFullscreen = (): void => {
    if (chromeHandle) {
        ChromeUtils.unregisterWindowActor(FULLSCREEN_ACTOR);
        chromeHandle.destruct();
        chromeHandle = null;
    }
};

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

    /**
     * Add-on disabled, updated or uninstalled: remove the fullscreen actor.
     * Its modules stay cached until Thunderbird restarts.
     */
    public onShutdown(): void {
        unregisterFullscreen();
    }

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

                setFullscreenPages: async(matches: string[]): Promise<void> => {
                    unregisterFullscreen();

                    if (matches.length === 0) {
                        return;
                    }

                    const aomStartup = Cc['@mozilla.org/addons/addon-manager-startup;1'].getService(Ci.amIAddonManagerStartup);
                    const manifestUri = Services.io.newURI(this.extension.rootURI.resolve('manifest.json'));
                    const base = `chrome://${CHROME_PACKAGE}/content/`;

                    chromeHandle = aomStartup.registerChrome(manifestUri, [['content', CHROME_PACKAGE, 'chrome/api/findnow/']]);

                    try {
                        ChromeUtils.registerWindowActor(FULLSCREEN_ACTOR, {
                            parent: {esModuleURI: `${base}FullscreenParent.sys.mjs`},
                            child: {
                                esModuleURI: `${base}FullscreenChild.sys.mjs`,
                                events: {
                                    'MozDOMFullscreen:Request': {},
                                    'MozDOMFullscreen:Exit': {},
                                    'MozDOMFullscreen:Exited': {}
                                }
                            },
                            // top-level FindNow pages only
                            matches,
                            allFrames: false
                        });
                    } catch (e) {
                        chromeHandle.destruct();
                        chromeHandle = null;
                        console.error('FindNow: registering the fullscreen support failed', e);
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