import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { api } from '@/api'
import type { FolderCounts } from '@/schemas'
import { useShellUi } from '@/stores'

/** Bookmarks per folder for Explorer's tiles. Under `bookmarks`, so any bookmark edit refreshes it. */
export function useFolderCounts(enabled = true): UseQueryResult<FolderCounts> {
  const workspace = useShellUi((s) => s.workspace)
  const teamId = workspace.kind === 'organization' ? workspace.teamId : null
  return useQuery({
    queryKey: ['bookmarks', 'folder-counts', teamId],
    queryFn: () => api.folderCounts(teamId),
    enabled,
  })
}
