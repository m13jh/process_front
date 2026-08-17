import type { ActualRow, BaseProcCap, CapacityRecord, ProcessNode, ProcessResourceRelation, ProdProcCap } from '../types'

export const categoryId = (name: string) => `category:${name}`
export const componentId = (category: string, component: string) => `component:${category}|${component}`
export const processId = (category: string, component: string, process: string) => `process:${category}|${component}|${process}`

function matchesRelation(item: BaseProcCap, relation: ProcessResourceRelation) {
  return (item.zjdl === relation.categoryCode || item.zjdl === relation.categoryName)
    && (item.zjxl === relation.componentCode || item.zjxl === relation.componentName)
    && (item.processKey === relation.processCode || item.processKey === relation.processName)
    && item.resourceKey === relation.resourceCode
}

export const relationKey = (relation: ProcessResourceRelation) =>
  `${relation.categoryCode}|${relation.componentCode}|${relation.processCode}|${relation.resourceCode}`

export function toCapacityRecords(items: BaseProcCap[], relations: ProcessResourceRelation[] = []): CapacityRecord[] {
  return items.map(item => {
    const relation = relations.find(candidate => matchesRelation(item, candidate))
    const categoryCode = relation?.categoryCode || item.zjdl
    const componentCode = relation?.componentCode || item.zjxl
    const processCode = relation?.processCode || item.processKey
    return {
    id: item.guid,
    configured: true,
    categoryId: categoryId(categoryCode),
    categoryCode,
    category: relation?.categoryName || item.zjdl,
    componentId: componentId(categoryCode, componentCode),
    component: relation?.componentName || item.zjxl,
    componentCode,
    processId: processId(categoryCode, componentCode, processCode),
    process: relation?.processName || item.processKey,
    processCode,
    resourceKey: item.resourceKey,
    resourceName: relation?.resourceName || item.resourceKey,
    effectiveDate: item.startDate,
    endDate: item.endDate || '',
    standardCapacity: item.capacity,
    priority: item.priority || 0,
    unit: '台/日',
    remark: item.memo || '',
    updatedAt: item.updt || item.indt || '',
    updatedBy: item.uper || item.iner || '',
  }})
}

/** 由工艺模板关系构造左侧三级导航，不依赖产能表。 */
export function buildProcessTree(relations: ProcessResourceRelation[]): ProcessNode[] {
  const result: ProcessNode[] = []
  for (const row of relations) {
    const rowCategoryId = categoryId(row.categoryCode)
    const rowComponentId = componentId(row.categoryCode, row.componentCode)
    const rowProcessId = processId(row.categoryCode, row.componentCode, row.processCode)
    let category = result.find(item => item.id === rowCategoryId)
    if (!category) {
      category = { id: rowCategoryId, name: row.categoryName, type: 'category', code: row.categoryCode, children: [] }
      result.push(category)
    }
    let component = category.children!.find(item => item.id === rowComponentId)
    if (!component) {
      component = { id: rowComponentId, name: row.componentName, type: 'component', code: row.componentCode, children: [] }
      category.children!.push(component)
    }
    if (!component.children!.some(item => item.id === rowProcessId)) {
      component.children!.push({ id: rowProcessId, name: row.processName, type: 'process', code: row.processCode })
    }
  }
  result.forEach(category => {
    category.meta = `${category.children?.length || 0} 个组件小类`
    category.children?.forEach(component => { component.meta = `${component.children?.length || 0} 道工序` })
  })
  return result
}

export function unconfiguredCapacityRecord(relation: ProcessResourceRelation): CapacityRecord {
  return {
    id: `unconfigured:${relationKey(relation)}`,
    configured: false,
    categoryId: categoryId(relation.categoryCode),
    categoryCode: relation.categoryCode,
    category: relation.categoryName,
    componentId: componentId(relation.categoryCode, relation.componentCode),
    component: relation.componentName,
    componentCode: relation.componentCode,
    processId: processId(relation.categoryCode, relation.componentCode, relation.processCode),
    process: relation.processName,
    processCode: relation.processCode,
    resourceKey: relation.resourceCode,
    resourceName: relation.resourceName,
    effectiveDate: '',
    endDate: '',
    standardCapacity: 0,
    priority: 0,
    unit: '台/日',
    remark: '',
    updatedAt: '',
    updatedBy: '',
  }
}

export function findNode(nodes: ProcessNode[], id: string): ProcessNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node
    const child = node.children ? findNode(node.children, id) : undefined
    if (child) return child
  }
}

export function buildActualRows(relations: ProcessResourceRelation[], actual: ProdProcCap[]): ActualRow[] {
  const rows: ActualRow[] = []
  for (const row of relations) {
    const rowProcessId = processId(row.categoryCode, row.componentCode, row.processCode)
    if (!rows.some(item => item.processId === rowProcessId && item.resourceCode === row.resourceCode)) {
      rows.push({
        category: row.categoryCode,
        component: row.componentCode,
        processId: rowProcessId,
        process: row.processName,
        resourceCode: row.resourceCode,
        resourceName: row.resourceName,
        values: {},
      })
    }
  }
  for (const item of actual) {
    const row = rows.find(candidate => {
      const relation = relations.find(value => value.processName === candidate.process
        && value.resourceCode === candidate.resourceCode)
      return relation && (item.processKey === relation.processCode || item.processKey === relation.processName)
        && item.resourceKey === candidate.resourceCode
    })
    if (row) row.values[item.prodDate.slice(0, 10)] = item.capacity
  }
  return rows
}
