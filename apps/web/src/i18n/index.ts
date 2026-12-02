import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './locales/en'

/**
 * App i18n. Call `import '@/i18n'` once at startup (main + Vitest setup).
 * Components: `const { t } = useTranslation('auth' | 'nav')`, then `t('key')`.
 * New locale packs (Phase B): add `locales/<lng>.ts` and register under `resources`.
 */
void i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  defaultNS: 'nav',
  ns: ['auth', 'nav'],
  resources: {
    en: {
      auth: en.auth,
      nav: en.nav,
    },
  },
  interpolation: { escapeValue: false },
  returnNull: false,
})

export { en, i18n }
export default i18n
