import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Dashboard } from '@/schemas'
import { useDashboardEdit } from './useDashboardEdit'

vi.mock('@mantine/notifications', () => ({ notifications: { show: vi.fn() } }))

const item = (id: string) => ({ bookmark: { id, title: id, url: `https://${id}.example`, is_vault: false } })
const section = (id: string, ids: string[]) => ({
  id,
  title: id,
  position: 0,
  kind: 'pinned',
  display: 'medium',
  item_limit: 8,
  source: { category_id: null, tag: null, site: null, favorites: false, unread: false },
  open_window: 'all_time',
  layout: { x: 0, y: 0, w: 12, h: 8 },
  items: ids.map(item),
})
const dashboard = {
  id: 'd1',
  title: 'Home',
  sections: [section('one', ['a', 'b', 'c']), section('two', []), section('three', [])],
} as unknown as Dashboard

describe('useDashboardEdit drag moves', () => {
  it('applies a new board layout and reorders pins within a section', () => {
    const save = { mutateAsync: vi.fn() }
    const { result } = renderHook(() => useDashboardEdit({ activeId: 'd1', dashboard, save }))
    act(() => result.current.startEdit())
    const key = result.current.editDraft!.sections[1]!.key
    act(() => result.current.applyLayout(new Map([[key, { x: 6, y: 0, w: 6, h: 4 }]])))
    expect(result.current.editDraft!.sections[1]!.layout).toEqual({ x: 6, y: 0, w: 6, h: 4 })
    expect(result.current.editDraft!.sections[0]!.layout).toEqual({ x: 0, y: 0, w: 12, h: 8 })
    act(() => result.current.movePin(0, 2, 0))
    expect(result.current.editDraft!.sections[0]!.bookmark_ids).toEqual(['c', 'a', 'b'])
  })

  it('persists reordered pinned bookmark_ids when saving the layout', async () => {
    const save = { mutateAsync: vi.fn().mockResolvedValue({}) }
    const { result } = renderHook(() => useDashboardEdit({ activeId: 'd1', dashboard, save }))
    act(() => result.current.startEdit())
    act(() => result.current.movePin(0, 0, 2))
    expect(result.current.editDraft!.sections[0]!.bookmark_ids).toEqual(['b', 'c', 'a'])
    await act(() => result.current.onSave())
    expect(save.mutateAsync).toHaveBeenCalledWith({
      id: 'd1',
      body: expect.objectContaining({
        sections: expect.arrayContaining([expect.objectContaining({ kind: 'pinned', bookmark_ids: ['b', 'c', 'a'] })]),
      }),
    })
  })

  it('returns the key of an added section so its settings can open', () => {
    const save = { mutateAsync: vi.fn() }
    const { result } = renderHook(() => useDashboardEdit({ activeId: 'd1', dashboard, save }))
    act(() => result.current.startEdit())
    let key = ''
    act(() => {
      key = result.current.addSection('latest')
    })
    expect(result.current.editDraft!.sections.at(-1)!.key).toBe(key)
  })
})

describe('useDashboardEdit draft ownership', () => {
  it('drops the draft when another dashboard shows, so it cannot be saved there', async () => {
    const save = { mutateAsync: vi.fn() }
    const { result, rerender } = renderHook(({ id }) => useDashboardEdit({ activeId: id, dashboard, save }), {
      initialProps: { id: 'd1' },
    })
    act(() => result.current.startEdit())
    expect(result.current.editing).toBe(true)

    rerender({ id: 'd2' })
    expect(result.current.editing).toBe(false)
    await act(() => result.current.onSave())
    expect(save.mutateAsync).not.toHaveBeenCalled()
  })
})
