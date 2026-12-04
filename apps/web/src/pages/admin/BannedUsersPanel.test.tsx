import { MantineProvider } from '@mantine/core'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BannedUsersPanel } from './BannedUsersPanel'

const hooks = vi.hoisted(() => ({
  bans: [] as unknown[],
  isLoading: false,
  isError: false,
  error: null as Error | null,
  refetch: vi.fn(),
  lift: vi.fn().mockResolvedValue({}),
  change: vi.fn().mockResolvedValue({}),
}))

vi.mock('@/hooks', () => ({
  useBans: () => ({
    data: { bans: hooks.bans },
    isLoading: hooks.isLoading,
    isError: hooks.isError,
    error: hooks.error,
    refetch: hooks.refetch,
  }),
  useLiftBans: () => ({ mutateAsync: hooks.lift, isPending: false }),
  useChangeBans: () => ({ mutateAsync: hooks.change, isPending: false }),
}))
vi.mock('./ModerationDrawer', () => ({ ModerationDrawer: () => null }))
vi.mock('@mantine/notifications', () => ({ notifications: { show: vi.fn() } }))

const ban = (user_id: string, name: string) => ({
  user_id,
  email: `${user_id}@example.com`,
  display_name: name,
  is_admin: false,
  reason: 'Spam',
  ends_at: null,
  created_at: '2026-11-01T00:00:00Z',
})

function renderPanel() {
  return render(
    <MantineProvider env="test">
      <BannedUsersPanel />
    </MantineProvider>
  )
}

describe('BannedUsersPanel', () => {
  afterEach(() => {
    cleanup()
    hooks.bans = []
    hooks.isLoading = false
    hooks.isError = false
    hooks.error = null
    hooks.lift.mockClear()
    hooks.change.mockClear()
    hooks.refetch.mockClear()
  })

  it('shows a loading skeleton while bans load', () => {
    hooks.isLoading = true
    const { container } = renderPanel()
    expect(container.querySelector('.mantine-Skeleton-root, [class*="Skeleton"]')).toBeTruthy()
  })

  it('shows an empty state when nobody is banned', () => {
    hooks.bans = []
    renderPanel()
    expect(screen.getByText('Banned users')).toBeTruthy()
    expect(screen.getByText('No banned users.')).toBeTruthy()
  })

  it('shows an error with retry when the ban list fails', async () => {
    hooks.isError = true
    hooks.error = new Error('ban list down')
    renderPanel()
    expect(screen.getByText(/ban list down/i)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /^retry$/i }))
    expect(hooks.refetch).toHaveBeenCalled()
  })

  it('unbans only the selected accounts', async () => {
    hooks.bans = [ban('a', 'Ana'), ban('b', 'Ben')]
    renderPanel()
    await userEvent.click(screen.getByLabelText('Select Ben'))
    await userEvent.click(screen.getByRole('button', { name: 'Unban 1' }))
    expect(hooks.lift).toHaveBeenCalledWith(['b'])
  })

  it('changes the reason across the selection', async () => {
    hooks.bans = [ban('a', 'Ana'), ban('b', 'Ben')]
    renderPanel()
    await userEvent.click(screen.getByLabelText('Select Ana'))
    await userEvent.click(screen.getByLabelText('Select Ben'))
    await userEvent.click(screen.getByRole('button', { name: 'Change reason' }))
    await userEvent.type(await screen.findByRole('textbox', { name: /Reason/ }), 'Abuse')
    await userEvent.click(screen.getByRole('button', { name: 'Apply to 2' }))
    expect(hooks.change).toHaveBeenCalledWith({ user_ids: ['a', 'b'], reason: 'Abuse' })
  })
})
