<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import SearchSelect from '../components/SearchSelect.vue'
import TreeNode from '../components/TreeNode.vue'
import { getBaseCapacity, updateBaseCapacity } from '../api/capacity'
import { buildProcessTree, toCapacityRecords } from '../utils/capacity'
import type { CapacityRecord, ProcessNode } from '../types'

const records = ref<CapacityRecord[]>([])
const processTree = ref<ProcessNode[]>([])
const selectedId = ref('')
const categoryFilter = ref('')
const componentFilter = ref('')
const processFilter = ref('')
const startDate = ref('')
const endDate = ref('')
const applied = reactive({ category: '', component: '', process: '', startDate: '', endDate: '' })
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
type CapacityType = 1 | 2
const editForm = reactive({ effectiveDate: '', endDate: '', standardCapacity: 0, capacityType: 1 as CapacityType })
const categoryOptions = computed(() => processTree.value.map(node => ({ value: node.id, label: node.name })))
const componentOptions = computed(() => processTree.value
  .filter(node => !categoryFilter.value || node.id === categoryFilter.value)
  .flatMap(node => (node.children || []).map(child => ({ value: child.id, label: child.name }))))
const processOptions = computed(() => processTree.value.flatMap(category => (category.children || []).flatMap(component => {
  if (categoryFilter.value && category.id !== categoryFilter.value) return []
  if (componentFilter.value && component.id !== componentFilter.value) return []
  return (component.children || []).map(node => ({ value: node.id, label: node.name }))
})))

const filteredRecords = computed(() => records.value.filter(row => (!applied.category || row.categoryId === applied.category)
  && (!applied.component || row.componentId === applied.component)
  && (!applied.process || row.processId === applied.process)
  && (!applied.startDate || row.effectiveDate >= applied.startDate)
  && (!applied.endDate || row.effectiveDate <= applied.endDate)))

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
    records.value = toCapacityRecords(await getBaseCapacity())
    processTree.value = buildProcessTree(records.value)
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
    categoryFilter.value = records.value.find(row => row.componentId === node.id)?.categoryId || ''
  }
  if (node.type === 'process') {
    const row = records.value.find(item => item.processId === node.id)
    categoryFilter.value = row?.categoryId || ''; componentFilter.value = row?.componentId || ''; processFilter.value = node.id
  }
  applyFilters()
}

function applyFilters() {
  applied.category = categoryFilter.value
  applied.component = componentFilter.value
  applied.process = processFilter.value
  applied.startDate = startDate.value
  applied.endDate = endDate.value
  currentPage.value = 1
  jumpPage.value = 1
}

function resetFilters() {
  categoryFilter.value = ''; componentFilter.value = ''; processFilter.value = ''; startDate.value = ''; endDate.value = ''
  Object.assign(applied, { category: '', component: '', process: '', startDate: '', endDate: '' })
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
  editingRecord.value = record
  editForm.effectiveDate = record.effectiveDate
  editForm.endDate = record.endDate
  editForm.standardCapacity = record.standardCapacity
  editForm.capacityType = record.priority === 2 ? 2 : 1
}

function capacityTypeLabel(priority: number) {
  return priority === 2 ? '临时产能' : '长期产能'
}

async function saveEdit() {
  if (!editingRecord.value) return
  if (editForm.standardCapacity < 0 || !editForm.effectiveDate) return showToast('请填写正确的日期和产能')
  if (editForm.endDate && editForm.endDate < editForm.effectiveDate) return showToast('结束日期不能早于开始日期')
  if (editForm.capacityType === 2 && !editForm.endDate) return showToast('临时产能必须填写结束日期')
  saving.value = true
  try {
    await updateBaseCapacity(editingRecord.value.id, {
      startDate: editForm.effectiveDate,
      endDate: editForm.endDate || null,
      capacity: editForm.standardCapacity,
      priority: editForm.capacityType,
      memo: capacityTypeLabel(editForm.capacityType),
      operator: '王晓敏',
    })
    await loadRecords()
    editingRecord.value = null
    showToast('产能新版本已保存')
  } catch (error) {
    showToast(error instanceof Error ? error.message : '保存失败')
  } finally {
    saving.value = false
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
      <label class="field"><span>产品大类</span><SearchSelect :model-value="categoryFilter" :options="categoryOptions" placeholder="全部产品大类" @update:model-value="updateCategory" /></label>
      <label class="field"><span>组件小类</span><SearchSelect :model-value="componentFilter" :options="componentOptions" placeholder="全部组件小类" @update:model-value="updateComponent" /></label>
      <label class="field process-filter"><span>大工序</span><SearchSelect v-model="processFilter" :options="processOptions" placeholder="全部大工序" /></label>
      <label class="field date-range-filter"><span>日期范围</span><div class="date-range-inputs"><div class="clearable-date"><input v-model="startDate" type="date" aria-label="开始日期" /><button v-if="startDate" type="button" title="清除开始日期" aria-label="清除开始日期" @click="startDate = ''">×</button></div><i>至</i><div class="clearable-date"><input v-model="endDate" type="date" aria-label="结束日期" /><button v-if="endDate" type="button" title="清除结束日期" aria-label="清除结束日期" @click="endDate = ''">×</button></div></div></label>
      <div class="filter-actions"><button class="button ghost" @click="resetFilters">重置</button><button class="button primary small" @click="applyFilters"><AppIcon name="search" :size="15" />查询</button></div>
    </section>

    <section class="workspace-card" :class="{ 'tree-is-collapsed': treeCollapsed }">
      <aside class="tree-panel">
        <div class="panel-heading"><div><span class="panel-icon"><AppIcon name="tree" /></span><span><b>产品工序导航</b><small>按组织层级筛选</small></span></div><button class="plain-icon" title="收起导航" @click="treeCollapsed = true"><AppIcon name="arrow-left" /></button></div>
        <div class="tree-search"><AppIcon name="search" :size="15" /><input v-model="treeKeyword" placeholder="搜索产品或工序" /></div>
        <div class="tree-tools"><span>工艺知识库</span><div><button @click="expandAll = true">全部展开</button><button @click="expandAll = false">全部收起</button></div></div>
        <div class="tree-list"><TreeNode v-for="node in filteredTree" :key="node.id" :node="node" :selected-id="selectedId" :expand-all="expandAll" @select="selectNode" /><div v-if="!filteredTree.length" class="empty-mini">未找到匹配节点</div></div>
      </aside>
      <button v-if="treeCollapsed" class="tree-restore" @click="treeCollapsed = false"><AppIcon name="tree" /><span>展开导航</span><AppIcon name="arrow-right" /></button>

      <div class="data-panel">
        <div class="data-heading"><div><h2>标准产能维护</h2></div></div>
        <div class="table-wrap standard-table-wrap"><table class="data-table strict-table"><thead><tr><th>组件小类</th><th>大工序</th><th>资源编码</th><th>类别</th><th>生效日期</th><th class="number-col">产能（台/日）</th><th class="action-col">操作</th></tr></thead>
          <tbody>
            <tr v-for="record in visibleRecords" :key="record.id">
              <td><b>{{ record.component }}</b></td>
              <td><b>{{ record.process }}</b></td>
              <td><b>{{ record.resourceKey }}</b></td>
              <td><span class="capacity-type" :class="record.priority === 2 ? 'temporary' : 'long-term'">{{ capacityTypeLabel(record.priority) }}</span></td>
              <td><span class="date-cell"><AppIcon name="calendar" :size="15" />{{ record.effectiveDate }}</span></td>
              <td class="number-col"><strong class="capacity-number">{{ record.standardCapacity }}</strong></td>
              <td class="action-col"><button class="text-button" @click="openEdit(record)"><AppIcon name="edit" :size="15" />编辑</button></td>
            </tr>
            <tr v-if="!visibleRecords.length"><td colspan="7"><div class="empty-state"><AppIcon name="search" :size="28" /><b>{{ loading ? '正在加载数据' : '暂无匹配数据' }}</b><span>{{ loading ? '请稍候…' : '请调整筛选条件后重试' }}</span></div></td></tr>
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
        <header><div><span class="modal-icon"><AppIcon name="edit" /></span><span><h2 id="edit-title">编辑单条标准产能</h2></span></div><button class="modal-close" aria-label="关闭" @click="editingRecord = null">×</button></header>
        <div class="modal-body">
          <div class="form-grid modal-form strict-modal-form">
            <label><span>开始日期</span><input v-model="editForm.effectiveDate" type="date" /></label>
            <label><span>结束日期</span><input v-model="editForm.endDate" type="date" /></label>
            <label><span>产品</span><input :value="editingRecord.component" disabled /></label>
            <label><span>大工序</span><input :value="editingRecord.process" disabled /></label>
            <label><span>资源编码</span><input :value="editingRecord.resourceKey" disabled /></label>
            <label><span>类别</span><select v-model.number="editForm.capacityType"><option :value="1">长期产能</option><option :value="2">临时产能</option></select></label>
            <label><span>标准日产能</span><input v-model.number="editForm.standardCapacity" type="number" min="0" /></label>
            <div class="capacity-rule-hint full">类别会同时写入 T_PP_BASE_PROC_CAP.PRIORITY（1=长期，2=临时）和 MEMO。临时产能到期后，系统自动恢复使用当天有效的长期产能。</div>
          </div>
        </div>
        <footer><button class="button ghost" :disabled="saving" @click="editingRecord = null">取消</button><button class="button primary" :disabled="saving" @click="saveEdit"><AppIcon name="save" :size="16" />{{ saving ? '保存中…' : '确认保存' }}</button></footer>
      </section>
    </div>
  </div>
</template>
