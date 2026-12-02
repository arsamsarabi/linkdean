import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'
import { api } from '@/api'
import type { Bookmark, PageDetails, SearchResponse } from '@/schemas'
import { useShellUi, useUi } from '@/stores'

export function useBookmarks(categoryId?: string | null, includeVault?: boolean): UseQueryResult<Bookmark[]> {
  const vaultUnlocked = useUi((s) => s.vaultUnlocked)
  const vault = includeVault ?? vaultUnlocked
  return useQuery({
    queryKey:
      categoryId != null && categoryId !== ''
        ? (['bookmarks', vault, categoryId] as const)
        : (['bookmarks', vault] as const),
    queryFn: () => api.bookmarks(categoryId ?? null, vault),
  })
}

/** Tag names for the filter picker (the library only loads one page of bookmarks at a time). */
export function useTagNames(): UseQueryResult<string[]> {
  const workspace = useShellUi((s) => s.workspace)
  const teamId = workspace.kind === 'organization' ? workspace.teamId : null
  return useQuery({
    queryKey: ['bookmarks', 'tags', teamId],
    queryFn: () => api.tags(teamId),
  })
}

export function useSearchBookmarks(q: string, enabled: boolean): UseQueryResult<SearchResponse> {
  return useQuery({
    queryKey: ['search', q],
    queryFn: () => api.search(q),
    enabled,
  })
}

type CreateBookmarkBody = {
  url: string
  vault_id?: string | null
  title?: string
  description?: string
  notes?: string
  category_id?: string | null
  category_ids?: string[]
  tags: string[]
  is_favorite?: boolean
  is_unread?: boolean
  is_pinned?: boolean
}

export function useCreateBookmark(): UseMutationResult<Bookmark, Error, CreateBookmarkBody> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateBookmarkBody) => api.createBookmark(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['bookmarks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
      window.setTimeout(() => void qc.invalidateQueries({ queryKey: ['bookmarks'] }), 2500)
      window.setTimeout(() => void qc.invalidateQueries({ queryKey: ['bookmarks'] }), 6000)
    },
  })
}

type UpdateBookmarkVars = {
  id: string
  body: Partial<{
    url: string
    title: string
    description: string | null
    notes: string | null
    category_ids: string[]
    tags: string[]
    is_favorite: boolean
    is_unread: boolean
    is_pinned: boolean
  }>
}

export function useUpdateBookmark(): UseMutationResult<Bookmark, Error, UpdateBookmarkVars> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: UpdateBookmarkVars) => api.updateBookmark(id, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['bookmarks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
      window.setTimeout(() => void qc.invalidateQueries({ queryKey: ['bookmarks'] }), 2500)
      window.setTimeout(() => void qc.invalidateQueries({ queryKey: ['bookmarks'] }), 6000)
    },
  })
}

export function useDeleteBookmark(): UseMutationResult<void, Error, string> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteBookmark(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['bookmarks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
      void qc.invalidateQueries({ queryKey: ['trash'] })
    },
  })
}

type PreviewVars = { id: string; blob: Blob }

export function useUploadBookmarkPreview(): UseMutationResult<Bookmark, Error, PreviewVars> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, blob }: PreviewVars) => api.uploadBookmarkPreview(id, blob),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['bookmarks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
      void qc.invalidateQueries({ queryKey: ['dashboards'] })
    },
  })
}

export function useDeleteBookmarkPreview(): UseMutationResult<Bookmark, Error, string> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteBookmarkPreview(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['bookmarks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
      void qc.invalidateQueries({ queryKey: ['dashboards'] })
    },
  })
}

/**
 * Records that a bookmark was opened. Fire and forget: a failure (such as a pin seen only
 * through a shared dashboard) never gets in the way of opening the link.
 */
export function useRecordBookmarkOpen(): (id: string) => void {
  const qc = useQueryClient()
  return (id: string) => {
    api
      .recordBookmarkOpen(id)
      .then(() => qc.invalidateQueries({ queryKey: ['dashboard'] }))
      .catch(() => undefined)
  }
}

export function useSaveBookmarkCopy(): UseMutationResult<Bookmark, Error, string> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.saveBookmarkCopy(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['bookmarks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
      window.setTimeout(() => void qc.invalidateQueries({ queryKey: ['bookmarks'] }), 2500)
      window.setTimeout(() => void qc.invalidateQueries({ queryKey: ['bookmarks'] }), 6000)
    },
  })
}

/** Fetches a page's details for the bookmark form. A mutation: it runs on a click, not on render. */
export function usePageDetails(): UseMutationResult<PageDetails, Error, string> {
  return useMutation({ mutationFn: (url: string) => api.pageDetails(url) })
}

/** The person's own bookmark at `url`, or null. Disabled while `url` is null. */
export function useBookmarkByUrl(url: string | null): UseQueryResult<Bookmark | null> {
  return useQuery({
    queryKey: ['bookmarks', 'lookup', url],
    queryFn: () => api.lookupBookmark(url ?? ''),
    enabled: !!url,
    staleTime: 0,
  })
}
