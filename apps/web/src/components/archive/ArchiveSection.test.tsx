import type { ReactNode } from 'react'
import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ArchiveSection } from './ArchiveSection'

const del = vi.hoisted(() => ({ isPending: false, mutateAsync: vi.fn().mockResolvedValue({ ok: true }) }))

vi.mock('@/hooks', async (orig) => ({
  ...(await orig<typeof import('@/hooks')>()),
  useArchivesEnabled: () => true,
  useArchives: () => ({
    data: [
      {
        format: 'html',
        status: 'ready',
        available: true,
        captured_at: '2026-11-03T10:00:00Z',
        bytes: 1200,
      },
    ],
    isLoading: false,
  }),
  useDeleteArchives: () => del,
  useMe: () => ({ data: { settings: { archive_formats: ['html'] } } }),
  useRequestArchive: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useBulkArchive: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

function show() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <MantineProvider env="test">
        <ArchiveSection bookmarkId="b1" canWrite />
      </MantineProvider>
    </QueryClientProvider>
  )
}

describe('ArchiveSection Remove archive', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('labels the action Remove archive and confirms then deletes', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: /remove archive/i }))
    expect(screen.getByText(/remove archived copies of this bookmark\?/i)).toBeTruthy()
    const confirm = screen.getAllByRole('button', { name: /^remove archive$/i }).at(-1)!
    await userEvent.click(confirm)
    expect(del.mutateAsync).toHaveBeenCalledWith('b1')
  })
})
