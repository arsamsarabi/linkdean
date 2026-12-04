import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePeekUi } from '@/stores'
import { PEEK_IFRAME_SANDBOX, PeekPanel } from './PeekPanel'

const del = vi.hoisted(() => ({ isPending: false, mutateAsync: vi.fn().mockResolvedValue({ ok: true }) }))

vi.mock('@/hooks', async (orig) => ({
  ...(await orig<typeof import('@/hooks')>()),
  useDeleteArchives: () => del,
}))

vi.mock('@mantine/hooks', async (orig) => {
  const actual = await orig<typeof import('@mantine/hooks')>()
  return {
    ...actual,
    useHotkeys: (pairs: [string, () => void][]) => {
      for (const [key, fn] of pairs) {
        if (key === 'Escape') {
          ;(globalThis as { __peekEsc?: () => void }).__peekEsc = fn
        }
      }
    },
  }
})

function renderPeek() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MantineProvider env="test">
        <PeekPanel />
      </MantineProvider>
    </QueryClientProvider>
  )
}

const target = {
  bookmarkId: 'b1',
  url: 'https://example.com/page',
  title: 'Example page',
  description: 'A description',
  previewUrl: null as string | null,
}

describe('PeekPanel', () => {
  beforeEach(() => {
    usePeekUi.setState({ target, mode: 'open' })
  })

  afterEach(() => {
    cleanup()
    usePeekUi.setState({ target: null, mode: 'open' })
    delete (globalThis as { __peekEsc?: () => void }).__peekEsc
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('renders a sandboxed iframe without same-origin or top navigation', () => {
    const { container } = renderPeek()
    const frame = container.querySelector('iframe')
    expect(frame).toBeTruthy()
    expect(frame?.getAttribute('sandbox')).toBe(PEEK_IFRAME_SANDBOX)
    expect(frame?.getAttribute('sandbox')).not.toContain('allow-same-origin')
    expect(frame?.getAttribute('sandbox')).not.toContain('allow-top-navigation')
    expect(frame?.getAttribute('src')).toBe('https://example.com/page')
  })

  it('closes on Escape and via the close control', async () => {
    const { unmount } = renderPeek()
    ;(globalThis as { __peekEsc?: () => void }).__peekEsc?.()
    expect(usePeekUi.getState().target).toBeNull()
    unmount()

    usePeekUi.getState().open(target)
    renderPeek()
    await userEvent.click(screen.getByRole('button', { name: 'Close peek' }))
    expect(usePeekUi.getState().target).toBeNull()
  })

  it('maximizes and minimizes', async () => {
    renderPeek()
    await userEvent.click(screen.getByRole('button', { name: 'Maximize peek' }))
    expect(usePeekUi.getState().mode).toBe('maximized')
    await userEvent.click(screen.getByRole('button', { name: 'Minimize peek' }))
    expect(usePeekUi.getState().mode).toBe('minimized')
  })

  it('shows the blocked-frame fallback with open in new tab', () => {
    const { container } = renderPeek()
    const frame = container.querySelector('iframe')
    expect(frame).toBeTruthy()
    Object.defineProperty(frame, 'contentWindow', {
      configurable: true,
      get: () => ({ location: { href: 'about:blank' } }),
    })
    fireEvent.load(frame!)
    const dialog = screen.getByRole('dialog', { name: /peek: example page/i })
    expect(within(dialog).getByRole('link', { name: /open in new tab/i })).toHaveAttribute(
      'href',
      'https://example.com/page'
    )
    expect(within(dialog).getByText('A description')).toBeTruthy()
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('falls back to a labeled archived copy when the live embed is blocked', () => {
    usePeekUi.setState({
      target: {
        ...target,
        archived: true,
        archiveFormats: ['html'],
      },
      mode: 'open',
    })
    const { container } = renderPeek()
    const live = container.querySelector('iframe')
    expect(live?.getAttribute('src')).toBe('https://example.com/page')
    Object.defineProperty(live, 'contentWindow', {
      configurable: true,
      get: () => ({ location: { href: 'about:blank' } }),
    })
    fireEvent.load(live!)
    const dialog = screen.getByRole('dialog', { name: /peek: example page/i })
    expect(within(dialog).getByText('Archived copy')).toBeTruthy()
    const archive = container.querySelector('iframe')
    expect(archive?.getAttribute('src')).toBe('/api/bookmarks/b1/archive/html')
    expect(archive?.getAttribute('title')).toBe('Archived copy: Example page')
  })

  it('offers Remove archive beside archive status and deletes on confirm', async () => {
    usePeekUi.setState({
      target: {
        ...target,
        archived: true,
        archiveFormats: ['html'],
        canWrite: true,
      },
      mode: 'open',
    })
    const { container } = renderPeek()
    const live = container.querySelector('iframe')
    Object.defineProperty(live, 'contentWindow', {
      configurable: true,
      get: () => ({ location: { href: 'about:blank' } }),
    })
    fireEvent.load(live!)
    const dialog = screen.getByRole('dialog', { name: /peek: example page/i })
    await userEvent.click(within(dialog).getByRole('button', { name: /remove archive/i }))
    expect(screen.getByText(/remove archived copies of this bookmark\?/i)).toBeTruthy()
    const confirm = screen.getAllByRole('button', { name: /^remove archive$/i }).at(-1)!
    await userEvent.click(confirm)
    expect(del.mutateAsync).toHaveBeenCalledWith('b1')
    expect(usePeekUi.getState().target?.archived).toBe(false)
  })

  it('treats an opaque live load as unproven and times out into the archive', () => {
    vi.useFakeTimers()
    usePeekUi.setState({
      target: {
        ...target,
        archived: true,
        archiveFormats: ['html', 'pdf'],
      },
      mode: 'open',
    })
    const { container } = renderPeek()
    const live = container.querySelector('iframe')
    Object.defineProperty(live, 'contentWindow', {
      configurable: true,
      get: () => {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })
    fireEvent.load(live!)
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe('https://example.com/page')
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    const dialog = screen.getByRole('dialog', { name: /peek: example page/i })
    expect(within(dialog).getByText('Archived copy')).toBeTruthy()
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe('/api/bookmarks/b1/archive/html')
  })
})
