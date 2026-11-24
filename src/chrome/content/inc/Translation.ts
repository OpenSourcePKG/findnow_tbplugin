/**
 * Translate all elements with a data-i18n key. data-i18n-target="title" sets
 * the title attribute instead of the text content.
 */
export const translatePage = (): void => {
    for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
        const translation = browser.i18n.getMessage(element.dataset.i18n ?? '');

        if (element.dataset.i18nTarget === 'title') {
            element.title = translation;
        } else {
            element.insertAdjacentText('beforeend', translation);
        }
    }
};