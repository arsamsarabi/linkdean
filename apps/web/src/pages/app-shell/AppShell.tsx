import { useEffect, type ReactElement } from 'react'
import { Group, Loader, AppShell as MantineAppShell } from '@mantine/core'
import { useHotkeys } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { CommandPalette, NotificationsDrawer, PageContainer, PeekPanel, QueryErrorAlert } from '@/components'
import {
  useBootstrap,
  useLogout,
  useOrganizationInviteInbox,
  usePasteToAdd,
  usePrefsHydration,
  useSessionSync,
  useShareInvites,
  useUnreadNotificationCount,
} from '@/hooks'
import { resolveDefaultLanding } from '@/lib'
import { isGated } from '@/services'
import { useShellUi, useUi } from '@/stores'
import classes from './AppShell.module.css'
import { AppShellHeader } from './AppShellHeader'
import { AppSidebar } from './AppSidebar'
import { MobileTabBar } from './MobileTabBar'
import { TermsUpdateModal } from './TermsUpdateModal'
import { VerifyEmailBanner } from './VerifyEmailBanner'

export function AppShell(): ReactElement {
  const nav = useNavigate()
  const me = usePrefsHydration(true)
  const logout = useLogout()
  useSessionSync()
  usePasteToAdd(!!me.data)
  const vaultUnlocked = useUi((s) => s.vaultUnlocked)
  const shell = useShellUi()
  const unread = useUnreadNotificationCount(!!me.data)
  const invites = useShareInvites(!!me.data)
  const orgInvites = useOrganizationInviteInbox(!!me.data)
  const mailEnabled = useBootstrap(!!me.data).data?.mail_enabled ?? false
  const pendingShareInvites = invites.data?.invites.filter((i) => !i.rejected_at).length ?? 0
  const pendingOrgInvites = orgInvites.data?.length ?? 0

  useEffect(() => {
    if (!me.data) return
    // `/auth/me` is open under the hard gate, so check it here before other calls answer 403.
    if (isGated(me.data)) void nav({ to: '/verify-email', replace: true })
    else if (!me.data.user.onboarding_completed) void nav({ to: '/onboarding' })
  }, [me.data, nav])

  useHotkeys([
    ['mod+B', () => shell.toggleNavCollapsed()],
    [
      'mod+K',
      (e) => {
        e.preventDefault()
        shell.togglePalette()
      },
    ],
  ])

  async function onLogout(): Promise<void> {
    try {
      await logout.mutateAsync()
    } catch {
      notifications.show({ color: 'red', message: 'Could not sign out. Try again.' })
      return
    }
    void nav({ to: '/login' })
  }

  const user = me.data?.user
  const label = user?.display_name || user?.email || '?'
  const loading = me.isLoading && !me.data
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const search = useRouterState({ select: (s) => s.location.search as Record<string, unknown> })
  const landing = resolveDefaultLanding(me.data?.settings.default_landing)

  return (
    <MantineAppShell
      header={{ height: 64 }}
      navbar={{
        width: { base: 248, sm: shell.navCollapsed ? 64 : 248 },
        breakpoint: 'sm',
        collapsed: { mobile: !shell.navOpen, desktop: false },
      }}
      footer={{ height: { base: 64, sm: 0 } }}
      padding={{ base: 'md', sm: 'lg' }}
    >
      <MantineAppShell.Header px={0}>
        <AppShellHeader
          loading={loading}
          landing={landing}
          label={label}
          displayName={user?.display_name ?? undefined}
          email={user?.email}
          hasAvatar={!!user?.has_avatar}
          vaultUnlocked={vaultUnlocked}
          // Share invites also land as unread notifications — max, don't add.
          // Org invites are inbox-only (no notification row), so add those.
          unreadCount={Math.max(unread.data?.count ?? 0, pendingShareInvites) + pendingOrgInvites}
          onLogout={() => void onLogout()}
        />
      </MantineAppShell.Header>

      <MantineAppShell.Navbar aria-label="Main">
        <AppSidebar pathname={pathname} search={search} vaultUnlocked={vaultUnlocked} isAdmin={!!user?.is_admin} />
      </MantineAppShell.Navbar>

      <MantineAppShell.Main className={classes.main}>
        <PageContainer pb="xl" fadeIn>
          {me.isError ? (
            <QueryErrorAlert error={me.error} onRetry={() => void me.refetch()} title="Failed to load account" />
          ) : null}
          <VerifyEmailBanner unverified={user ? !user.email_verified : false} mailEnabled={mailEnabled} />
          <TermsUpdateModal
            outdated={
              !!me.data && me.data.user.onboarding_completed && !me.data.user.terms_current && !isGated(me.data)
            }
            onSignOut={() => void onLogout()}
          />
          {loading ? (
            <Group justify="center" py={80}>
              <Loader color="violet" type="dots" />
            </Group>
          ) : (
            <Outlet />
          )}
        </PageContainer>
      </MantineAppShell.Main>

      <MantineAppShell.Footer hiddenFrom="sm">
        <MobileTabBar
          pathname={pathname}
          folder={pathname.startsWith('/library') && typeof search.folder === 'string' ? search.folder : undefined}
        />
      </MantineAppShell.Footer>

      <CommandPalette opened={shell.paletteOpen} onClose={shell.closePalette} />
      <NotificationsDrawer opened={shell.notifOpen} onClose={shell.closeNotif} />
      <PeekPanel />
    </MantineAppShell>
  )
}
