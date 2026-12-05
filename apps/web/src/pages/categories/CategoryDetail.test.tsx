import type { ReactNode } from 'react'
import { MantineProvider } from '@mantine/core'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Category } from '@/schemas'
import { CategoryDetail } from './CategoryDetail'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, search, children, ...rest }: { to: string; search?: Record<string, string>; children: ReactNode }) => (
    <a href={search ? `${to}?${new URLSearchParams(search)}` : to} {...rest}>
      {children}
    </a>
  ),
}))

const base: Category = {
  id: 'c1',
  parent_id: null,
  name: 'Design',
  is_hidden: false,
  visibility: 'private',
  is_vault: false,
  position: 0,
  access: 'owner',
  shared_out: false,
  shared_with: [],
}

const actions = {
  onEdit: vi.fn(),
  onNewSubcategory: vi.fn(),
  onShare: vi.fn(),
  onDuplicate: vi.fn(),
  onMoveToVault: vi.fn(),
  onSocial: vi.fn(),
  onDelete: vi.fn(),
  duplicatePending: false,
}

function renderDetail(category: Category): void {
  render(
    <MantineProvider env="test">
      <CategoryDetail
        category={category}
        ancestors={[]}
        subcategories={[]}
        childCounts={new Map()}
        onSelect={vi.fn()}
        actions={actions}
      />
    </MantineProvider>
  )
}

async function openActions(): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'Category actions' }))
}

afterEach(cleanup)

describe('CategoryDetail', () => {
  it('keeps Open in library visible and puts other owner actions in a menu', async () => {
    renderDetail(base)
    expect(screen.getByRole('link', { name: 'Open in library' }).getAttribute('href')).toBe('/library?folder=c1')
    for (const name of ['Edit', 'New subcategory', 'Share', 'Duplicate', 'Move to vault', 'Delete']) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
    await openActions()
    for (const name of ['Edit', 'New subcategory', 'Share', 'Duplicate', 'Move to vault', 'Delete']) {
      expect(await screen.findByRole('menuitem', { name })).toBeTruthy()
    }
  })

  it('leaves a read-only share with duplicate and comments only', async () => {
    renderDetail({ ...base, access: 'read' })
    await openActions()
    expect(await screen.findByRole('menuitem', { name: 'Duplicate' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Likes & comments' })).toBeTruthy()
    for (const name of ['Edit', 'New subcategory', 'Share', 'Move to vault', 'Delete']) {
      expect(screen.queryByRole('menuitem', { name })).toBeNull()
    }
  })
})
