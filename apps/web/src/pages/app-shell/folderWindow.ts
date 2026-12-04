import type { CatNode } from '@/lib'

export const MAX_VISIBLE_DEPTH = 3
export const SIBLING_PAGE = 8

/** Ancestor nodes from forest root to `id` inclusive; empty if missing. */
export function pathTo(roots: CatNode[], id: string): CatNode[] {
  const walk = (nodes: CatNode[], trail: CatNode[]): CatNode[] | null => {
    for (const n of nodes) {
      const next = [...trail, n]
      if (n.cat.id === id) return next
      const hit = walk(n.children, next)
      if (hit) return hit
    }
    return null
  }
  return walk(roots, []) ?? []
}

export function parentOf(roots: CatNode[], id: string): string | null {
  const path = pathTo(roots, id)
  return path.length >= 2 ? path[path.length - 2]!.cat.id : null
}

/**
 * Id of the subtree root for the sliding window, or null = real forest roots.
 * Active folder may sit at most MAX_VISIBLE_DEPTH edges below the window root
 * (three indent steps); longer paths slide so path[length - depth - 1] is the root.
 */
export function windowRootId(
  roots: CatNode[],
  manualRoot: string | null | undefined,
  activeFolder: string | undefined
): string | null {
  if (manualRoot) return manualRoot
  if (!activeFolder) return null
  const path = pathTo(roots, activeFolder)
  if (path.length <= MAX_VISIBLE_DEPTH) return null
  return path[path.length - MAX_VISIBLE_DEPTH - 1]!.cat.id
}

export function subtreeAt(roots: CatNode[], rootId: string | null): CatNode[] {
  if (!rootId) return roots
  const path = pathTo(roots, rootId)
  return path.length ? [path[path.length - 1]!] : roots
}

export function visibleChildren(children: CatNode[], expanded: boolean): { shown: CatNode[]; hidden: number } {
  if (expanded || children.length <= SIBLING_PAGE) {
    return { shown: children, hidden: 0 }
  }
  return { shown: children.slice(0, SIBLING_PAGE), hidden: children.length - SIBLING_PAGE }
}
