<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import SearchSelect from '../components/SearchSelect.vue'
import TreeNode from '../components/TreeNode.vue'
import { createBaseCapacity, deleteTemporaryCapacity, getBaseCapacity, getProcessRelations, updateBaseCapacity } from '../api/capacity'
import { buildProcessTree, relationKey, toCapacityRecords, unconfiguredCapacityRecord } from '../utils/capacity'
import type { CapacityRecord, ProcessNode, ProcessResourceRelation } from '../types'

const router = useRouter()
const records = ref<CapacityRecord[]>([])
const relations = ref<ProcessResourceRelation[]>([])
const processTree = ref<ProcessNode[]>([])
const selectedId = ref('')
const categoryFilter = ref('')
const componentFilter = ref('')
const processFilter = ref('')
const capacityTypeFilter = ref('')
const startDate = ref('')
const endDate = ref('')
const applied = reactive({ category: '', component: '', process: '', capacityType: '', startDate: '', endDate: '' })
const treeKeyword = ref('')
const treeCollapsed = ref(false)
const expandAll = ref<boolean | undefined>(undefined)
const currentPage = ref(1)
const pageSize = ref(10)
const jumpPage = ref(1)
const editingRecord = ref<CapacityRecord | null>(null)
const toastMessage = ref('')
const loading = ref(false)
const saving = ref(false)
const deleting = ref(false)
type CapacityType = 1 | 2
type EditMode = 'initial-long' | 'adjust-from-long' | 'edit-temporary' | 'create-temporary'
const editMode = ref<EditMode>('initial-long')
const editForm = reactive({ effectiveDate: '', endDate: '', standardCapacity: 0, capacityType: 1 as CapacityType })
const now = new Date()
const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const capacityTypeOptions = [{ value: '1', label: '长期产能' }, { value: '2', label: '临时产能' }]
const categoryOptions = computed(() => processTree.value.map(node => ({ value: node.id, label: node.name })))
const componentOptions = computed(() => processTree.value
  .filter(node => !categoryFilter.value || node.id === categoryFilter.value)
  .flatMap(node => (node.children || []).map(child => ({ value: child.id, label: child.name }))))
const processOptions = computed(() => processTree.value.flatMap(category => (category.children || []).flatMap(component => {
  if (categoryFilter.value && category.id !== categoryFilter.value) return []
  if (componentFilter.value && component.id !== componentFilter.value) return []
  return (component.children || []).map(node => ({ value: node.id, label: node.name }))
})))

/** 维护页展示全部有效配置版本；未配置占位仅在未选择类别时展示。 */
const displayRecords = computed(() => {
  const requestedPriority = Number(applied.capacityType || 0)
  const recordKey = (row: CapacityRecord) => `${row.categoryCode}|${row.componentCode}|${row.processCode}|${row.resourceKey}`
  const configuredKeys = new Set(records.value.map(recordKey))
  const grouped = new Map<string, CapacityRecord[]>()
  records.value
    .filter(row => !requestedPriority || row.priority === requestedPriority)
    .forEach(row => {
      const key = recordKey(row)
      const group = grouped.get(key) || []
      group.push(row)
      grouped.set(key, group)
    })
  grouped.forEach(group => group.sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate)
    || b.priority - a.priority || b.updatedAt.localeCompare(a.updatedAt)))

  const rows: CapacityRecord[] = []
  const visited = new Set<string>()
  relations.value.forEach(relation => {
    const key = relationKey(relation)
    if (visited.has(key)) return
    visited.add(key)
    const matched = grouped.get(key) || []
    if (matched.length) rows.push(...matched)
    else if (!requestedPriority && !configuredKeys.has(key)) {
      rows.push(unconfiguredCapacityRecord(relation))
    }
  })
  grouped.forEach((group, key) => {
    if (!visited.has(key)) rows.push(...group)
  })
  return rows
})

const filteredRecords = computed(() => displayRecords.value.filter(row => (!applied.category || row.categoryId === applied.category)
  && (!applied.component || row.componentId === applied.component)
  && (!applied.process || row.processId === applied.process)
  && (!applied.startDate || !row.configured || !row.endDate || row.endDate >= applied.startDate)
  && (!applied.endDate || !row.configured || row.effectiveDate <= applied.endDate)))

const pageCount = computed(() => Math.max(1, Math.ceil(filteredRecords.value.length / pageSize.value)))
const visibleRecords = computed(() => filteredRecords.value.slice((currentPage.value - 1) * pageSize.value, currentPage.value * pageSize.value))
const adjacentPages = computed(() => {
  const start = Math.max(1, currentPage.value - 2)
  const end = Math.min(pageCount.value, currentPage.value + 2)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
})
const filteredTree = computed(() => {
  const term = treeKeyword.value.trim().toLowerCase()
  if (!term) return processTree.value
  const filterNodes = (nodes: ProcessNode[]): ProcessNode[] => nodes.flatMap(node => {
    const children = node.children ? filterNodes(node.children) : []
    if (node.name.toLowerCase().includes(term) || node.code?.toLowerCase().includes(term) || children.length) return [{ ...node, children }]
    return []
  })
  return filterNodes(processTree.value)
})

async function loadRecords() {
  loading.value = true
  try {
    const [relationRows, capacityRows] = await Promise.all([getProcessRelations(), getBaseCapacity()])
    relations.value = relationRows
    records.value = toCapacityRecords(capacityRows, relationRows)
    processTree.value = buildProcessTree(relationRows)
    if (!selectedId.value) selectedId.value = processTree.value[0]?.id || ''
  } catch (error) {
    showToast(error instanceof Error ? error.message : '标准产能加载失败')
  } finally {
    loading.value = false
  }
}

function showToast(message: string) {
  toastMessage.value = message
  window.setTimeout(() => { toastMessage.value = '' }, 2300)
}

function selectNode(node: ProcessNode) {
  selectedId.value = node.id
  currentPage.value = 1
  if (node.type === 'category') { categoryFilter.value = node.id; componentFilter.value = ''; processFilter.value = '' }
  if (node.type === 'component') {
    componentFilter.value = node.id; processFilter.value = ''
    categoryFilter.value = processTree.value.find(category => category.children?.some(component => component.id === node.id))?.id || ''
  }
  if (node.type === 'process') {
    const category = processTree.value.find(item => item.children?.some(component => component.children?.some(process => process.id === node.id)))
    const component = category?.children?.find(item => item.children?.some(process => process.id === node.id))
    categoryFilter.value = category?.id || ''; componentFilter.value = component?.id || ''; processFilter.value = node.id
  }
  applyFilters()
}

function applyFilters() {
  applied.category = categoryFilter.value
  applied.component = componentFilter.value
  applied.process = processFilter.value
  applied.capacityType = capacityTypeFilter.value
  applied.startDate = startDate.value
  applied.endDate = endDate.value
  currentPage.value = 1
  jumpPage.value = 1
}

function resetFilters() {
  categoryFilter.value = ''; componentFilter.value = ''; processFilter.value = ''; capacityTypeFilter.value = ''; startDate.value = ''; endDate.value = ''
  Object.assign(applied, { category: '', component: '', process: '', capacityType: '', startDate: '', endDate: '' })
  currentPage.value = 1
  jumpPage.value = 1
}

function clearCategory() {
  categoryFilter.value = ''; componentFilter.value = ''; processFilter.value = ''
}

function clearComponent() {
  componentFilter.value = ''; processFilter.value = ''
}

function updateCategory(value: string) {
  if (!value) return clearCategory()
  categoryFilter.value = value; componentFilter.value = ''; processFilter.value = ''
}

function updateComponent(value: string) {
  if (!value) return clearComponent()
  componentFilter.value = value; processFilter.value = ''
}

function openEdit(record: CapacityRecord) {
  editMode.value = !record.configured ? 'initial-long'
    : record.priority === 2 ? 'edit-temporary' : 'adjust-from-long'
  editingRecord.value = record
  editForm.effectiveDate = record.effectiveDate || todayKey
  editForm.endDate = record.priority === 2 ? record.endDate : ''
  editForm.standardCapacity = record.configured ? record.standardCapacity : 0
  editForm.capacityType = record.priority === 2 ? 2 : 1
}

function openCreateTemporary(record: CapacityRecord) {
  openEdit({
    ...record,
    id: `new:${record.categoryCode}|${record.componentCode}|${record.processCode}|${record.resourceKey}`,
    configured: false,
    effectiveDate: '',
    endDate: '',
    standardCapacity: 0,
    priority: 0,
  })
  editMode.value = 'create-temporary'
  editForm.capacityType = 2
}

function isLatestLongTerm(record: CapacityRecord) {
  if (record.priority !== 1) return false
  return !records.value.some(item => item.priority === 1
    && item.categoryCode === record.categoryCode && item.componentCode === record.componentCode
    && item.processCode === record.processCode && item.resourceKey === record.resourceKey
    && item.effectiveDate > record.effectiveDate)
}

function capacityTypeLabel(priority: number) {
  return priority === 2 ? '临时产能' : priority === 1 ? '长期产能' : '未配置'
}

const editModalTitle = computed(() => {
  if (editMode.value === 'initial-long') return '首次配置长期产能'
  if (editMode.value === 'adjust-from-long') return '调整产能'
  if (editMode.value === 'edit-temporary') return '编辑临时产能'
  return '新增临时产能'
})

async function saveEdit() {
  if (!editingRecord.value) return
  if (editMode.value === 'initial-long' && editForm.capacityType !== 1) return showToast('首次配置必须为长期产能')
  if ((editMode.value === 'edit-temporary' || editMode.value === 'create-temporary') && editForm.capacityType !== 2) return showToast('临时产能不能新增长期产能')
  if (editForm.standardCapacity < 0 || !editForm.effectiveDate) return showToast('请填写正确的日期和产能')
  if (editForm.endDate && editForm.endDate < editForm.effectiveDate) return showToast('结束日期不能早于开始日期')
  if (editForm.capacityType === 2 && !editForm.endDate) return showToast('临时产能必须填写结束日期')
  saving.value = true
  try {
    const data = {
      startDate: editForm.effectiveDate,
      endDate: editForm.capacityType === 2 ? editForm.endDate || null : null,
      capacity: editForm.standardCapacity,
      priority: editForm.capacityType,
      memo: capacityTypeLabel(editForm.capacityType),
      operator: 'm13jh',
    }
    const shouldCreate = editMode.value === 'initial-long' || editMode.value === 'create-temporary'
      || (editMode.value === 'adjust-from-long' && editForm.capacityType === 2)
    if (!shouldCreate) {
      await updateBaseCapacity(editingRecord.value.id, data)
    } else {
      await createBaseCapacity({
        ...data,
        zjdl: editingRecord.value.categoryCode,
        zjxl: editingRecord.value.componentCode,
        processKey: editingRecord.value.processCode,
        resourceKey: editingRecord.value.resourceKey,
      })
    }
    await loadRecords()
    editingRecord.value = null
    showToast('产能配置已保存')
  } catch (error) {
    showToast(error instanceof Error ? error.message : '保存失败')
  } finally {
    saving.value = false
  }
}

async function removeTemporary(record: CapacityRecord) {
  if (record.priority !== 2 || !window.confirm(`确定删除 ${record.effectiveDate} 至 ${record.endDate} 的临时产能吗？`)) return
  deleting.value = true
  try {
    await deleteTemporaryCapacity(record.id)
    await loadRecords()
    showToast('临时产能已删除')
  } catch (error) {
    showToast(error instanceof Error ? error.message : '删除失败')
  } finally {
    deleting.value = false
  }
}

function changePage(page: number) {
  currentPage.value = Math.min(pageCount.value, Math.max(1, page))
  jumpPage.value = currentPage.value
}

function changePageSize() {
  currentPage.value = 1
  jumpPage.value = 1
}

function jumpToPage() {
  changePage(Number(jumpPage.value) || 1)
}

onMounted(loadRecords)
</script>

<template>
  <div class="page-wrap overview-page overview-compact">
    <div v-if="toastMessage" class="toast"><span>✓</span>{{ toastMessage }}</div>
    <section class="filter-card advanced-filter-card">
      <div class="filter-title"><AppIcon name="filter" /><b>筛选条件</b></div>
      <label class="field category-filter"><span>产品大类</span><SearchSelect :model-value="categoryFilter" :options="categoryOptions" placeholder="全部产品大类" @update:model-value="updateCategory" /></label>
      <label class="field component-filter"><span>组件小类</span><SearchSelect :model-value="componentFilter" :options="componentOptions" placeholder="全部组件小类" @update:model-value="updateComponent" /></label>
      <label class="field process-filter"><span>大工序</span><SearchSelect v-model="processFilter" :options="processOptions" placeholder="全部大工序" /></label>
      <label class="field capacity-type-filter"><span>产能类别</span><SearchSelect v-model="capacityTypeFilter" :options="capacityTypeOptions" placeholder="全部类别" /></label>
      <label class="field date-range-filter"><span>日期范围</span><div class="date-range-inputs"><div class="clearable-date"><input v-model="startDate" type="date" aria-label="开始日期" /><button v-if="startDate" type="button" title="清除开始日期" aria-label="清除开始日期" @click="startDate = ''">×</button></div><i>至</i><div class="clearable-date"><input v-model="endDate" type="date" aria-label="结束日期" /><button v-if="endDate" type="button" title="清除结束日期" aria-label="清除结束日期" @click="endDate = ''">×</button></div></div></label>
      <div class="filter-actions"><button class="button ghost" @click="resetFilters">重置</button><button class="button primary small" @click="applyFilters"><AppIcon name="search" :size="15" />查询</button></div>
    </section>

    <section class="workspace-card" :class="{ 'tree-is-collapsed': treeCollapsed }">
      <aside class="tree-panel">
        <div class="panel-heading"><div><span class="panel-icon"><AppIcon name="tree" /></span><span><b>产品工序导航</b></span></div><button class="plain-icon" title="收起导航" @click="treeCollapsed = true"><AppIcon name="arrow-left" /></button></div>
        <div class="tree-search"><AppIcon name="search" :size="15" /><input v-model="treeKeyword" placeholder="搜索产品或工序" /></div>
        <div class="tree-tools"><span></span><div><button @click="expandAll = true">全部展开</button><button @click="expandAll = false">全部收起</button></div></div>
        <div class="tree-list"><TreeNode v-for="node in filteredTree" :key="node.id" :node="node" :selected-id="selectedId" :expand-all="expandAll" @select="selectNode" /><div v-if="!filteredTree.length" class="empty-mini">未找到匹配节点</div></div>
      </aside>
      <button v-if="treeCollapsed" class="tree-restore" @click="treeCollapsed = false"><AppIcon name="tree" /><span>展开导航</span><AppIcon name="arrow-right" /></button>

      <div class="data-panel">
        <div class="data-heading"><div><h2>标准产能维护</h2></div><button class="button primary" @click="router.push('/capacity')"><AppIcon name="calendar" :size="16" />维护实际产能</button></div>
        <div class="table-wrap standard-table-wrap"><table class="data-table strict-table"><thead><tr><th>组件小类</th><th>大工序</th><th>资源编码</th><th>类别</th><th>开始日期</th><th>结束日期</th><th class="number-col">产能（台/日）</th><th class="action-col">操作</th></tr></thead>
          <tbody>
            <tr v-for="record in visibleRecords" :key="record.id">
              <td><b>{{ record.component }}</b></td>
              <td><b>{{ record.process }}</b></td>
              <td><b>{{ record.resourceKey }}</b></td>
              <td><span class="capacity-type" :class="record.priority === 2 ? 'temporary' : record.priority === 1 ? 'long-term' : 'unconfigured'">{{ capacityTypeLabel(record.priority) }}</span></td>
              <td><span v-if="record.effectiveDate" class="date-cell"><AppIcon name="calendar" :size="15" />{{ record.effectiveDate }}</span><span v-else>—</span></td>
              <td><span v-if="record.priority === 2" class="date-cell"><AppIcon name="calendar" :size="15" />{{ record.endDate }}</span><span v-else-if="record.priority === 1 && !isLatestLongTerm(record)" class="date-cell"><AppIcon name="calendar" :size="15" />{{ record.endDate }}</span><span v-else-if="record.priority === 1">长期</span><span v-else>—</span></td>
              <td class="number-col"><strong v-if="record.configured" class="capacity-number">{{ record.standardCapacity }}</strong><span v-else>—</span></td>
              <td class="action-col"><div class="row-actions">
                <template v-if="!record.configured"><button class="text-button" @click="openEdit(record)"><AppIcon name="edit" :size="15" />配置长期</button></template>
                <template v-else-if="record.priority === 2"><button class="text-button" @click="openCreateTemporary(record)">+新增临时</button><button class="text-button" @click="openEdit(record)"><AppIcon name="edit" :size="14" />编辑</button><button class="text-button danger-text" :disabled="deleting" @click="removeTemporary(record)">删除</button></template>
                <template v-else-if="isLatestLongTerm(record)"><button class="text-button" @click="openEdit(record)"><AppIcon name="edit" :size="15" />调整</button></template>
                <span v-else class="history-label">历史版本</span>
              </div></td>
            </tr>
            <tr v-if="!visibleRecords.length"><td colspan="8"><div class="empty-state"><AppIcon name="search" :size="28" /><b>{{ loading ? '正在加载数据' : '暂无匹配数据' }}</b><span>{{ loading ? '请稍候…' : '请调整筛选条件后重试' }}</span></div></td></tr>
          </tbody></table></div>
        <footer class="table-footer enhanced-footer">
          <div class="page-summary"><span>共 {{ filteredRecords.length }} 条</span><label>每页<select v-model.number="pageSize" @change="changePageSize"><option :value="10">10 条</option><option :value="20">20 条</option><option :value="50">50 条</option></select></label></div>
          <div class="pagination enhanced-pagination">
            <button :disabled="currentPage === 1" title="上一页" @click="changePage(currentPage - 1)"><AppIcon name="chevron-right" class="flip" :size="14" /></button>
            <button v-if="adjacentPages[0] > 1" @click="changePage(1)">1</button><span v-if="adjacentPages[0] > 2">…</span>
            <button v-for="page in adjacentPages" :key="page" :class="{ current: page === currentPage }" @click="changePage(page)">{{ page }}</button>
            <span v-if="adjacentPages[adjacentPages.length - 1] < pageCount - 1">…</span><button v-if="adjacentPages[adjacentPages.length - 1] < pageCount" @click="changePage(pageCount)">{{ pageCount }}</button>
            <button :disabled="currentPage === pageCount" title="下一页" @click="changePage(currentPage + 1)"><AppIcon name="chevron-right" :size="14" /></button>
            <label class="page-jump">前往<input v-model.number="jumpPage" type="number" min="1" :max="pageCount" @keyup.enter="jumpToPage" />页</label><button class="jump-button" @click="jumpToPage">跳转</button>
          </div>
        </footer>
      </div>
    </section>

    <div v-if="editingRecord" class="modal-backdrop" @mousedown.self="editingRecord = null">
      <section class="edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-title">
        <header><div><span class="modal-icon"><AppIcon name="edit" /></span><span><h2 id="edit-title">{{ editModalTitle }}</h2></span></div><button class="modal-close" aria-label="关闭" @click="editingRecord = null">×</button></header>
        <div class="modal-body">
          <div class="form-grid modal-form strict-modal-form">
            <label><span>开始日期</span><input v-model="editForm.effectiveDate" type="date" /></label>
            <label v-if="editForm.capacityType === 2"><span>结束日期</span><input v-model="editForm.endDate" type="date" /></label>
            <label v-else><span>结束日期</span><input value="无结束日期" disabled /></label>
            <label><span>产品</span><input :value="editingRecord.component" disabled /></label>
            <label><span>大工序</span><input :value="editingRecord.process" disabled /></label>
            <label><span>资源编码</span><input :value="editingRecord.resourceKey" disabled /></label>
            <label><span>类别</span><select v-model.number="editForm.capacityType" :disabled="editMode !== 'adjust-from-long'"><option :value="1">长期产能</option><option :value="2">临时产能</option></select></label>
            <label><span>标准日产能</span><input v-model.number="editForm.standardCapacity" type="number" min="0" /></label>
            <div class="capacity-rule-hint full">{{ editForm.capacityType === 2 ? '临时产能的时间段不能与已有临时产能重叠，且临时记录不能转为长期产能。' : editMode === 'initial-long' ? '首次配置固定为长期产能，长期产能没有结束日期。' : '新增长期版本后，本次开始日期会作为上一长期版本的结束日期。' }}</div>
          </div>
        </div>
        <footer><button class="button ghost" :disabled="saving" @click="editingRecord = null">取消</button><button class="button primary" :disabled="saving" @click="saveEdit"><AppIcon name="save" :size="16" />{{ saving ? '保存中…' : '确认保存' }}</button></footer>
      </section>
    </div>
  </div>
</template>
