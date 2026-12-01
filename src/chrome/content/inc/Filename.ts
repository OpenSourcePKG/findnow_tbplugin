import {MessageHeader} from 'mozilla-webext-types';

/**
 * Longest file path (directory + name) the add-on writes.
 */
const MAX_PATH_LENGTH = 249;

/**
 * Longest subject part of a file name.
 */
const MAX_SUBJECT_LENGTH = 50;

const pad = (n: number): string => `${n}`.padStart(2, '0');

/**
 * Message date as "YYYY-MM-DD" or "YYYY-MM-DD hh-mm-ss".
 * @param {Date} date
 * @param {boolean} withTime
 * @returns {string}
 */
export const formatDate = (date: Date, withTime: boolean): string => {
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

    return withTime ? `${day} ${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}` : day;
};

/**
 * Replace control characters and characters not allowed in file names.
 * @param {string} str
 * @returns {string}
 */
// eslint-disable-next-line no-control-regex
export const sanitizeFilename = (str: string): string => str.replace(/[\x00-\x1F/\\:,<>*?"|]/gu, '_');

/**
 * Build the .eml file name (without extension) for a message:
 * "<date> <abbreviation> <subject>[ (<counter>)]-<message id>".
 * @param {MessageHeader} header
 * @param {string} subject
 * @param {string} dirPath - Destination directory, limits the name length.
 * @param {object} options
 * @param {boolean} options.withTime - Add the time to the date.
 * @param {string} options.abbreviation - Prefix for the subject, '' for none.
 * @param {number} [options.counter] - Number of the message when several share one name.
 * @returns {string}
 */
export const buildFilename = (
    header: MessageHeader,
    subject: string,
    dirPath: string,
    options: {withTime: boolean; abbreviation: string; counter?: number;}
): string => {
    const abbreviation = options.abbreviation.trim();
    const fullSubject = abbreviation ? `${abbreviation} ${subject.trim()}` : subject.trim();
    const counter = options.counter === undefined ? '' : ` (${options.counter})`;
    const name = `${formatDate(header.date, options.withTime)} ${sanitizeFilename(fullSubject.substring(0, MAX_SUBJECT_LENGTH))}${counter}-${header.id}`;

    return name.substring(0, MAX_PATH_LENGTH - dirPath.length);
};

/**
 * Join a directory and a relative name with the platform's path separator.
 * @param {string} dir
 * @param {string} name
 * @returns {string}
 */
export const joinPath = async(dir: string, name: string): Promise<string> => {
    const {os} = await browser.runtime.getPlatformInfo();
    const separator = os === 'win' ? '\\' : '/';

    return `${dir.replace(/[\\/]+$/u, '')}${separator}${name.replace(/^[\\/]+/u, '')}`;
};