import type { ReactNode } from 'react'
import { MantineProvider } from '@mantine/core'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MobileTabBar } from '@/pages/app-shell/MobileTabBar'
import { en, i18n } from './index'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, search, children, ...rest }: { to: string; search?: Record<string, unknown>; children: ReactNode }) => {
    const q = search
      ? new URLSearchParams(
          Object.entries(search)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)])
        ).toString()
      : ''
    return (
      <a href={q ? `${to}?${q}` : to} {...rest}>
        {children}
      </a>
    )
  },
}))

describe('i18n catalog wiring', () => {
  afterEach(async () => {
    cleanup()
    // Restore the default en catalog after mutation tests.
    i18n.addResourceBundle('en', 'nav', en.nav, true, true)
    await i18n.changeLanguage('en')
  })

  it('serves auth and nav copy from the en catalog', () => {
    expect(i18n.t('auth:signIn')).toBe(en.auth.signIn)
    expect(i18n.t('nav:library')).toBe(en.nav.library)
    expect(i18n.t('nav:tabs.home')).toBe(en.nav.tabs.home)
  })

  it('renders MobileTabBar labels from the catalog wrapper', async () => {
    i18n.addResourceBundle(
      'en',
      'nav',
      {
        tabs: {
          ariaLabel: 'Tabs',
          home: 'CatalogHome',
          library: 'CatalogLibrary',
          add: 'CatalogAdd',
          search: 'CatalogSearch',
          me: 'CatalogMe',
        },
      },
      true,
      true
    )
    await i18n.changeLanguage('en')

    render(
      <MantineProvider env="test">
        <MobileTabBar pathname="/" folder={undefined} />
      </MantineProvider>
    )

    expect(screen.getByRole('link', { name: 'CatalogHome' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'CatalogLibrary' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'CatalogAdd' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'CatalogSearch' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'CatalogMe' })).toBeTruthy()
  })
})
