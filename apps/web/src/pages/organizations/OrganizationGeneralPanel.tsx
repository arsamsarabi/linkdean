import { useState, type ReactElement } from 'react'
import { Button, Grid, Stack, Textarea, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPicker } from '@/components/icon-picker'
import { useOrganization, usePatchOrganization } from '@/hooks'
import { useSyncDuringRender } from '@/hooks/render'
import { isCategoryIconKey, type CategoryIconKey } from '@/lib'

type Props = {
  organizationId: string
}

export function OrganizationGeneralPanel({ organizationId }: Props): ReactElement {
  const organization = useOrganization(organizationId)
  const patchOrganization = usePatchOrganization(organizationId)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [icon, setIcon] = useState<CategoryIconKey | null>(null)

  useSyncDuringRender([organization.data?.description, organization.data?.icon, organization.data?.name], () => {
    if (!organization.data) return
    setName(organization.data.name)
    setDescription(organization.data.description ?? '')
    setIcon(isCategoryIconKey(organization.data.icon) ? organization.data.icon : null)
  })

  function save(): void {
    const nextName = name.trim()
    if (!nextName) return

    patchOrganization.mutate(
      {
        name: nextName,
        description: description.trim() || null,
        icon,
      },
      {
        onSuccess: () => notifications.show({ message: 'Organization settings saved' }),
        onError: (error) => notifications.show({ color: 'red', message: String(error) }),
      }
    )
  }

  return (
    <Grid gap="xl" align="flex-start">
      <Grid.Col span={{ base: 12, md: 5 }}>
        <IconPicker value={icon} onChange={setIcon} />
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 7 }}>
        <Stack gap="md">
          <TextInput label="Name" value={name} onChange={(event) => setName(event.currentTarget.value)} />
          <Textarea
            label="Description"
            value={description}
            onChange={(event) => setDescription(event.currentTarget.value)}
            minRows={4}
          />
          <Button loading={patchOrganization.isPending} disabled={!name.trim()} onClick={save}>
            Save
          </Button>
        </Stack>
      </Grid.Col>
    </Grid>
  )
}
