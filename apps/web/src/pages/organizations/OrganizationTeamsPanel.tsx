import { useState, type ReactElement } from 'react'
import { Button, Group, Loader, Stack, Table, Text, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus, IconTrash } from '@tabler/icons-react'
import { QueryErrorAlert } from '@/components'
import {
  useArchiveTeam,
  useDeleteTeam,
  useOrganization,
  useOrganizationTeams,
  useRestoreTeam,
  useUnarchiveTeam,
} from '@/hooks'
import { CategoryIcon } from '@/lib'
import type { TeamView } from '@/schemas'
import { DeleteTeamModal, type TeamDeleteDisposition } from './DeleteTeamModal'
import { TeamDrawer } from './TeamDrawer'

type Props = {
  organizationId: string
}

export function OrganizationTeamsPanel({ organizationId }: Props): ReactElement {
  const organization = useOrganization(organizationId)
  const teams = useOrganizationTeams(organizationId, { includeDeleted: true })
  const archiveTeam = useArchiveTeam(organizationId)
  const unarchiveTeam = useUnarchiveTeam(organizationId)
  const deleteTeam = useDeleteTeam(organizationId)
  const restoreTeam = useRestoreTeam(organizationId)
  const [drawerOpened, setDrawerOpened] = useState(false)
  const [editingTeam, setEditingTeam] = useState<TeamView | null>(null)
  const [deletingTeam, setDeletingTeam] = useState<TeamView | null>(null)

  const canManage = organization.data?.role === 'owner' || organization.data?.role === 'admin'

  function notifyError(error: Error): void {
    notifications.show({ color: 'red', message: String(error) })
  }

  function edit(team: TeamView): void {
    setEditingTeam(team)
    setDrawerOpened(true)
  }

  function create(): void {
    setEditingTeam(null)
    setDrawerOpened(true)
  }

  function confirmDelete(disposition: TeamDeleteDisposition): void {
    if (!deletingTeam) return
    deleteTeam.mutate(
      { teamId: deletingTeam.id, disposition },
      {
        onSuccess: () => {
          setDeletingTeam(null)
          notifications.show({
            message: disposition === 'move_to_default' ? 'Team content moved to General' : 'Team deleted',
          })
        },
        onError: notifyError,
      }
    )
  }

  if (teams.isError) {
    return <QueryErrorAlert error={teams.error} onRetry={() => void teams.refetch()} />
  }

  if (teams.isLoading) {
    return <Loader size="sm" />
  }

  return (
    <>
      <Stack gap="md">
        <Group justify="space-between">
          <div>
            <Title order={4}>Teams</Title>
            <Text size="sm" c="dimmed">
              Organize shared libraries and members into teams.
            </Text>
          </div>
          {canManage ? (
            <Button leftSection={<IconPlus size={16} />} onClick={create}>
              New team
            </Button>
          ) : null}
        </Group>

        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Team</Table.Th>
              <Table.Th>Status</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {(teams.data ?? []).map((team) => {
              const status = team.deleted_at
                ? 'Deleted'
                : team.archived_at
                  ? 'Archived'
                  : team.is_default
                    ? 'Default'
                    : 'Active'
              return (
                <Table.Tr key={team.id}>
                  <Table.Td>
                    <Group gap="sm" wrap="nowrap">
                      <CategoryIcon icon={team.icon} size={20} stroke={1.5} />
                      <div>
                        <Text fw={600}>{team.name}</Text>
                        {team.description ? (
                          <Text size="xs" c="dimmed">
                            {team.description}
                          </Text>
                        ) : null}
                      </div>
                    </Group>
                  </Table.Td>
                  <Table.Td>{status}</Table.Td>
                  <Table.Td>
                    {canManage ? (
                      <Group gap="xs" justify="flex-end">
                        {team.deleted_at ? (
                          <Button
                            size="xs"
                            variant="light"
                            aria-label={`Restore ${team.name}`}
                            loading={restoreTeam.isPending}
                            onClick={() =>
                              restoreTeam.mutate(team.id, {
                                onSuccess: () => notifications.show({ message: 'Team restored' }),
                                onError: notifyError,
                              })
                            }
                          >
                            Restore
                          </Button>
                        ) : (
                          <>
                            <Button
                              size="xs"
                              variant="light"
                              aria-label={`Edit ${team.name}`}
                              onClick={() => edit(team)}
                            >
                              Edit
                            </Button>
                            {!team.is_default ? (
                              <>
                                <Button
                                  size="xs"
                                  variant="light"
                                  aria-label={`${team.archived_at ? 'Restore' : 'Archive'} ${team.name}`}
                                  loading={team.archived_at ? unarchiveTeam.isPending : archiveTeam.isPending}
                                  onClick={() => {
                                    const mutation = team.archived_at ? unarchiveTeam : archiveTeam
                                    mutation.mutate(team.id, {
                                      onSuccess: () =>
                                        notifications.show({
                                          message: team.archived_at ? 'Team restored' : 'Team archived',
                                        }),
                                      onError: notifyError,
                                    })
                                  }}
                                >
                                  {team.archived_at ? 'Restore' : 'Archive'}
                                </Button>
                                <Button
                                  size="xs"
                                  color="red"
                                  variant="light"
                                  leftSection={<IconTrash size={14} />}
                                  aria-label={`Delete ${team.name}`}
                                  onClick={() => setDeletingTeam(team)}
                                >
                                  Delete
                                </Button>
                              </>
                            ) : null}
                          </>
                        )}
                      </Group>
                    ) : null}
                  </Table.Td>
                </Table.Tr>
              )
            })}
          </Table.Tbody>
        </Table>
      </Stack>

      <TeamDrawer
        opened={drawerOpened}
        organizationId={organizationId}
        team={editingTeam}
        onClose={() => setDrawerOpened(false)}
      />
      <DeleteTeamModal
        opened={!!deletingTeam}
        teamName={deletingTeam?.name ?? ''}
        loading={deleteTeam.isPending}
        onClose={() => setDeletingTeam(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
