import { useCallback, type ReactElement } from 'react'
import { Stack, Tabs, Text, useMantineColorScheme } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  ApiKeysPanel,
  sectionNavClasses as classes,
  ImportExportPanel,
  QueryErrorAlert,
  SectionGroupLabel,
  SectionPageHeader,
  VaultPanel,
  VaultPreferencesCard,
} from '@/components'
import { applyTheme, useArchivesEnabled, useMe, useUpdateSettings } from '@/hooks'
import type { UserSettings } from '@/schemas'
import { ArchiveSettingsPanel } from './ArchiveSettingsPanel'
import { DeleteAccountCard } from './DeleteAccountCard'
import { FastCapturePanel } from './FastCapturePanel'
import { GeneralSettingsPanel } from './GeneralSettingsPanel'
import { NotificationEmailsPanel } from './NotificationEmailsPanel'
import { SettingsSkeleton } from './SettingsSkeleton'
import { VaultAutoLockSettings } from './VaultAutoLockSettings'

const SETTINGS_TABS = ['general', 'notifications', 'capture', 'archive', 'import', 'vault', 'api-keys'] as const
type SettingsTab = (typeof SETTINGS_TABS)[number]

function isSettingsTab(v: unknown): v is SettingsTab {
  return typeof v === 'string' && (SETTINGS_TABS as readonly string[]).includes(v)
}

export function SettingsPage(): ReactElement {
  const nav = useNavigate()
  const search = useSearch({ strict: false }) as { tab?: string; reauth?: string; oidc_error?: string }
  const { setColorScheme } = useMantineColorScheme()
  const me = useMe()
  const archivesEnabled = useArchivesEnabled()
  const tab: SettingsTab = isSettingsTab(search.tab) ? search.tab : 'general'
  const settings = me.data?.settings
  const save = useUpdateSettings()
  // Catalog rail on wide screens; scrolling index strip on phones.
  const wide = useMediaQuery('(min-width: 62em)', true)

  function patch(p: Partial<UserSettings>): void {
    if (save.isPending) return
    save.mutate(p, {
      onSuccess: (res) => {
        applyTheme(res.settings.theme, setColorScheme)
        notifications.show({ message: 'Config options saved' })
      },
      onError: (e) => notifications.show({ color: 'red', message: String(e) }),
    })
  }

  const clearReturn = useCallback(() => void nav({ to: '/settings', search: {}, replace: true }), [nav])

  function setTab(next: string | null): void {
    if (!isSettingsTab(next)) return
    void nav({
      to: '/settings',
      search: next === 'general' ? {} : { tab: next },
    })
  }

  return (
    <Stack gap="xl">
      <SectionPageHeader
        title="Config options"
        description="How Linkdean behaves for your account: capture, archive, vault, and keys."
      />

      {me.isError ? <QueryErrorAlert error={me.error} onRetry={() => void me.refetch()} /> : null}

      <Tabs
        value={tab}
        onChange={setTab}
        variant="pills"
        orientation={wide ? 'vertical' : 'horizontal'}
        classNames={{ list: classes.list, panel: classes.panel, tab: classes.tab, tabLabel: classes.tabLabel }}
      >
        <Tabs.List aria-label="Settings sections">
          <SectionGroupLabel>Preferences</SectionGroupLabel>
          <Tabs.Tab value="general">General</Tabs.Tab>
          <Tabs.Tab value="notifications">Notifications</Tabs.Tab>

          <SectionGroupLabel>Capture</SectionGroupLabel>
          <Tabs.Tab value="capture">Fast capture</Tabs.Tab>
          {archivesEnabled ? <Tabs.Tab value="archive">Archive</Tabs.Tab> : null}

          <SectionGroupLabel>Your data</SectionGroupLabel>
          <Tabs.Tab value="import">Import / Export</Tabs.Tab>
          <Tabs.Tab value="vault">Vault</Tabs.Tab>
          <Tabs.Tab value="api-keys">API keys</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="general">
          <Stack gap="lg" maw={1100}>
            <GeneralSettingsPanel settings={settings} saving={save.isPending} onPatch={patch} />
            <DeleteAccountCard
              user={me.data?.user}
              reauthed={search.reauth === 'done'}
              ssoError={search.oidc_error}
              onReturnHandled={clearReturn}
            />
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="notifications">
          <NotificationEmailsPanel />
        </Tabs.Panel>

        <Tabs.Panel value="capture">
          <FastCapturePanel />
        </Tabs.Panel>

        {archivesEnabled ? (
          <Tabs.Panel value="archive">
            {settings ? (
              <ArchiveSettingsPanel settings={settings} saving={save.isPending} onPatch={patch} />
            ) : (
              <SettingsSkeleton />
            )}
          </Tabs.Panel>
        ) : null}

        <Tabs.Panel value="import">
          <ImportExportPanel />
        </Tabs.Panel>

        <Tabs.Panel value="vault">
          <VaultPanel
            settings={
              <>
                {!settings ? (
                  <SettingsSkeleton />
                ) : (
                  <>
                    <VaultPreferencesCard settings={settings} onPatch={patch} />
                    <VaultAutoLockSettings
                      minutes={settings.vault_auto_lock_minutes}
                      saving={save.isPending}
                      onChange={(vault_auto_lock_minutes) => patch({ vault_auto_lock_minutes })}
                    />
                  </>
                )}
                {save.isPending ? (
                  <Text size="xs" c="dimmed">
                    Saving…
                  </Text>
                ) : null}
              </>
            }
          />
        </Tabs.Panel>

        <Tabs.Panel value="api-keys">
          <ApiKeysPanel />
        </Tabs.Panel>
      </Tabs>
    </Stack>
  )
}
