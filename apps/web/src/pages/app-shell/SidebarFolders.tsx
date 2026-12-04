import { useState, type ReactElement } from 'react'
import { Badge, CloseButton, Group, NavLink, Skeleton, Stack, Text, TextInput, UnstyledButton } from '@mantine/core'
import { IconChevronLeft, IconFolder, IconInbox, IconSearch, IconUsers } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { useCategories, useUnsortedCount } from '@/hooks'
import { buildCategoryTree, CategoryIcon, filterFolders, isCategoryIconKey, type CatNode } from '@/lib'
import type { Category } from '@/schemas'
import { FOLDER_UNCATEGORIZED } from '@/services'
import classes from './AppShell.module.css'
import { MAX_VISIBLE_DEPTH, parentOf, pathTo, subtreeAt, visibleChildren, windowRootId } from './folderWindow'
import { EXACT } from './sidebarLinks'

const iconProps = { size: 18, stroke: 1.5 } as const

type Props = {
  /** The open library folder, if the library is showing one. */
  activeFolder: string | undefined
  onNavigate: () => void
}

function containsFolder(node: CatNode, id: string | undefined): boolean {
  return !!id && (node.cat.id === id || node.children.some((c) => containsFolder(c, id)))
}

function folderIcon(cat: Category): ReactElement {
  return isCategoryIconKey(cat.icon) ? <CategoryIcon icon={cat.icon} {...iconProps} /> : <IconFolder {...iconProps} />
}

function sharedMark(cat: Category): ReactElement | null {
  const shared = cat.access !== 'owner' || cat.shared_out
  return shared ? <IconUsers size={14} stroke={1.5} aria-label="Shared" color="var(--mantine-color-dimmed)" /> : null
}

function categoryName(roots: CatNode[], id: string): string {
  return pathTo(roots, id).at(-1)?.cat.name ?? 'Parent'
}

/** One folder, without its subfolders: filtered lists are flat. */
function FlatFolderLink({
  cat,
  description,
  activeFolder,
  onNavigate,
}: { cat: Category; description?: string } & Props): ReactElement {
  return (
    <NavLink
      renderRoot={(props) => <Link {...props} to="/library" search={{ folder: cat.id }} activeOptions={EXACT} />}
      label={cat.name}
      description={description}
      leftSection={folderIcon(cat)}
      rightSection={sharedMark(cat)}
      active={activeFolder === cat.id}
      onClick={onNavigate}
    />
  )
}

type TreeProps = Props & {
  node: CatNode
  depth: number
  showAll: ReadonlySet<string>
  onShowAll: (id: string) => void
  onDrill: (id: string) => void
}

function FolderLink({ node, activeFolder, onNavigate, depth, showAll, onShowAll, onDrill }: TreeProps): ReactElement {
  const expanded = showAll.has(node.cat.id)
  const { shown, hidden } = visibleChildren(node.children, expanded)
  const atCap = depth >= MAX_VISIBLE_DEPTH
  const canDrill = atCap && node.children.length > 0

  const childLinks =
    !atCap && shown.length > 0
      ? shown.map((c) => (
          <FolderLink
            key={c.cat.id}
            node={c}
            activeFolder={activeFolder}
            onNavigate={onNavigate}
            depth={depth + 1}
            showAll={showAll}
            onShowAll={onShowAll}
            onDrill={onDrill}
          />
        ))
      : undefined

  return (
    <>
      <NavLink
        renderRoot={(props) => <Link {...props} to="/library" search={{ folder: node.cat.id }} activeOptions={EXACT} />}
        label={node.cat.name}
        leftSection={folderIcon(node.cat)}
        rightSection={sharedMark(node.cat)}
        active={activeFolder === node.cat.id}
        defaultOpened={!atCap && node.children.length > 0 && containsFolder(node, activeFolder)}
        childrenOffset={14}
        onClick={onNavigate}
      >
        {childLinks}
      </NavLink>
      {!atCap && hidden > 0 ? (
        <UnstyledButton className={classes.moreFolders} onClick={() => onShowAll(node.cat.id)}>
          <Text size="xs" c="dimmed" px="sm" py={4}>
            Show {hidden} more…
          </Text>
        </UnstyledButton>
      ) : null}
      {canDrill ? (
        <UnstyledButton
          className={classes.moreFolders}
          aria-label={`Show folders in ${node.cat.name}`}
          onClick={() => onDrill(node.cat.id)}
        >
          <Text size="xs" c="dimmed" px="sm" py={4}>
            Show folders inside…
          </Text>
        </UnstyledButton>
      ) : null}
    </>
  )
}

/**
 * Always-on folder tree with a sliding three-level window, sibling Show more, and ‹ Parent.
 * Vault folders live on Vaults.
 */
export function SidebarFolders({ activeFolder, onNavigate }: Props): ReactElement {
  const cats = useCategories()
  const [query, setQuery] = useState('')
  const [manualRoot, setManualRoot] = useState<string | null>(null)
  const [showAll, setShowAll] = useState<ReadonlySet<string>>(() => new Set())
  const unsortedCount = useUnsortedCount().data ?? 0

  const folders = (cats.data || []).filter((c) => !c.is_vault && !c.deleted_at)
  const roots = buildCategoryTree(folders)
  const matches = filterFolders(folders, query)
  const filtering = query.trim() !== ''

  const effectiveRoot = windowRootId(roots, manualRoot, activeFolder)
  const windowChildren = effectiveRoot ? (subtreeAt(roots, effectiveRoot)[0]?.children ?? []) : roots
  const backParentId = effectiveRoot ? parentOf(roots, effectiveRoot) : null

  const unsorted = (
    <NavLink
      renderRoot={(props) => (
        <Link
          {...props}
          to="/library"
          search={{ folder: FOLDER_UNCATEGORIZED, category: FOLDER_UNCATEGORIZED }}
          activeOptions={EXACT}
        />
      )}
      label="Unsorted"
      leftSection={<IconInbox {...iconProps} />}
      rightSection={
        unsortedCount > 0 ? (
          <Badge size="sm" variant="light" color="gray" radius="sm" aria-label={`${unsortedCount} unsorted`}>
            {unsortedCount > 999 ? '999+' : unsortedCount}
          </Badge>
        ) : undefined
      }
      active={activeFolder === FOLDER_UNCATEGORIZED}
      onClick={onNavigate}
    />
  )

  let body: ReactElement
  if (cats.isLoading) {
    body = (
      <Stack gap={6} px="sm">
        <Skeleton height={20} />
        <Skeleton height={20} />
      </Stack>
    )
  } else if (filtering) {
    body =
      matches.length > 0 ? (
        <>
          {matches.map(({ cat, path }) => (
            <FlatFolderLink
              key={cat.id}
              cat={cat}
              description={path !== cat.name ? path : undefined}
              activeFolder={activeFolder}
              onNavigate={onNavigate}
            />
          ))}
        </>
      ) : (
        <Text size="sm" c="dimmed" px="sm" py={6}>
          No folders match.
        </Text>
      )
  } else {
    const topHidden = visibleChildren(windowChildren, showAll.has(effectiveRoot ?? '__roots__'))
    body = (
      <>
        {unsorted}
        {effectiveRoot ? (
          <UnstyledButton
            className={classes.moreFolders}
            aria-label={backParentId ? `Back to ${categoryName(roots, backParentId)}` : 'Back to all folders'}
            onClick={() => setManualRoot(backParentId)}
          >
            <Group gap={6} px="sm" py={4} wrap="nowrap">
              <IconChevronLeft size={14} stroke={1.5} aria-hidden />
              <Text size="sm">{effectiveRoot ? categoryName(roots, effectiveRoot) : 'Folders'}</Text>
            </Group>
          </UnstyledButton>
        ) : null}
        {topHidden.shown.map((n) => (
          <FolderLink
            key={n.cat.id}
            node={n}
            activeFolder={activeFolder}
            onNavigate={onNavigate}
            depth={1}
            showAll={showAll}
            onShowAll={(id) => setShowAll((prev) => new Set(prev).add(id))}
            onDrill={setManualRoot}
          />
        ))}
        {topHidden.hidden > 0 ? (
          <UnstyledButton
            className={classes.moreFolders}
            onClick={() => setShowAll((prev) => new Set(prev).add(effectiveRoot ?? '__roots__'))}
          >
            <Text size="xs" c="dimmed" px="sm" py={4}>
              Show {topHidden.hidden} more…
            </Text>
          </UnstyledButton>
        ) : null}
      </>
    )
  }

  return (
    <Stack gap={2}>
      <Group justify="space-between" wrap="nowrap" px="sm" pt="sm" pb={4}>
        <Text size="xs" fw={600} c="dimmed" tt="uppercase" className={classes.groupLabel}>
          Folders
        </Text>
      </Group>
      <TextInput
        size="xs"
        mx="sm"
        mb={4}
        type="search"
        name="folder-filter"
        autoComplete="off"
        data-1p-ignore
        data-lpignore="true"
        placeholder="Filter folders"
        aria-label="Filter folders"
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && query) {
            e.stopPropagation()
            setQuery('')
          }
        }}
        leftSection={<IconSearch size={14} stroke={1.5} />}
        rightSection={query ? <CloseButton size="sm" aria-label="Clear filter" onClick={() => setQuery('')} /> : null}
      />
      <Stack gap={2} id="sidebar-folders">
        {body}
      </Stack>
    </Stack>
  )
}
