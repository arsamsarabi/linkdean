import { useEffect, useState, type ReactElement } from 'react'
import {
  Alert,
  Anchor,
  Button,
  Center,
  Divider,
  Group,
  Loader,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconFingerprint, IconLogin, IconUserPlus } from '@tabler/icons-react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { api, ApiError } from '@/api'
import {
  LegalFooterLinks,
  LogoMark,
  MASCOT,
  MASCOT_LOGIN_DISPLAY_PX,
  MascotFigure,
  QueryErrorAlert,
  SsoProviderIcon,
  TermsAgreement,
} from '@/components'
import { useBootstrap, useDropSignedOutCache, useLogin, usePasskeyLogin, usePendingOidcLink } from '@/hooks'
import {
  isPasskeyCancel,
  oidcStartUrl,
  orgOidcStartUrl,
  passkeysSupported,
  resolveDefaultLanding,
  ssoButtons,
  termsSatisfied,
} from '@/lib'
import type { LegalLinks } from '@/schemas'
import motion from '@/styles/motion.module.css'

const iconSm = { size: 16, stroke: 1.5 } as const

export function LoginPage(): ReactElement {
  const { t } = useTranslation('auth')
  const nav = useNavigate()
  useDropSignedOutCache()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [companySso, setCompanySso] = useState<{
    organization_id: string
    organization_name: string
  } | null>(null)
  const [companySsoPending, setCompanySsoPending] = useState(false)
  const bootstrap = useBootstrap()
  const passkeyLogin = usePasskeyLogin()
  const [canUsePasskeys] = useState(passkeysSupported)
  const login = useLogin()
  const { oidc_error: oidcError, link } = useSearch({ from: '/login' })
  // Signing in spends the link and clears the cache, so stop asking once it starts.
  const pendingLink = usePendingOidcLink(!!link && !login.isPending && !login.isSuccess)

  useEffect(() => {
    if (bootstrap.data?.needs_bootstrap) {
      void nav({ to: '/onboarding' })
    }
  }, [bootstrap.data, nav])

  async function goIn(onboarded: boolean): Promise<void> {
    if (!onboarded) {
      void nav({ to: '/onboarding' })
      return
    }
    const { settings } = await api.getSettings()
    void nav({ to: resolveDefaultLanding(settings.default_landing) })
  }

  async function submit(): Promise<void> {
    if (login.isPending) return
    try {
      const res = await login.mutateAsync({ email, password })
      if (res.sso_connected) {
        notifications.show({ message: t('ssoConnected') })
      }
      await goIn(res.user.onboarding_completed)
    } catch (e) {
      notifications.show({ color: 'red', message: String(e) })
    }
  }

  async function signInWithPasskey(): Promise<void> {
    if (passkeyLogin.isPending) return
    try {
      const res = await passkeyLogin.mutateAsync()
      await goIn(res.user.onboarding_completed)
    } catch (e) {
      if (isPasskeyCancel(e)) return
      notifications.show({
        color: 'red',
        message: e instanceof ApiError && e.status === 401 ? t('passkeyFailed') : String(e),
      })
    }
  }

  async function checkCompanySso(): Promise<void> {
    if (companySsoPending || !email.trim()) return
    setCompanySsoPending(true)
    setCompanySso(null)
    try {
      const res = await api.discoverOrgSso(email.trim())
      if (res.sso && res.organization_id && res.organization_name) {
        setCompanySso({
          organization_id: res.organization_id,
          organization_name: res.organization_name,
        })
      } else {
        notifications.show({
          message: t('noCompanySso'),
        })
      }
    } catch (e) {
      notifications.show({ color: 'red', message: String(e) })
    } finally {
      setCompanySsoPending(false)
    }
  }

  if (bootstrap.isLoading) {
    return (
      <Center mih="70vh">
        <Loader color="violet" type="dots" />
      </Center>
    )
  }

  if (bootstrap.isError) {
    return (
      <Stack maw={420} mx="auto" mt={80} px="md">
        <QueryErrorAlert
          error={bootstrap.error}
          onRetry={() => void bootstrap.refetch()}
          title={t('bootstrapFailedTitle')}
        />
      </Stack>
    )
  }

  const sso = ssoButtons(bootstrap.data?.oidc_enabled ?? false, bootstrap.data?.sso_providers)
  const registrationOpen = bootstrap.data?.registration_open ?? true
  const mailEnabled = bootstrap.data?.mail_enabled ?? false
  const legal: LegalLinks = bootstrap.data ?? {}
  const ssoAllowed = termsSatisfied(legal.terms_version, termsAccepted)

  return (
    <Group align="flex-start" justify="center" gap={48} mt={80} px="md" pb={48} wrap="nowrap" className={motion.fadeIn}>
      <Stack maw={420} w="100%" gap="lg">
        <Stack gap={6}>
          <Group gap="sm" wrap="nowrap">
            <LogoMark size={40} />
            <Title order={1} c="violet">
              Linkdean
            </Title>
          </Group>
          <Text c="dimmed">{t('tagline')}</Text>
        </Stack>
        <Paper p="xl" radius="md" withBorder>
          <Stack gap="md">
            {oidcError && !login.isError ? (
              <Alert color="red" variant="light" title={t('ssoFailedTitle')}>
                {oidcError}
              </Alert>
            ) : null}
            {pendingLink.data && !login.isError ? (
              <Stack gap={4}>
                <Alert color="violet" variant="light">
                  {t('pendingOidcLink', { email: pendingLink.data.email })}
                </Alert>
                <Text size="sm" c="dimmed">
                  {t('pendingOidcLinkHint')}
                </Text>
              </Stack>
            ) : null}
            {login.isError ? (
              <Alert color="red" variant="light">
                {String(login.error)}
              </Alert>
            ) : null}
            <TextInput
              label={t('email')}
              value={email}
              onChange={(e) => {
                setEmail(e.currentTarget.value)
                setCompanySso(null)
              }}
              onKeyDown={(e) => e.key === 'Enter' && void submit()}
            />
            <PasswordInput
              label={t('password')}
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              onKeyDown={(e) => e.key === 'Enter' && void submit()}
            />
            {mailEnabled ? (
              <Anchor
                component="button"
                type="button"
                size="sm"
                ta="right"
                mt={-8}
                onClick={() => void nav({ to: '/forgot-password' })}
              >
                {t('forgotPassword')}
              </Anchor>
            ) : (
              <Text size="sm" c="dimmed" mt={-8}>
                {t('forgotPasswordAskAdmin')}
              </Text>
            )}
            <Button leftSection={<IconLogin {...iconSm} />} loading={login.isPending} onClick={() => void submit()}>
              {t('signIn')}
            </Button>
            <Button
              variant="default"
              loading={companySsoPending}
              disabled={!email.trim().includes('@')}
              onClick={() => void checkCompanySso()}
            >
              {t('continueWithCompanySso')}
            </Button>
            {companySso ? (
              <>
                <TermsAgreement
                  legal={legal}
                  checked={termsAccepted}
                  onChange={setTermsAccepted}
                  description={t('companySsoTerms')}
                />
                <Button
                  component="a"
                  href={ssoAllowed ? orgOidcStartUrl(companySso.organization_id, legal.terms_version) : undefined}
                  disabled={!ssoAllowed}
                  variant="light"
                >
                  {t('signInToOrg', { name: companySso.organization_name })}
                </Button>
              </>
            ) : null}
            {canUsePasskeys ? (
              <Button
                variant="default"
                leftSection={<IconFingerprint {...iconSm} />}
                loading={passkeyLogin.isPending}
                onClick={() => void signInWithPasskey()}
              >
                {t('signInWithPasskey')}
              </Button>
            ) : null}
            {sso.length > 0 ? (
              <>
                <Divider label={t('or')} labelPosition="center" />
                <TermsAgreement
                  legal={legal}
                  checked={termsAccepted}
                  onChange={setTermsAccepted}
                  description={t('ssoTerms')}
                />
                {sso.map((p) => (
                  <Button
                    key={p.id}
                    component="a"
                    // No href until accepted: the link is neither clickable nor focusable.
                    href={ssoAllowed ? oidcStartUrl(legal.terms_version, p.id) : undefined}
                    disabled={!ssoAllowed}
                    variant="light"
                    leftSection={<SsoProviderIcon id={p.id} />}
                  >
                    {t('signInWithProvider', { provider: p.label })}
                  </Button>
                ))}
              </>
            ) : null}
            {registrationOpen ? (
              <Anchor component="button" type="button" onClick={() => void nav({ to: '/register' })}>
                <Group gap={6} justify="center">
                  <IconUserPlus size={14} stroke={1.5} />
                  {t('createAccount')}
                </Group>
              </Anchor>
            ) : null}
          </Stack>
        </Paper>
        <LegalFooterLinks legal={legal} />
      </Stack>
      <Center visibleFrom="md" mih={420} style={{ flexShrink: 0 }}>
        <MascotFigure src={MASCOT.standingLg} width={MASCOT_LOGIN_DISPLAY_PX} flip />
      </Center>
    </Group>
  )
}
