/**
 * Default English catalog. Phase A ships `en` only; Phase B adds sibling locale modules
 * and registers them in `src/i18n/index.ts`.
 *
 * Add a string: put the key here, then `t('key')` (or `t('ns:key')`) in the component.
 * Prefer short dotted keys grouped by surface (`tabs.home`, `signIn`, …).
 */
export const en = {
  auth: {
    tagline: 'Sign in to your bookmarks.',
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    forgotPassword: 'Forgot password?',
    forgotPasswordAskAdmin: 'Forgot your password? Ask your admin for a reset link.',
    continueWithCompanySso: 'Continue with company SSO',
    signInWithPasskey: 'Sign in with a passkey',
    createAccount: 'Create an account',
    or: 'or',
    ssoFailedTitle: 'Single sign-on failed',
    ssoConnected: 'Single sign-on connected',
    passkeyFailed: 'That passkey did not work. Try another sign-in.',
    noCompanySso: 'No company single sign-on for that email domain.',
    bootstrapFailedTitle: 'Failed to check bootstrap status',
    pendingOidcLink: 'An account already uses {{email}}. Sign in with its password to connect single sign-on.',
    pendingOidcLinkHint: "Don't know this account's password? Ask your admin.",
    companySsoTerms: 'Needed to create an account with company single sign-on.',
    ssoTerms: 'Needed to create an account with single sign-on.',
    signInToOrg: 'Sign in to {{name}}',
    signInWithProvider: 'Sign in with {{provider}}',
  },
  nav: {
    dashboard: 'Dashboard',
    library: 'Library',
    shared: 'Shared',
    categories: 'Categories',
    vaults: 'Vaults',
    readingList: 'Reading list',
    favorites: 'Favorites',
    pinned: 'Pinned',
    quickViews: 'Quick views',
    libraryHealth: 'Library health',
    brokenLinks: 'Broken links',
    duplicates: 'Duplicates',
    history: 'History',
    deletedItems: 'Deleted items',
    configOptions: 'Config options',
    admin: 'Admin',
    invitesWaiting: '{{count}} invites waiting',
    tabs: {
      ariaLabel: 'Tabs',
      home: 'Home',
      library: 'Library',
      add: 'Add',
      search: 'Search',
      me: 'Me',
    },
  },
} as const

export type EnCatalog = typeof en
