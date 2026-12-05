import { useState, type ReactElement } from 'react'
import { Button, Group, Modal, Radio, Stack, Text } from '@mantine/core'
import { useSyncDuringRender } from '@/hooks/render'

export type TeamDeleteDisposition = 'move_to_default' | 'soft_delete'

type Props = {
  opened: boolean
  teamName: string
  loading: boolean
  onClose: () => void
  onConfirm: (disposition: TeamDeleteDisposition) => void
}

export function DeleteTeamModal({ opened, teamName, loading, onClose, onConfirm }: Props): ReactElement {
  const [disposition, setDisposition] = useState<TeamDeleteDisposition | null>(null)

  useSyncDuringRender([opened, teamName], () => {
    setDisposition(null)
  })

  return (
    <Modal opened={opened} onClose={onClose} title={`Delete ${teamName}`} centered>
      <Stack gap="md">
        <Text size="sm">
          Members stay in the organization. Personal libraries are untouched regardless of which option you choose.
        </Text>
        <Radio.Group
          label="What should happen to this team?"
          value={disposition}
          onChange={(value) => setDisposition(value as TeamDeleteDisposition)}
        >
          <Stack gap="sm" mt="xs">
            <Radio
              value="move_to_default"
              label="Move into General"
              description="Move the team’s shared content into General, then delete the team."
            />
            <Radio
              value="soft_delete"
              label="Soft-delete for 30 days"
              description="Keep the team recoverable during a 30-day grace period."
            />
          </Stack>
        </Radio.Group>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button
            color="red"
            loading={loading}
            disabled={!disposition}
            onClick={() => {
              if (disposition) onConfirm(disposition)
            }}
          >
            Delete team
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
