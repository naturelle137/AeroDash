import type { PullPage, PushChange, PushResult, SyncTransport } from './sync-engine'

/** Server transport for one workspace; failures surface as exceptions and leave the saved state alone. */
export function apiTransport(
  workspaceId: string,
  get: <T>(path: string) => Promise<T>,
  post: <T>(path: string, body: unknown) => Promise<T>,
): SyncTransport {
  return {
    pull: async (since: number) => {
      const page = await get<PullPage>(`/workspaces/${workspaceId}/sync?since=${since}`)
      if (!page || !Array.isArray(page.records) || !Number.isFinite(page.cursor)) throw new Error('unexpected sync response')
      return page
    },
    push: async (changes: PushChange[]) =>
      (await post<{ results: PushResult[] }>(`/workspaces/${workspaceId}/sync`, { changes })).results,
  }
}

