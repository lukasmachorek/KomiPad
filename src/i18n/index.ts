import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import cs from './cs.json';
import en from './en.json';

export type AppLanguage = 'cs' | 'en';
export type ContentLanguageFilter = 'all' | 'en' | 'cs';

const i18n = createInstance();

export function initI18n(initialLanguage: AppLanguage = 'cs') {
  if (!i18n.isInitialized) {
    void i18n.use(initReactI18next).init({
      resources: {
        cs: { translation: cs },
        en: { translation: en },
      },
      lng: initialLanguage,
      fallbackLng: 'en',
      interpolation: {
        escapeValue: false,
      },
    });
  }
  return i18n;
}

export function setAppLanguage(lang: AppLanguage) {
  if (i18n.isInitialized && i18n.language !== lang) {
    void i18n.changeLanguage(lang);
  }
}

export default i18n;
