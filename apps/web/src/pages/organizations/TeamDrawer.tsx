import { useState, type ReactElement } from 'react'
import { Button, Drawer, Stack, Textarea, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPicker } from '@/components/icon-picker'
import { useCreateOrganizationTeam, usePatchOrganizationTeam } from '@/hooks'
import { useDrawerClosesOnEscape, useDrawerSize, useSyncDuringRender } from '@/hooks/render'
import { isCategoryIconKey, type CategoryIconKey } from '@/lib'
import type { TeamView } from '@/schemas'

type Props = {
  opened: boolean
  organizationId: string
  team: TeamView | null
  onClose: () => void
}

export function TeamDrawer({ opened, organizationId, team, onClose }: Props): ReactElement {
  const closeOnEscape = useDrawerClosesOnEscape()
  const drawerSize = useDrawerSize()
  const createTeam = useCreateOrganizationTeam(organizationId)
  const patchTeam = usePatchOrganizationTeam(organizationId)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [icon, setIcon] = useState<CategoryIconKey | null>(null)

  useSyncDuringRender([opened, team], () => {
    if (!opened) return
    setName(team?.name ?? '')
    setDescription(team?.description ?? '')
    setIcon(isCategoryIconKey(team?.icon) ? team.icon : null)
  })

  const pending = createTeam.isPending || patchTeam.isPending

  function save(): void {
    const body = {
      name: name.trim(),
      description: description.trim() || null,
      icon,
    }
    if (!body.name) return

    const options = {
      onSuccess: () => {
        notifications.show({ message: team ? 'Team updated' : 'Team created' })
        onClose()
      },
      onError: (error: Error) => notifications.show({ color: 'red', message: String(error) }),
    }

    if (team) {
      patchTeam.mutate({ teamId: team.id, body }, options)
    } else {
      createTeam.mutate(body, options)
    }
  }

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      closeOnEscape={closeOnEscape}
      title={team ? 'Edit team' : 'New team'}
      position="right"
      size={drawerSize}
      padding="lg"
    >
      <Stack gap="md">
        <IconPicker value={icon} onChange={setIcon} />
        <TextInput label="Name" value={name} onChange={(event) => setName(event.currentTarget.value)} data-autofocus />
        <Textarea
          label="Description"
          value={description}
          onChange={(event) => setDescription(event.currentTarget.value)}
          minRows={4}
        />
        <Button loading={pending} disabled={!name.trim()} onClick={save}>
          {team ? 'Save changes' : 'Create team'}
        </Button>
      </Stack>
    </Drawer>
  )
}
