export interface ProcessNode {
  id: string
  name: string
  type: 'category' | 'component' | 'process'
  code?: string
  meta?: string
  children?: ProcessNode[]
}

export interface CapacityRecord {
  id: string
  categoryId: string
  category: string
  componentId: string
  component: string
  componentCode: string
  processId: string
  process: string
  processCode: string
  effectiveDate: string
  standardCapacity: number
  unit: string
  remark: string
  updatedAt: string
  updatedBy: string
}

export interface ActualRow {
  processId: string
  process: string
  resourceCode: string
  values: Record<string, number | null>
}
