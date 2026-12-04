import { describe, expect, it } from 'vitest'
import { buildCategoryTree, type CatNode } from '@/lib'
import type { Category } from '@/schemas'
import { parentOf, SIBLING_PAGE, visibleChildren, windowRootId } from './folderWindow'

function cat(partial: Partial<Category> & Pick<Category, 'id' | 'name'>): Category {
  return {
    access: 'owner',
    shared_out: false,
    is_vault: false,
    ...partial,
  } as Category
}

function tree(): CatNode[] {
  return buildCategoryTree([
    cat({ id: 'work', name: 'Work' }),
    cat({ id: 'clients', name: 'Clients', parent_id: 'work' }),
    cat({ id: 'acme', name: 'Acme', parent_id: 'clients' }),
    cat({ id: 'y2024', name: '2024', parent_id: 'acme' }),
    cat({ id: 'q1', name: 'Q1', parent_id: 'y2024' }),
  ])
}

describe('folderWindow', () => {
  it('keeps root as window when depth ≤ 3', () => {
    expect(windowRootId(tree(), undefined, 'clients')).toBeNull()
  })

  it('slides so active deep folder stays within 3 levels of the window root', () => {
    // Path work→clients→acme→y2024→q1: window root becomes clients so q1 is at depth 3 under it.
    expect(windowRootId(tree(), undefined, 'q1')).toBe('clients')
  })

  it('parentOf returns the category parent id', () => {
    expect(parentOf(tree(), 'acme')).toBe('clients')
    expect(parentOf(tree(), 'work')).toBeNull()
  })

  it('visibleChildren caps at SIBLING_PAGE until expanded', () => {
    const many = Array.from({ length: 12 }, (_, i) => cat({ id: `c${i}`, name: `C${i}`, parent_id: 'work' }))
    const roots = buildCategoryTree([cat({ id: 'work', name: 'Work' }), ...many])
    const work = roots[0]!
    const capped = visibleChildren(work.children, false)
    expect(capped.shown).toHaveLength(SIBLING_PAGE)
    expect(capped.hidden).toBe(12 - SIBLING_PAGE)
    expect(visibleChildren(work.children, true).hidden).toBe(0)
  })
})
