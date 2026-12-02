import { type ReactElement, type ReactNode } from 'react'
import { AppShell, Badge, Box, NavLink, ScrollArea, Stack, Text } from '@mantine/core'
import {
  IconBookmark,
  IconBooks,
  IconCopy,
  IconFolders,
  IconHistory,
  IconLayoutDashboard,
  IconLinkOff,
  IconLock,
  IconPin,
  IconSettings,
  IconShield,
  IconStar,
  IconTrash,
  IconUsers,
} from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { usePrefetchActivity, usePrefetchBrokenLinks, useShareInvites } from '@/hooks'
import { asStringList, type FlagKey } from '@/lib'
import { useShellUi } from '@/stores'
import classes from './AppShell.module.css'
import { SidebarFolders } from './SidebarFolders'
import { EXACT } from './sidebarLinks'
import { SidebarRail } from './SidebarRail'
import { SidebarSavedSearches } from './SidebarSavedSearches'
import { SidebarVersion } from './SidebarVersion'
import { useIconRail } from './useIconRail'
import { WorkspaceSwitcher } from './WorkspaceSwitcher'

const iconProps = { size: 18, stroke: 1.5 } as const

const QUICK_VIEWS: { flag: FlagKey; labelKey: 'readingList' | 'favorites' | 'pinned'; Icon: typeof IconStar }[] = [
  { flag: 'unread', labelKey: 'readingList', Icon: IconBookmark },
  { flag: 'favorite', labelKey: 'favorites', Icon: IconStar },
  { flag: 'pinned', labelKey: 'pinned', Icon: IconPin },
]

type Props = {
  pathname: string
  search: Record<string, unknown>
  vaultUnlocked: boolean
  isAdmin: boolean
}

function Group({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <Stack gap={2}>
      <Text size="xs" fw={600} c="dimmed" tt="uppercase" px="sm" pt="sm" pb={4} className={classes.groupLabel}>
        {label}
      </Text>
      {children}
    </Stack>
  )
}

/**
 * Primary navigation. A fixed column on wide screens; on phones the burger slides it in, and
 * any choice closes it again.
 */
export function AppSidebar({ pathname, search, vaultUnlocked, isAdmin }: Props): ReactElement {
  const { t } = useTranslation('nav')
  const closeNav = useShellUi((s) => s.closeNav)
  const iconRail = useIconRail()
  const prefetchBroken = usePrefetchBrokenLinks()
  const prefetchHistory = usePrefetchActivity()
  const invites = useShareInvites()
  const pendingInvites = (invites.data?.invites ?? []).filter((i) => !i.rejected_at).length

  const onLibrary = pathname.startsWith('/library')
  const flags = onLibrary ? asStringList(search.flag) : []
  const folder = onLibrary && typeof search.folder === 'string' && search.folder !== 'all' ? search.folder : undefined
  const plainLibrary = onLibrary && flags.length === 0 && !folder

  if (iconRail) {
    return <SidebarRail pathname={pathname} search={search} vaultUnlocked={vaultUnlocked} isAdmin={isAdmin} />
  }

  return (
    <>
      <AppShell.Section grow component={ScrollArea} py="md">
        <WorkspaceSwitcher />
        <Stack gap={2}>
          <NavLink
            component={Link}
            activeOptions={EXACT}
            to="/"
            label={t('dashboard')}
            leftSection={<IconLayoutDashboard {...iconProps} />}
            active={pathname === '/'}
            onClick={closeNav}
          />
          <NavLink
            component={Link}
            activeOptions={EXACT}
            to="/library"
            label={t('library')}
            leftSection={<IconBooks {...iconProps} />}
            active={plainLibrary}
            onClick={closeNav}
          />
          <NavLink
            component={Link}
            activeOptions={EXACT}
            to="/shared"
            label={t('shared')}
            leftSection={<IconUsers {...iconProps} />}
            rightSection={
              pendingInvites > 0 ? (
                <Badge size="sm" circle aria-label={t('invitesWaiting', { count: pendingInvites })}>
                  {pendingInvites}
                </Badge>
              ) : null
            }
            active={pathname === '/shared'}
            onClick={closeNav}
          />
          <NavLink
            component={Link}
            activeOptions={EXACT}
            to="/categories"
            label={t('categories')}
            leftSection={<IconFolders {...iconProps} />}
            active={pathname === '/categories'}
            onClick={closeNav}
          />
          {vaultUnlocked ? (
            <NavLink
              component={Link}
              activeOptions={EXACT}
              to="/vaults"
              label={t('vaults')}
              leftSection={<IconLock {...iconProps} />}
              active={pathname === '/vaults' || pathname.startsWith('/vaults/')}
              onClick={closeNav}
            />
          ) : null}
        </Stack>

        <Group label={t('quickViews')}>
          {QUICK_VIEWS.map(({ flag, labelKey, Icon }) => (
            <NavLink
              key={flag}
              renderRoot={(props) => <Link {...props} to="/library" search={{ flag }} activeOptions={EXACT} />}
              label={t(labelKey)}
              leftSection={<Icon {...iconProps} />}
              active={flags.length === 1 && flags[0] === flag}
              onClick={closeNav}
            />
          ))}
        </Group>

        <SidebarFolders activeFolder={folder} onNavigate={closeNav} />

        <SidebarSavedSearches onNavigate={closeNav} />

        <Group label={t('libraryHealth')}>
          <NavLink
            component={Link}
            activeOptions={EXACT}
            to="/broken-links"
            label={t('brokenLinks')}
            leftSection={<IconLinkOff {...iconProps} />}
            active={pathname === '/broken-links'}
            onClick={closeNav}
            onMouseEnter={prefetchBroken}
            onFocus={prefetchBroken}
          />
          <NavLink
            component={Link}
            activeOptions={EXACT}
            to="/duplicates"
            label={t('duplicates')}
            leftSection={<IconCopy {...iconProps} />}
            active={pathname === '/duplicates'}
            onClick={closeNav}
          />
          <NavLink
            component={Link}
            activeOptions={EXACT}
            to="/history"
            label={t('history')}
            leftSection={<IconHistory {...iconProps} />}
            active={pathname === '/history'}
            onClick={closeNav}
            onMouseEnter={prefetchHistory}
            onFocus={prefetchHistory}
          />
        </Group>
      </AppShell.Section>

      <AppShell.Section py="sm" className={classes.footer}>
        <Stack gap={2}>
          <NavLink
            component={Link}
            activeOptions={EXACT}
            to="/trash"
            label={t('deletedItems')}
            leftSection={<IconTrash {...iconProps} />}
            active={pathname === '/trash'}
            onClick={closeNav}
          />
          <NavLink
            component={Link}
            activeOptions={EXACT}
            to="/settings"
            label={t('configOptions')}
            leftSection={<IconSettings {...iconProps} />}
            active={pathname === '/settings'}
            onClick={closeNav}
          />
          {isAdmin ? (
            <NavLink
              component={Link}
              activeOptions={EXACT}
              to="/admin"
              label={t('admin')}
              leftSection={<IconShield {...iconProps} />}
              active={pathname === '/admin'}
              onClick={closeNav}
            />
          ) : null}
          <Box px="sm" pt="xs">
            <SidebarVersion isAdmin={isAdmin} />
          </Box>
        </Stack>
      </AppShell.Section>
    </>
  )
}
