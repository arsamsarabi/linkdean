import { useEffect, useRef, useState, type ReactElement } from 'react'
import { ActionIcon, Button, Group, Loader, Text, Tooltip } from '@mantine/core'
import { useHotkeys } from '@mantine/hooks'
import {
  IconArchive,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconExternalLink,
  IconMinus,
  IconPictureInPicture,
  IconTrash,
  IconWindowMaximize,
  IconX,
} from '@tabler/icons-react'
import { REMOVE_ARCHIVE_LABEL, RemoveArchiveConfirm } from '@/components/archive'
import { ARCHIVE_IFRAME_SANDBOX, archiveFileUrl, primaryArchiveFormat } from '@/lib'
import type { ArchiveFormat } from '@/schemas'
import { usePeekUi, type PeekMode, type PeekTarget } from '@/stores'
import styles from './PeekPanel.module.css'

/** No allow-same-origin / allow-top-navigation: peeked pages cannot touch the session. */
export const PEEK_IFRAME_SANDBOX = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox'

const EMBED_TIMEOUT_MS = 4000

export function PeekPanel(): ReactElement | null {
  const target = usePeekUi((s) => s.target)
  const mode = usePeekUi((s) => s.mode)
  const close = usePeekUi((s) => s.close)

  useHotkeys([['Escape', () => close()]])

  if (!target) return null

  return <PeekPanelChrome key={`${target.bookmarkId}:${target.url}`} target={target} mode={mode} />
}

type ChromeProps = {
  target: PeekTarget
  mode: PeekMode
}

function PeekPanelChrome({ target, mode }: ChromeProps): ReactElement {
  const close = usePeekUi((s) => s.close)
  const maximize = usePeekUi((s) => s.maximize)
  const minimize = usePeekUi((s) => s.minimize)
  const restore = usePeekUi((s) => s.restore)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const embedTimerRef = useRef<number | null>(null)
  const [liveFailed, setLiveFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [removeArchiveOpen, setRemoveArchiveOpen] = useState(false)

  const archiveFormat = primaryArchiveFormat(target.archiveFormats ?? [])
  const canRemoveArchive = !!target.archived && target.canWrite !== false

  function clearPeekArchive(): void {
    usePeekUi.setState((s) => (s.target ? { target: { ...s.target, archived: false, archiveFormats: [] } } : {}))
  }

  useEffect(() => {
    embedTimerRef.current = window.setTimeout(() => {
      embedTimerRef.current = null
      setLoading(false)
      setLiveFailed(true)
    }, EMBED_TIMEOUT_MS)
    return () => {
      if (embedTimerRef.current != null) {
        window.clearTimeout(embedTimerRef.current)
        embedTimerRef.current = null
      }
    }
  }, [])

  function clearEmbedTimer(): void {
    if (embedTimerRef.current != null) {
      window.clearTimeout(embedTimerRef.current)
      embedTimerRef.current = null
    }
  }

  function markLiveFailed(): void {
    clearEmbedTimer()
    setLiveFailed(true)
    setLoading(false)
  }

  function onFrameLoad(): void {
    const frame = iframeRef.current
    if (!frame) return
    try {
      const href = frame.contentWindow?.location.href
      // about:blank after a load usually means the browser refused the embed.
      if (!href || href === 'about:blank') {
        markLiveFailed()
        return
      }
      // Readable non-blank href: live embed succeeded.
      clearEmbedTimer()
      setLiveFailed(false)
      setLoading(false)
    } catch {
      // Opaque cross-origin (or error page): cannot prove success; leave the fail timer running.
      setLoading(false)
    }
  }

  function openInNewTab(): void {
    window.open(target.url, '_blank', 'noopener,noreferrer')
  }

  function detach(): void {
    const w = Math.min(1100, window.screen.availWidth)
    const h = Math.min(800, window.screen.availHeight)
    window.open(target.url, '_blank', `noopener,noreferrer,width=${w},height=${h}`)
    close()
  }

  const panelClass =
    mode === 'maximized' ? styles.panelMaximized : mode === 'minimized' ? styles.panelMinimized : styles.panelOpen

  const title = target.title.trim() || 'Untitled'
  const showArchive = liveFailed && archiveFormat != null
  const showFallback = liveFailed && archiveFormat == null

  return (
    <div
      className={`${styles.panel} ${panelClass}`}
      role="dialog"
      aria-modal={mode === 'maximized'}
      aria-label={`Peek: ${title}`}
    >
      <div className={styles.header}>
        <Text className={styles.title} lineClamp={1} title={title}>
          {title}
        </Text>
        <div className={styles.controls}>
          {mode === 'minimized' ? (
            <Tooltip label="Restore">
              <ActionIcon variant="subtle" color="gray" aria-label="Restore peek" onClick={restore}>
                <IconWindowMaximize size={16} stroke={1.5} />
              </ActionIcon>
            </Tooltip>
          ) : (
            <Tooltip label="Minimize">
              <ActionIcon variant="subtle" color="gray" aria-label="Minimize peek" onClick={minimize}>
                <IconMinus size={16} stroke={1.5} />
              </ActionIcon>
            </Tooltip>
          )}
          {mode === 'maximized' ? (
            <Tooltip label="Restore size">
              <ActionIcon variant="subtle" color="gray" aria-label="Restore peek size" onClick={restore}>
                <IconArrowsMinimize size={16} stroke={1.5} />
              </ActionIcon>
            </Tooltip>
          ) : (
            <Tooltip label="Maximize">
              <ActionIcon variant="subtle" color="gray" aria-label="Maximize peek" onClick={maximize}>
                <IconArrowsMaximize size={16} stroke={1.5} />
              </ActionIcon>
            </Tooltip>
          )}
          <Tooltip label="Detach">
            <ActionIcon variant="subtle" color="gray" aria-label="Detach peek" onClick={detach}>
              <IconPictureInPicture size={16} stroke={1.5} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Open in new tab">
            <ActionIcon variant="subtle" color="gray" aria-label="Open in new tab" onClick={openInNewTab}>
              <IconExternalLink size={16} stroke={1.5} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Close">
            <ActionIcon variant="subtle" color="gray" aria-label="Close peek" onClick={close}>
              <IconX size={16} stroke={1.5} />
            </ActionIcon>
          </Tooltip>
        </div>
      </div>

      {mode === 'minimized' ? null : (
        <div className={styles.body}>
          {showArchive && archiveFormat ? (
            <ArchivePeekBody
              bookmarkId={target.bookmarkId}
              format={archiveFormat}
              title={title}
              canRemove={canRemoveArchive}
              onRemove={() => setRemoveArchiveOpen(true)}
            />
          ) : showFallback ? (
            <div className={styles.fallback}>
              {target.previewUrl ? (
                <div className={styles.fallbackPreview}>
                  <img src={target.previewUrl} alt="" />
                </div>
              ) : null}
              <Text fw={600}>{title}</Text>
              {target.description ? (
                <Text size="sm" c="dimmed" lineClamp={4}>
                  {target.description}
                </Text>
              ) : (
                <Text size="sm" c="dimmed">
                  This site cannot be shown inside Linkdean.
                </Text>
              )}
              <Group gap="xs" justify="center">
                {target.archived ? (
                  <Button
                    component="a"
                    href={`/archive/${target.bookmarkId}`}
                    leftSection={<IconArchive size={14} stroke={1.5} />}
                  >
                    Open archived copy
                  </Button>
                ) : null}
                {canRemoveArchive ? (
                  <Button
                    color="red"
                    variant="light"
                    leftSection={<IconTrash size={14} stroke={1.5} />}
                    onClick={() => setRemoveArchiveOpen(true)}
                  >
                    {REMOVE_ARCHIVE_LABEL}
                  </Button>
                ) : null}
                <Button
                  component="a"
                  href={target.url}
                  target="_blank"
                  rel="noreferrer"
                  variant={target.archived ? 'default' : 'filled'}
                  leftSection={<IconExternalLink size={14} stroke={1.5} />}
                >
                  Open in new tab
                </Button>
              </Group>
            </div>
          ) : (
            <>
              <iframe
                ref={iframeRef}
                className={styles.frame}
                title={title}
                src={target.url}
                sandbox={PEEK_IFRAME_SANDBOX}
                referrerPolicy="no-referrer"
                onLoad={onFrameLoad}
              />
              {loading ? (
                <div className={styles.loading}>
                  <Loader type="dots" color="violet" />
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
      <RemoveArchiveConfirm
        bookmarkId={target.bookmarkId}
        opened={removeArchiveOpen}
        onClose={() => setRemoveArchiveOpen(false)}
        onRemoved={clearPeekArchive}
      />
    </div>
  )
}

function ArchivePeekBody({
  bookmarkId,
  format,
  title,
  canRemove,
  onRemove,
}: {
  bookmarkId: string
  format: ArchiveFormat
  title: string
  canRemove: boolean
  onRemove: () => void
}): ReactElement {
  const src = archiveFileUrl(bookmarkId, format)
  return (
    <div className={styles.archiveWrap}>
      <div className={styles.archiveBanner} role="status">
        <IconArchive size={14} stroke={1.5} aria-hidden />
        <Text size="xs" fw={600}>
          Archived copy
        </Text>
        <Button
          component="a"
          href={`/archive/${bookmarkId}`}
          size="compact-xs"
          variant="subtle"
          className={styles.archiveBannerLink}
        >
          Open full archive
        </Button>
        {canRemove ? (
          <Button size="compact-xs" variant="subtle" color="red" onClick={onRemove}>
            {REMOVE_ARCHIVE_LABEL}
          </Button>
        ) : null}
      </div>
      {format === 'pdf' ? (
        // No sandbox: it would stop the browser's PDF viewer. Same as ArchivePage.
        <iframe className={styles.frame} title={`Archived PDF: ${title}`} src={src} />
      ) : (
        <iframe
          className={styles.frame}
          title={`Archived copy: ${title}`}
          src={src}
          sandbox={ARCHIVE_IFRAME_SANDBOX}
          referrerPolicy="no-referrer"
        />
      )}
    </div>
  )
}
