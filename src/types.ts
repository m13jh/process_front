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
  configured: boolean
  categoryId: string
  categoryCode: string
  category: string
  componentId: string
  component: string
  componentCode: string
  processId: string
  process: string
  processCode: string
  resourceKey: string
  resourceName: string
  effectiveDate: string
  endDate: string
  standardCapacity: number
  priority: number
  unit: string
  remark: string
  updatedAt: string
  updatedBy: string
}

/** 工艺模板中的组件、工序和资源关系。 */
export interface ProcessResourceRelation {
  werks: string
  categoryCode: string
  categoryName: string
  componentCode: string
  componentName: string
  processCode: string
  processName: string
  resourceCode: string
  resourceName: string
}

export interface ActualRow {
  category: string
  component: string
  processId: string
  process: string
  resourceCode: string
  resourceName: string
  values: Record<string, number | null>
}

/** 后端 T_PP_BASE_PROC_CAP 对应结构。 */
export interface BaseProcCap {
  guid: string
  zjdl: string
  zjxl: string
  processKey: string
  resourceKey: string
  startDate: string
  endDate: string | null
  capacity: number
  priority: number | null
  memo: string | null
  flag: number
  iner: string | null
  indt: string | null
  uper: string | null
  updt: string | null
}

/** 后端 T_PP_PROD_PROC_CAP 对应结构。 */
export interface ProdProcCap {
  guid: string
  zjdl: string
  zjxl: string
  processKey: string
  resourceKey: string
  prodDate: string
  capacity: number | null
  memo: string | null
  flag: number
}

export interface ActualCapacitySaveItem {
  zjdl: string
  zjxl: string
  processKey: string
  resourceKey: string
  prodDate: string
  capacity: number | null
  memo?: string
}
