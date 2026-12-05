import type { ReactElement } from 'react'
import { notifications } from '@mantine/notifications'
import { ConfirmModal } from '@/components/confirm-modal'
import { useDeleteArchives } from '@/hooks'

export const REMOVE_ARCHIVE_LABEL = 'Remove archive'
export const REMOVE_ARCHIVE_TITLE = 'Remove archive?'
export const REMOVE_ARCHIVE_BODY = 'Remove archived copies of this bookmark?'

type Props = {
  bookmarkId: string
  opened: boolean
  onClose: () => void
  /** Called after a successful delete (e.g. clear Peek archive state). */
  onRemoved?: () => void
}

/** Confirm + delete every archived copy for a bookmark. */
export function RemoveArchiveConfirm({ bookmarkId, opened, onClose, onRemoved }: Props): ReactElement {
  const del = useDeleteArchives()

  async function onConfirm(): Promise<void> {
    try {
      await del.mutateAsync(bookmarkId)
      onClose()
      onRemoved?.()
      notifications.show({ message: 'Archive removed' })
    } catch (e) {
      notifications.show({ color: 'red', message: e instanceof Error ? e.message : String(e) })
    }
  }

  return (
    <ConfirmModal
      opened={opened}
      onClose={onClose}
      onConfirm={() => void onConfirm()}
      title={REMOVE_ARCHIVE_TITLE}
      body={REMOVE_ARCHIVE_BODY}
      confirmLabel={REMOVE_ARCHIVE_LABEL}
      loading={del.isPending}
    />
  )
}
