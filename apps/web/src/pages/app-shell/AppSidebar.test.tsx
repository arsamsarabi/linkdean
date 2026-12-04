import type { ReactNode } from 'react'
import { AppShell, MantineProvider } from '@mantine/core'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useShellUi } from '@/stores'
import { AppSidebar } from './AppSidebar'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, search, children, ...rest }: { to: string; search?: Record<string, string>; children: ReactNode }) => (
    <a href={search ? `${to}?${new URLSearchParams(search)}` : to} {...rest}>
      {children}
    </a>
  ),
}))

const folders = vi.hoisted(() => [
  { id: 'f1', name: 'Design', parent_id: null, is_hidden: false, is_vault: false, access: 'owner', shared_out: false },
  { id: 'f2', name: 'Fonts', parent_id: 'f1', is_hidden: false, is_vault: false, access: 'owner', shared_out: false },
  { id: 'f3', name: 'From Ana', parent_id: null, is_hidden: false, is_vault: false, access: 'read', shared_out: false },
  { id: 'v1', name: 'Secret', parent_id: null, is_hidden: false, is_vault: true, access: 'owner', shared_out: false },
  // Deep path for the sliding window: Work → Clients → Acme → 2024 → Q1
  { id: 'work', name: 'Work', parent_id: null, is_hidden: false, is_vault: false, access: 'owner', shared_out: false },
  {
    id: 'clients',
    name: 'Clients',
    parent_id: 'work',
    is_hidden: false,
    is_vault: false,
    access: 'owner',
    shared_out: false,
  },
  {
    id: 'acme',
    name: 'Acme',
    parent_id: 'clients',
    is_hidden: false,
    is_vault: false,
    access: 'owner',
    shared_out: false,
  },
  {
    id: 'y2024',
    name: '2024',
    parent_id: 'acme',
    is_hidden: false,
    is_vault: false,
    access: 'owner',
    shared_out: false,
  },
  { id: 'q1', name: 'Q1', parent_id: 'y2024', is_hidden: false, is_vault: false, access: 'owner', shared_out: false },
])

const unsorted = vi.hoisted(() => ({ count: 0 }))
const iconRail = vi.hoisted(() => ({ on: false }))

vi.mock('@/hooks', () => ({
  useUnsortedCount: () => ({ data: unsorted.count }),
  usePrefetchBrokenLinks: () => () => undefined,
  usePrefetchActivity: () => () => undefined,
  useCategories: () => ({ isLoading: false, data: folders }),
  useShareInvites: () => ({ data: { invites: [{ id: 'i1', rejected_at: null }] } }),
  useAppVersion: () => '0.0.12',
  useUpdateStatus: () => ({ isSuccess: false, data: undefined }),
  useSavedSearches: () => ({ isLoading: false, data: [] }),
  useCreateSavedSearch: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePatchSavedSearch: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteSavedSearch: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useExperimentalFlags: () => ({ agent_skills: false }),
  useDownloadAgentSkill: () => ({ download: vi.fn(), pending: false }),
  useOrganizations: () => ({ isLoading: false, data: [] }),
  useOrganizationTeams: () => ({ isLoading: false, data: [] }),
}))

vi.mock('@/components/organizations', () => ({
  CreateOrganizationModal: () => null,
}))

vi.mock('./useIconRail', () => ({
  useIconRail: () => iconRail.on,
}))

beforeAll(() => {
  // The sidebar's ScrollArea measures itself; jsdom has no ResizeObserver.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
  )
})

function renderSidebar(
  opts: { vaultUnlocked?: boolean; isAdmin?: boolean; pathname?: string; search?: Record<string, unknown> } = {}
) {
  return render(
    <MantineProvider env="test">
      <AppShell navbar={{ width: 248, breakpoint: 'sm' }}>
        <AppShell.Navbar>
          <AppSidebar
            pathname={opts.pathname ?? '/'}
            search={opts.search ?? {}}
            vaultUnlocked={opts.vaultUnlocked ?? false}
            isAdmin={opts.isAdmin ?? false}
          />
        </AppShell.Navbar>
      </AppShell>
    </MantineProvider>
  )
}

describe('AppSidebar', () => {
  beforeEach(() => {
    iconRail.on = false
    useShellUi.setState({ navOpen: true, navCollapsed: false })
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('links to Vaults while a vault is open', () => {
    renderSidebar({ vaultUnlocked: true })
    expect(screen.getByRole('link', { name: 'Vaults' }).getAttribute('href')).toBe('/vaults')
  })

  it('hides the Vaults link when every vault is locked', () => {
    renderSidebar()
    expect(screen.queryByRole('link', { name: 'Vaults' })).toBeNull()
  })

  it('links each quick view to the filtered library and marks the open one', () => {
    renderSidebar({ pathname: '/library', search: { flag: 'favorite' } })
    expect(screen.getByRole('link', { name: 'Reading list' }).getAttribute('href')).toBe('/library?flag=unread')
    expect(screen.getByRole('link', { name: 'Favorites' }).hasAttribute('data-active')).toBe(true)
    expect(screen.getByRole('link', { name: 'Library' }).hasAttribute('data-active')).toBe(false)
  })

  it('links the library health pages, marks the open one, and closes the phone menu', async () => {
    renderSidebar({ pathname: '/duplicates' })
    expect(screen.getByRole('link', { name: 'Broken links' }).getAttribute('href')).toBe('/broken-links')
    expect(screen.getByRole('link', { name: 'History' }).getAttribute('href')).toBe('/history')
    expect(screen.getByRole('link', { name: 'Duplicates' }).hasAttribute('data-active')).toBe(true)
    await userEvent.click(screen.getByRole('link', { name: 'Broken links' }))
    expect(useShellUi.getState().navOpen).toBe(false)
  })

  it('lists folders with Unsorted first, nests children, and leaves vault folders out', () => {
    renderSidebar({ pathname: '/library', search: { folder: 'f2' } })
    expect(screen.getByRole('link', { name: 'Unsorted' }).getAttribute('href')).toBe(
      '/library?folder=uncategorized&category=uncategorized'
    )
    expect(screen.getByRole('link', { name: 'Design' }).getAttribute('href')).toBe('/library?folder=f1')
    // The open folder's parent starts expanded, so the open folder shows and is marked.
    expect(screen.getByRole('link', { name: 'Fonts' }).hasAttribute('data-active')).toBe(true)
    expect(screen.getByRole('link', { name: /From Ana/ })).toBeTruthy()
    expect(screen.getByLabelText('Shared')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Secret' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Library' }).hasAttribute('data-active')).toBe(false)
  })

  it('shows how many bookmarks wait in Unsorted', () => {
    unsorted.count = 4
    renderSidebar({ pathname: '/library' })
    expect(screen.getByRole('link', { name: /^Unsorted.*4 unsorted$/ })).toBeTruthy()
    unsorted.count = 0
  })

  it('keeps Deleted items and settings reachable', () => {
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Deleted items' }).getAttribute('href')).toBe('/trash')
    expect(screen.getByRole('link', { name: 'Config options' }).getAttribute('href')).toBe('/settings')
  })

  it('links Admin for admins only', () => {
    renderSidebar()
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
    cleanup()
    renderSidebar({ isAdmin: true })
    expect(screen.getByRole('link', { name: 'Admin' }).getAttribute('href')).toBe('/admin')
  })

  it('links Shared, with the number of invites waiting', () => {
    renderSidebar()
    const hrefs = screen.getAllByRole('link', { name: /Shared/ }).map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('/shared')
    expect(screen.getByLabelText('1 invites waiting')).toBeTruthy()
  })

  it('always shows the folder filter and never a Show-all recent list', () => {
    renderSidebar({ pathname: '/library', search: { folder: 'f2' } })
    expect(screen.getByRole('searchbox', { name: 'Filter folders' })).toBeTruthy()
    expect(screen.queryByText(/Show all \d+ folders/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Unsorted' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Fonts' }).hasAttribute('data-active')).toBe(true)
  })

  it('slides deep folders and offers back to the parent window', () => {
    renderSidebar({ pathname: '/library', search: { folder: 'q1' } })
    expect(screen.getByRole('button', { name: 'Back to Work' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Q1' }).hasAttribute('data-active')).toBe(true)
    expect(screen.queryByRole('link', { name: 'Work' })).toBeNull()
  })

  it('filters folders by name', async () => {
    renderSidebar()
    expect(screen.getByRole('searchbox', { name: 'Filter folders' }).getAttribute('autocomplete')).toBe('off')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Filter folders' }), 'fon')
    expect(screen.getByRole('link', { name: /Fonts/ }).getAttribute('href')).toBe('/library?folder=f2')
    expect(screen.getByText('Design / Fonts')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Unsorted' })).toBeNull()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Filter folders' }), 'zzz')
    expect(screen.getByText('No folders match.')).toBeTruthy()
  })

  it('shows an icon rail of main destinations when collapsed, without folder tree labels', () => {
    iconRail.on = true
    useShellUi.setState({ navCollapsed: true })
    renderSidebar({ vaultUnlocked: true, isAdmin: true })
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('/')
    expect(screen.getByRole('link', { name: 'Library' }).getAttribute('href')).toBe('/library')
    expect(screen.getByRole('link', { name: 'Shared' }).getAttribute('href')).toBe('/shared')
    expect(screen.getByRole('link', { name: 'Categories' }).getAttribute('href')).toBe('/categories')
    expect(screen.getByRole('link', { name: 'Vaults' }).getAttribute('href')).toBe('/vaults')
    expect(screen.getByRole('link', { name: 'Deleted items' }).getAttribute('href')).toBe('/trash')
    expect(screen.getByRole('link', { name: 'Config options' }).getAttribute('href')).toBe('/settings')
    expect(screen.getByRole('link', { name: 'Admin' }).getAttribute('href')).toBe('/admin')
    expect(screen.queryByRole('button', { name: 'Folders' })).toBeNull()
    expect(screen.queryByText('Quick views')).toBeNull()
    expect(screen.queryByText('Library health')).toBeNull()
  })

  it('keeps Library health and folder sections when expanded', () => {
    renderSidebar()
    expect(screen.getByText('Library health')).toBeTruthy()
    expect(screen.getByText('Folders')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Broken links' })).toBeTruthy()
  })
})
