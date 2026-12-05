import { MantineProvider } from '@mantine/core'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { DeleteTeamModal } from './DeleteTeamModal'
import { OrganizationTeamsPanel } from './OrganizationTeamsPanel'

const archiveTeam = vi.fn()
const createTeam = vi.fn()
const deleteTeam = vi.fn()
const patchTeam = vi.fn()
const restoreTeam = vi.fn()
const unarchiveTeam = vi.fn()

const teams = [
  {
    id: '00000000-0000-0000-0000-000000000010',
    organization_id: '00000000-0000-0000-0000-000000000001',
    name: 'General',
    description: null,
    icon: null,
    is_default: true,
    archived_at: null,
    deleted_at: null,
    role: 'maintainer' as const,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000011',
    organization_id: '00000000-0000-0000-0000-000000000001',
    name: 'Research',
    description: 'Shared research links.',
    icon: null,
    is_default: false,
    archived_at: null,
    deleted_at: null,
    role: 'maintainer' as const,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000012',
    organization_id: '00000000-0000-0000-0000-000000000001',
    name: 'Old projects',
    description: null,
    icon: null,
    is_default: false,
    archived_at: null,
    deleted_at: '2026-12-01T00:00:00Z',
    role: 'maintainer' as const,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
]

vi.mock('@/hooks', () => ({
  useArchiveTeam: () => ({ isPending: false, mutate: archiveTeam }),
  useCreateOrganizationTeam: () => ({ isPending: false, mutate: createTeam }),
  useDeleteTeam: () => ({ isPending: false, mutate: deleteTeam }),
  useOrganization: () => ({
    data: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Acme',
      role: 'owner',
    },
  }),
  useOrganizationTeams: (_id: string, options: { includeDeleted?: boolean }) => ({
    data: teams,
    isError: false,
    isLoading: false,
    refetch: vi.fn(),
    options,
  }),
  usePatchOrganizationTeam: () => ({ isPending: false, mutate: patchTeam }),
  useRestoreTeam: () => ({ isPending: false, mutate: restoreTeam }),
  useUnarchiveTeam: () => ({ isPending: false, mutate: unarchiveTeam }),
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
  vi.clearAllMocks()
})

function renderPanel(): void {
  render(
    <MantineProvider env="test">
      <OrganizationTeamsPanel organizationId="00000000-0000-0000-0000-000000000001" />
    </MantineProvider>
  )
}

describe('OrganizationTeamsPanel', () => {
  it('shows New team to an owner and only Edit for the default team', () => {
    renderPanel()

    expect(screen.getByRole('button', { name: 'New team' })).toBeVisible()
    const defaultRow = screen.getByRole('row', { name: /General default/i })
    expect(within(defaultRow).getAllByRole('button')).toHaveLength(1)
    expect(within(defaultRow).getByRole('button', { name: 'Edit General' })).toBeVisible()
  })

  it('shows Restore for a soft-deleted team', () => {
    renderPanel()

    const deletedRow = screen.getByRole('row', { name: /Old projects deleted/i })
    expect(within(deletedRow).getByRole('button', { name: 'Restore Old projects' })).toBeVisible()
  })
})

describe('DeleteTeamModal', () => {
  it('requires a disposition before confirming deletion', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(
      <MantineProvider env="test">
        <DeleteTeamModal opened teamName="Research" loading={false} onClose={vi.fn()} onConfirm={onConfirm} />
      </MantineProvider>
    )

    const confirm = screen.getByRole('button', { name: 'Delete team' })
    expect(confirm).toBeDisabled()
    expect(screen.getByText(/Members stay in the organization/i)).toBeVisible()
    expect(screen.getByText(/Personal libraries are untouched/i)).toBeVisible()

    await user.click(screen.getByRole('radio', { name: /Move into General/i }))
    expect(confirm).toBeEnabled()
    await user.click(confirm)

    expect(onConfirm).toHaveBeenCalledWith('move_to_default')
  })
})
