import type { ActualRow, BaseProcCap, CapacityRecord, ProcessNode, ProdProcCap } from '../types'

export const categoryId = (name: string) => `category:${name}`
export const componentId = (category: string, component: string) => `component:${category}|${component}`
export const processId = (category: string, component: string, process: string) => `process:${category}|${component}|${process}`

export function toCapacityRecords(items: BaseProcCap[]): CapacityRecord[] {
  return items.map(item => ({
    id: item.guid,
    categoryId: categoryId(item.zjdl),
    category: item.zjdl,
    componentId: componentId(item.zjdl, item.zjxl),
    component: item.zjxl,
    componentCode: item.zjxl,
    processId: processId(item.zjdl, item.zjxl, item.processKey),
    process: item.processKey,
    processCode: item.processKey,
    resourceKey: item.resourceKey,
    effectiveDate: item.startDate,
    endDate: item.endDate || '',
    standardCapacity: item.capacity,
    priority: item.priority || 0,
    unit: '台/日',
    remark: item.memo || '',
    updatedAt: item.updt || item.indt || '',
    updatedBy: item.uper || item.iner || '',
  }))
}

/** 由真实标准产能数据构造左侧三级导航。 */
export function buildProcessTree(records: CapacityRecord[]): ProcessNode[] {
  const result: ProcessNode[] = []
  for (const row of records) {
    let category = result.find(item => item.id === row.categoryId)
    if (!category) {
      category = { id: row.categoryId, name: row.category, type: 'category', code: row.category, children: [] }
      result.push(category)
    }
    let component = category.children!.find(item => item.id === row.componentId)
    if (!component) {
      component = { id: row.componentId, name: row.component, type: 'component', code: row.componentCode, children: [] }
      category.children!.push(component)
    }
    if (!component.children!.some(item => item.id === row.processId)) {
      component.children!.push({ id: row.processId, name: row.process, type: 'process', code: row.processCode })
    }
  }
  result.forEach(category => {
    category.meta = `${category.children?.length || 0} 个组件小类`
    category.children?.forEach(component => { component.meta = `${component.children?.length || 0} 道工序` })
  })
  return result
}

export function findNode(nodes: ProcessNode[], id: string): ProcessNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node
    const child = node.children ? findNode(node.children, id) : undefined
    if (child) return child
  }
}

export function buildActualRows(base: CapacityRecord[], actual: ProdProcCap[]): ActualRow[] {
  const rows: ActualRow[] = []
  for (const row of base) {
    // 同一资源可能存在多个标准有效期，实际产能表只保留一行。
    if (!rows.some(item => item.processId === row.processId && item.resourceCode === row.resourceKey)) {
      rows.push({
        category: row.category,
        component: row.component,
        processId: row.processId,
        process: row.process,
        resourceCode: row.resourceKey,
        values: {},
      })
    }
  }
  for (const item of actual) {
    const row = rows.find(candidate => candidate.process === item.processKey && candidate.resourceCode === item.resourceKey)
    if (row) row.values[item.prodDate.slice(0, 10)] = item.capacity
  }
  return rows
}
