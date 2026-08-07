import type { ActualRow, CapacityRecord, ProcessNode } from '../types'

export const processTree: ProcessNode[] = [
  {
    id: 'storage-system', name: '储能系统', type: 'category', code: 'ESS', meta: '3 个组件小类', children: [
      {
        id: 'storage-converter', name: '储能变流器', type: 'component', code: 'PCS-OC', meta: '户外柜', children: [
          { id: 'outdoor-integration', name: '户外柜集成', type: 'process', code: 'OP-PCS-01', meta: '敏捷' },
          { id: 'outdoor-testing', name: '户外柜试验', type: 'process', code: 'OP-PCS-02', meta: '敏捷' },
          { id: 'outdoor-final', name: '户外柜收尾', type: 'process', code: 'OP-PCS-03', meta: '敏捷' },
        ],
      },
      {
        id: 'modular-converter', name: '模块化变流器', type: 'component', code: 'PCS-MOD', meta: '风冷', children: [
          { id: 'module-integration', name: '模块化变流器集成', type: 'process', code: 'OP-MOD-01', meta: '敏捷' },
          { id: 'module-testing', name: '模块化变流器试验', type: 'process', code: 'OP-MOD-02', meta: '敏捷' },
        ],
      },
      {
        id: 'battery-module', name: '电池模组', type: 'component', code: 'BAT-MOD', meta: '液冷', children: [
          { id: 'battery-assembly', name: '电池模组集成试验', type: 'process', code: 'OP-BAT-01', meta: '常规' },
        ],
      },
    ],
  },
  {
    id: 'pv-inverter', name: '光伏逆变器', type: 'category', code: 'PVI', meta: '2 个组件小类', children: [
      {
        id: 'pv-module', name: '光伏模组', type: 'component', code: 'PV-MOD', meta: '模组', children: [
          { id: 'pv-integration', name: '光伏模组集成实验', type: 'process', code: 'OP-PV-01', meta: '常规' },
          { id: 'pv-testing', name: '光伏模组试验', type: 'process', code: 'OP-PV-02', meta: '常规' },
        ],
      },
      {
        id: 'string-inverter', name: '组串式变流器', type: 'component', code: 'STR-INV', meta: '组串式', children: [
          { id: 'string-assembly', name: '组串式变流器装配', type: 'process', code: 'OP-STR-01', meta: '常规' },
          { id: 'string-testing', name: '组串式变流器测试', type: 'process', code: 'OP-STR-02', meta: '常规' },
        ],
      },
    ],
  },
]

const baseRecords = [
  ['storage-system', '储能系统', 'storage-converter', '储能变流器', 'PCS-OC', 'outdoor-integration', '户外柜集成', 'OP-PCS-01', 150, '2026-07-01', '自动化工位改造后产能'],
  ['storage-system', '储能系统', 'storage-converter', '储能变流器', 'PCS-OC', 'outdoor-testing', '户外柜试验', 'OP-PCS-02', 150, '2026-07-01', '试验台标准节拍'],
  ['storage-system', '储能系统', 'storage-converter', '储能变流器', 'PCS-OC', 'outdoor-final', '户外柜收尾', 'OP-PCS-03', 80, '2026-07-01', '当前班组配置'],
  ['storage-system', '储能系统', 'modular-converter', '模块化变流器', 'PCS-MOD', 'module-integration', '模块化变流器集成', 'OP-MOD-01', 60, '2026-07-15', '风冷产线'],
  ['storage-system', '储能系统', 'modular-converter', '模块化变流器', 'PCS-MOD', 'module-testing', '模块化变流器试验', 'OP-MOD-02', 45, '2026-07-15', '两班制'],
  ['storage-system', '储能系统', 'battery-module', '电池模组', 'BAT-MOD', 'battery-assembly', '电池模组集成试验', 'OP-BAT-01', 200, '2026-08-01', '液冷线'],
  ['pv-inverter', '光伏逆变器', 'pv-module', '光伏模组', 'PV-MOD', 'pv-integration', '光伏模组集成实验', 'OP-PV-01', 120, '2026-07-31', '模组生产线'],
  ['pv-inverter', '光伏逆变器', 'pv-module', '光伏模组', 'PV-MOD', 'pv-testing', '光伏模组试验', 'OP-PV-02', 96, '2026-07-31', '试验资源约束'],
  ['pv-inverter', '光伏逆变器', 'string-inverter', '组串式变流器', 'STR-INV', 'string-assembly', '组串式变流器装配', 'OP-STR-01', 180, '2026-08-01', '常规配置'],
  ['pv-inverter', '光伏逆变器', 'string-inverter', '组串式变流器', 'STR-INV', 'string-testing', '组串式变流器测试', 'OP-STR-02', 140, '2026-08-01', '常规配置'],
] as const

export const capacityRecords: CapacityRecord[] = baseRecords.map((item, index) => ({
  id: `CAP-${String(index + 1).padStart(4, '0')}`,
  categoryId: item[0], category: item[1], componentId: item[2], component: item[3], componentCode: item[4],
  processId: item[5], process: item[6], processCode: item[7], standardCapacity: item[8], effectiveDate: item[9],
  remark: item[10], unit: '台/日', updatedAt: `2026-08-0${(index % 6) + 1} 14:2${index}`, updatedBy: index % 3 === 0 ? '王晓敏' : '李志远',
}))

export function buildActualRows(componentId: string): ActualRow[] {
  const matched = capacityRecords.filter(item => item.componentId === componentId)
  return matched.map((record, rowIndex) => {
    const values: Record<string, number | null> = {}
    for (let day = 1; day <= 31; day += 1) {
      const key = `2026-08-${String(day).padStart(2, '0')}`
      const variance = ((day * 7 + rowIndex * 11) % 23) - 11
      values[key] = day % 7 === 3 ? null : Math.max(0, record.standardCapacity + variance)
    }
    return { processId: record.processId, process: record.process, resourceCode: record.processCode, values }
  })
}

export function findNode(nodes: ProcessNode[], id: string): ProcessNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node
    const child = node.children ? findNode(node.children, id) : undefined
    if (child) return child
  }
}
