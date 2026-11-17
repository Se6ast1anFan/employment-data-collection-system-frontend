import { ApiError, request } from '@/services/api'
import { apiMode } from '@/services/auth'
import type { CellDetail, CubeDataService, CubeMetadata, CubeResult } from '@/types/cube3d'

export const cubeDataSource = apiMode === 'mock' ? 'mock' : 'api'

export async function createCubeService(token: string, canAnalyze: boolean): Promise<CubeDataService> {
  if (!canAnalyze) throw new ApiError(403, '当前账号没有省级分析权限')
  if (cubeDataSource === 'mock') return (await import('@/mock/cube3d')).mockCubeService
  const path = '/province/analysis/cube'
  return {
    async getMetadata() { return (await request<CubeMetadata>(path + '/metadata', {}, token)).data },
    async queryCube(query) {
      return (await request<CubeResult>(path + '/query', { method: 'POST', body: JSON.stringify(query) }, token)).data
    },
    async queryCellDetail(query) {
      return (await request<CellDetail>(path + '/cell-detail', { method: 'POST', body: JSON.stringify(query) }, token)).data
    },
  }
}
