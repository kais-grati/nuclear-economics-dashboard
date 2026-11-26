import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import it from './it.json';
import en from './en.json';

function initialLocale(): 'it' | 'en' {
  try {
    const stored = window.localStorage.getItem('ni-locale');
    return stored === 'en' ? 'en' : 'it';
  } catch {
    return 'it';
  }
}

void i18n.use(initReactI18next).init({
  resources: {
    it: { translation: it },
    en: { translation: en },
  },
  lng: typeof window === 'undefined' ? 'it' : initialLocale(),
  fallbackLng: 'it',
  supportedLngs: ['it', 'en'],
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
