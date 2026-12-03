import { type ReactElement } from 'react'
import { Stack, Tabs } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { Navigate, useNavigate, useSearch } from '@tanstack/react-router'
import { sectionNavClasses as classes, QueryErrorAlert, SectionGroupLabel, SectionPageHeader } from '@/components'
import { useMe } from '@/hooks'
import { AdminEmailPanel } from './AdminEmailPanel'
import { AdminInvitesPanel } from './AdminInvitesPanel'
import {
  AdminArchivePanel,
  AdminPlatformSettings,
  AdminQuotasPanel,
  AdminSearchIndexPanel,
} from './AdminPlatformSettings'
import { AdminReportsPanel } from './AdminReportsPanel'
import { AdminScreenshotRetryPanel } from './AdminScreenshotRetryPanel'
import { AdminUsersPanel } from './AdminUsersPanel'
import { BannedUsersPanel } from './BannedUsersPanel'

/** URL `?tab=` values (kept stable for deep links and e2e). */
const ADMIN_TABS = [
  'general',
  'users',
  'invites',
  'bans',
  'reports',
  'quotas',
  'email',
  'screenshots',
  'search',
] as const
type AdminTab = (typeof ADMIN_TABS)[number]

const USER_MGMT_TABS = ['users', 'invites', 'bans', 'reports'] as const
type UserMgmtTab = (typeof USER_MGMT_TABS)[number]

const SIDEBAR_TABS = ['general', 'user-management', 'quotas', 'email', 'screenshots', 'search'] as const
type SidebarTab = (typeof SIDEBAR_TABS)[number]

function isAdminTab(v: unknown): v is AdminTab {
  return typeof v === 'string' && (ADMIN_TABS as readonly string[]).includes(v)
}

function isUserMgmtTab(v: AdminTab): v is UserMgmtTab {
  return (USER_MGMT_TABS as readonly string[]).includes(v)
}

function sidebarValue(tab: AdminTab): SidebarTab {
  return isUserMgmtTab(tab) ? 'user-management' : tab
}

export function AdminPage(): ReactElement | null {
  const me = useMe()
  const nav = useNavigate()
  const search = useSearch({ strict: false }) as { tab?: string }
  const tab: AdminTab = isAdminTab(search.tab) ? search.tab : 'general'
  // Catalog rail on wide screens; scrolling index strip on phones.
  const wide = useMediaQuery('(min-width: 62em)', true)

  if (me.isError) return <QueryErrorAlert error={me.error} onRetry={() => void me.refetch()} />
  if (!me.data) return null
  if (!me.data.user.is_admin) return <Navigate to="/" replace />

  function setTab(next: string | null): void {
    if (!isAdminTab(next)) return
    void nav({ to: '/admin', search: next === 'general' ? {} : { tab: next } })
  }

  function setSidebarTab(next: string | null): void {
    if (next === 'user-management') {
      setTab('users')
      return
    }
    if (next && (SIDEBAR_TABS as readonly string[]).includes(next)) {
      setTab(next)
    }
  }

  return (
    <Stack gap="xl">
      <SectionPageHeader
        title="Admin"
        description="Run this Linkdean instance: people, limits, mail, and maintenance."
      />

      <Tabs
        value={sidebarValue(tab)}
        onChange={setSidebarTab}
        variant="pills"
        orientation={wide ? 'vertical' : 'horizontal'}
        keepMounted={false}
        classNames={{ list: classes.list, panel: classes.panel, tab: classes.tab, tabLabel: classes.tabLabel }}
      >
        <Tabs.List aria-label="Admin sections">
          <SectionGroupLabel>Platform</SectionGroupLabel>
          <Tabs.Tab value="general">General</Tabs.Tab>

          <SectionGroupLabel>People</SectionGroupLabel>
          <Tabs.Tab value="user-management">User management</Tabs.Tab>

          <SectionGroupLabel>Capacity</SectionGroupLabel>
          <Tabs.Tab value="quotas">Quotas</Tabs.Tab>
          <Tabs.Tab value="email">Email</Tabs.Tab>

          <SectionGroupLabel>Maintenance</SectionGroupLabel>
          <Tabs.Tab value="screenshots">Screenshots</Tabs.Tab>
          <Tabs.Tab value="search">Search index</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="general">
          <Stack gap="lg" maw={1100}>
            <AdminPlatformSettings />
          </Stack>
        </Tabs.Panel>
        <Tabs.Panel value="user-management">
          <UserManagementSection tab={isUserMgmtTab(tab) ? tab : 'users'} onTabChange={setTab} />
        </Tabs.Panel>
        <Tabs.Panel value="quotas">
          <Stack gap="lg" maw={1100}>
            <AdminQuotasPanel />
            <AdminArchivePanel />
          </Stack>
        </Tabs.Panel>
        <Tabs.Panel value="email">
          <Stack gap="lg" maw={1100}>
            <AdminEmailPanel />
          </Stack>
        </Tabs.Panel>
        <Tabs.Panel value="screenshots">
          <Stack gap="lg" maw={1100}>
            <AdminScreenshotRetryPanel />
          </Stack>
        </Tabs.Panel>
        <Tabs.Panel value="search">
          <Stack gap="lg" maw={1100}>
            <AdminSearchIndexPanel />
          </Stack>
        </Tabs.Panel>
      </Tabs>
    </Stack>
  )
}

function UserManagementSection({
  tab,
  onTabChange,
}: {
  tab: UserMgmtTab
  onTabChange: (next: string | null) => void
}): ReactElement {
  return (
    <Tabs
      value={tab}
      onChange={onTabChange}
      variant="pills"
      keepMounted={false}
      classNames={{ list: classes.subList, panel: classes.subPanel, tab: classes.subTab }}
    >
      <Tabs.List aria-label="User management sections">
        <Tabs.Tab value="users">Users</Tabs.Tab>
        <Tabs.Tab value="invites">Invites</Tabs.Tab>
        <Tabs.Tab value="bans">Bans</Tabs.Tab>
        <Tabs.Tab value="reports">Reports</Tabs.Tab>
      </Tabs.List>

      <Tabs.Panel value="users">
        <AdminUsersPanel />
      </Tabs.Panel>
      <Tabs.Panel value="invites">
        <Stack gap="lg" maw={1100}>
          <AdminInvitesPanel />
        </Stack>
      </Tabs.Panel>
      <Tabs.Panel value="bans">
        <BannedUsersPanel />
      </Tabs.Panel>
      <Tabs.Panel value="reports">
        <AdminReportsPanel />
      </Tabs.Panel>
    </Tabs>
  )
}
