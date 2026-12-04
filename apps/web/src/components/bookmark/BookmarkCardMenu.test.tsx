import { MantineProvider } from '@mantine/core'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BookmarkCardMenu } from './BookmarkCardMenu'

const base = {
  url: 'https://example.com',
  canWrite: true,
  socialEnabled: false,
  onOpenSocial: () => undefined,
  onEdit: () => undefined,
  onDelete: () => undefined,
  onArchive: () => undefined,
}

describe('BookmarkCardMenu Remove archive', () => {
  afterEach(cleanup)

  it('shows Remove archive when onRemoveArchive is set and calls it', async () => {
    const onRemoveArchive = vi.fn()
    render(
      <MantineProvider env="test">
        <BookmarkCardMenu {...base} onRemoveArchive={onRemoveArchive} />
      </MantineProvider>
    )
    await userEvent.click(screen.getByRole('button', { name: /actions/i }))
    const item = await screen.findByRole('menuitem', { name: /remove archive/i })
    await userEvent.click(item)
    expect(onRemoveArchive).toHaveBeenCalledOnce()
  })

  it('hides Remove archive when onRemoveArchive is omitted', async () => {
    render(
      <MantineProvider env="test">
        <BookmarkCardMenu {...base} />
      </MantineProvider>
    )
    await userEvent.click(screen.getByRole('button', { name: /actions/i }))
    expect(await screen.findByRole('menuitem', { name: /archive…/i })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: /remove archive/i })).toBeNull()
  })
})
