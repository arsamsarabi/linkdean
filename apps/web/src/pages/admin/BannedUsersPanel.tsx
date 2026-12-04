import { useState, type ReactElement } from 'react'
import { Button, Checkbox, Divider, Group, Paper, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { QueryErrorAlert } from '@/components'
import { useBans, useLiftBans } from '@/hooks'
import { SettingsSkeleton } from '@/pages/settings'
import type { BanView } from '@/schemas'
import { banEndLabel } from '@/services'
import { BanEditModal } from './BanEditModal'
import { ModerationDrawer } from './ModerationDrawer'

function label(ban: BanView): string {
  return ban.display_name?.trim() || ban.email
}

/** Active bans with bulk actions, plus loading / empty / error states. */
export function BannedUsersPanel(): ReactElement {
  const bans = useBans()
  const lift = useLiftBans()
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [editing, setEditing] = useState<'reason' | 'duration' | null>(null)
  const [reviewing, setReviewing] = useState<BanView | null>(null)
  const rows = bans.data?.bans ?? []
  const selectedIds = rows.filter((b) => selected.has(b.user_id)).map((b) => b.user_id)

  function toggle(id: string): void {
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  async function unban(): Promise<void> {
    try {
      await lift.mutateAsync(selectedIds)
      notifications.show({ message: `${selectedIds.length} unbanned` })
      setSelected(new Set())
    } catch (e) {
      notifications.show({ color: 'red', message: e instanceof Error ? e.message : String(e) })
    }
  }

  if (bans.isError) {
    return (
      <Paper p="xl" withBorder>
        <QueryErrorAlert error={bans.error} onRetry={() => void bans.refetch()} />
      </Paper>
    )
  }
  if (bans.isLoading) {
    return (
      <Paper p="xl" withBorder>
        <SettingsSkeleton />
      </Paper>
    )
  }
  if (rows.length === 0) {
    return (
      <Paper p="xl" withBorder>
        <Text fw={500}>Banned users</Text>
        <Text size="sm" c="dimmed">
          No banned users.
        </Text>
      </Paper>
    )
  }

  return (
    <Paper p="xl" withBorder>
      <Stack gap="md">
        <div>
          <Text fw={500}>Banned users</Text>
          <Text size="sm" c="dimmed">
            Select accounts to unban them or change their bans.
          </Text>
        </div>
        {rows.map((ban, i) => (
          <Stack key={ban.user_id} gap="xs">
            <Group wrap="nowrap" align="flex-start" gap="sm">
              <Checkbox
                mt={2}
                aria-label={`Select ${label(ban)}`}
                checked={selected.has(ban.user_id)}
                onChange={() => toggle(ban.user_id)}
              />
              <Stack gap={2} miw={0} flex={1}>
                <Text size="sm" fw={500} truncate>
                  {label(ban)}
                </Text>
                <Text size="xs" c="dimmed" truncate>
                  {ban.email} · banned {banEndLabel(ban.ends_at)}
                </Text>
                <Text size="sm">{ban.reason}</Text>
              </Stack>
              <Button size="xs" variant="subtle" onClick={() => setReviewing(ban)}>
                Content
              </Button>
            </Group>
            {i < rows.length - 1 ? <Divider /> : null}
          </Stack>
        ))}
        {selectedIds.length > 0 ? (
          <Group gap="xs" wrap="wrap">
            <Button size="xs" loading={lift.isPending} onClick={() => void unban()}>
              Unban {selectedIds.length}
            </Button>
            <Button size="xs" variant="default" onClick={() => setEditing('duration')}>
              Change duration
            </Button>
            <Button size="xs" variant="default" onClick={() => setEditing('reason')}>
              Change reason
            </Button>
          </Group>
        ) : null}
      </Stack>
      {reviewing ? (
        <ModerationDrawer
          user={{ id: reviewing.user_id, label: label(reviewing) }}
          onClose={() => setReviewing(null)}
        />
      ) : null}
      {editing ? (
        <BanEditModal
          mode={editing}
          userIds={selectedIds}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null)
            setSelected(new Set())
          }}
        />
      ) : null}
    </Paper>
  )
}
