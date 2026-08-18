import type { ActualCapacitySaveItem, BaseProcCap, ProcessResourceRelation, ProdProcCap } from '../types'

interface ApiResult<T> {
  code: number
  data: T
  message: string
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  })
  if (!response.ok) throw new Error(`请求失败（${response.status}）`)
  const result = await response.json() as ApiResult<T>
  if (result.code !== 0) throw new Error(result.message || '接口请求失败')
  return result.data
}

export function getBaseCapacity(priority?: number) {
  const query = priority ? `?priority=${priority}` : ''
  return request<BaseProcCap[]>(`/api/capacity/base${query}`)
}

export function getProcessRelations() {
  return request<ProcessResourceRelation[]>('/api/capacity/relations')
}

export function createBaseCapacity(data: {
  zjdl: string
  zjxl: string
  processKey: string
  resourceKey: string
  startDate: string
  endDate: string | null
  capacity: number
  priority: number
  memo: string
  operator: string
}) {
  return request<BaseProcCap>('/api/capacity/base', {
    method: 'POST', body: JSON.stringify(data),
  })
}

export function updateBaseCapacity(guid: string, data: {
  startDate: string
  endDate: string | null
  capacity: number
  priority: number
  memo: string
  operator: string
}) {
  return request<BaseProcCap>(`/api/capacity/base/${encodeURIComponent(guid)}`, {
    method: 'PUT', body: JSON.stringify(data),
  })
}

export function deleteTemporaryCapacity(guid: string, operator = 'm13jh') {
  const params = new URLSearchParams({ operator })
  return request<null>(`/api/capacity/base/${encodeURIComponent(guid)}?${params}`, {
    method: 'DELETE',
  })
}

export function getActualCapacity(zjdl: string, zjxl: string, month: string) {
  const params = new URLSearchParams({ zjdl, zjxl, month })
  return request<ProdProcCap[]>(`/api/capacity/actual?${params}`)
}

export function saveActualCapacity(items: ActualCapacitySaveItem[], operator = 'm13jh') {
  return request<number>('/api/capacity/actual/batch', {
    method: 'POST', body: JSON.stringify({ operator, items }),
  })
}
