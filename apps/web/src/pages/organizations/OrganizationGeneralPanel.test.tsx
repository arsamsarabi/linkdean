import { MantineProvider } from '@mantine/core'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { OrganizationGeneralPanel } from './OrganizationGeneralPanel'

const patchOrganization = vi.fn()

vi.mock('@/hooks', () => ({
  useOrganization: () => ({
    data: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Acme',
      description: 'Keeps useful links together.',
      icon: null,
      role: 'owner',
      deleted_at: null,
      invite_links_enabled: false,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  }),
  usePatchOrganization: () => ({
    isPending: false,
    mutate: patchOrganization,
  }),
}))

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
  )
})

afterEach(() => {
  cleanup()
  patchOrganization.mockReset()
})

describe('OrganizationGeneralPanel', () => {
  it('renders the organization name and saves profile changes', async () => {
    const user = userEvent.setup()
    render(
      <MantineProvider env="test">
        <OrganizationGeneralPanel organizationId="00000000-0000-0000-0000-000000000001" />
      </MantineProvider>
    )

    const name = screen.getByRole('textbox', { name: 'Name' })
    expect(name).toHaveValue('Acme')
    expect(screen.getByRole('button', { name: 'Save' })).toBeVisible()

    await user.clear(name)
    await user.type(name, 'Acme Research')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(patchOrganization).toHaveBeenCalledWith(
      {
        name: 'Acme Research',
        description: 'Keeps useful links together.',
        icon: null,
      },
      expect.any(Object)
    )
  })
})
