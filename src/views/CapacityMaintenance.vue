<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import SearchSelect from '../components/SearchSelect.vue'
import { getActualCapacity, getBaseCapacity, getProcessRelations, saveActualCapacity } from '../api/capacity'
import { buildActualRows, buildProcessTree, componentId as makeComponentId, findNode, toCapacityRecords } from '../utils/capacity'
import type { ActualCapacitySaveItem, ActualRow, CapacityRecord, ProcessResourceRelation } from '../types'

const route = useRoute()
const router = useRouter()
const baseRecords = ref<CapacityRecord[]>([])
const relations = ref<ProcessResourceRelation[]>([])
const processTree = computed(() => buildProcessTree(relations.value))
const componentId = computed(() => String(route.params.id || ''))
const componentNode = computed(() => findNode(processTree.value, componentId.value) || { name: '未选择组件' })
const componentRecords = computed(() => baseRecords.value.filter(row => row.componentId === componentId.value))
const componentRelations = computed(() => relations.value.filter(row =>
  makeComponentId(row.categoryCode, row.componentCode) === componentId.value))
const componentOptions = computed(() => processTree.value.flatMap(category =>
  (category.children || []).map(component => ({ value: component.id, label: component.name }))))
const now = new Date()
const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const month = ref(todayKey.slice(0, 7))
const selectedDate = ref(todayKey)
const actualRows = ref<ActualRow[]>([])
const originalValues = ref<Record<string, number | null>>({})
const toastMessage = ref('')
const loading = ref(false)
const saving = ref(false)
const selectionStart = ref<{ row: number; col: number } | null>(null)
const selectionEnd = ref<{ row: number; col: number } | null>(null)
const selecting = ref(false)
const filling = ref(false)
const fillSource = ref<{ top: number; bottom: number; left: number; right: number } | null>(null)

watch([componentId, month], () => {
  if (relations.value.length && componentRelations.value.length) loadActualRows()
})

async function loadPage() {
  loading.value = true
  try {
    const [relationRows, capacityRows] = await Promise.all([getProcessRelations(), getBaseCapacity()])
    relations.value = relationRows
    baseRecords.value = toCapacityRecords(capacityRows, relationRows)
    const options = componentOptions.value
    if (!options.length) return toast('工艺模板中没有可维护的组件工序数据')
    if (!options.some(item => item.value === componentId.value)) {
      await router.replace({ name: 'maintenance', params: { id: options[0].value } })
    }
    await loadActualRows()
  } catch (error) {
    toast(error instanceof Error ? error.message : '产能数据加载失败')
  } finally {
    loading.value = false
  }
}

async function loadActualRows() {
  const first = componentRelations.value[0]
  if (!first) return
  loading.value = true
  try {
    const actual = await getActualCapacity(first.categoryCode, first.componentCode, month.value)
    const rows = buildActualRows(componentRelations.value, actual)
    actualRows.value = rows
    originalValues.value = Object.fromEntries(rows.flatMap(row => matrixDates.value.map(date => [
      cellKey(row, date), normalizeCapacity(row.values[date]),
    ])))
    clearSelection()
  } catch (error) {
    toast(error instanceof Error ? error.message : '实际产能加载失败')
  } finally {
    loading.value = false
  }
}

function selectComponent(value: string) {
  router.replace({ name: 'maintenance', params: { id: value } })
}

function confirmDiscardChanges() {
  return dirtyCount.value === 0 || window.confirm(`当前有 ${dirtyCount.value} 项修改尚未保存，离开后将丢失。确定继续吗？`)
}

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (!dirtyCount.value) return
  event.preventDefault()
  event.returnValue = ''
}

function toast(message: string) {
  toastMessage.value = message
  window.setTimeout(() => { toastMessage.value = '' }, 2300)
}

const calendarTitle = computed(() => {
  const [year, mon] = month.value.split('-').map(Number)
  return `${year} 年 ${mon} 月`
})

type CalendarCell = { date: string; day: number; current: boolean; isToday: boolean }
const calendarCells = computed<CalendarCell[]>(() => {
  const [year, mon] = month.value.split('-').map(Number)
  const first = new Date(year, mon - 1, 1)
  const mondayOffset = (first.getDay() + 6) % 7
  const start = new Date(year, mon - 1, 1 - mondayOffset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    return { date: key, day: date.getDate(), current: date.getMonth() === mon - 1, isToday: key === todayKey }
  })
})

function changeMonth(delta: number) {
  if (!confirmDiscardChanges()) return
  const [year, mon] = month.value.split('-').map(Number)
  const next = new Date(year, mon - 1 + delta, 1)
  month.value = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
  selectedDate.value = `${month.value}-01`
}

function goToday() {
  const todayMonth = todayKey.slice(0, 7)
  if (month.value !== todayMonth && !confirmDiscardChanges()) return
  month.value = todayMonth
  selectedDate.value = todayKey
}

function effectiveCapacityFor(row: ActualRow, date: string) {
  const matched = componentRecords.value
    .filter(item => item.processId === row.processId && item.resourceKey === row.resourceCode)
  const latest = (items: CapacityRecord[]) => [...items].sort((a, b) =>
    b.effectiveDate.localeCompare(a.effectiveDate) || b.updatedAt.localeCompare(a.updatedAt))[0]
  const temporary = latest(matched.filter(item => item.priority === 2
    && item.effectiveDate <= date && !!item.endDate && item.endDate >= date))
  // 长期产能的时间轴由每个版本的开始日期决定，取当天之前最新的一条。
  // 这样新版本开始当天自动切换，也兼容历史数据中长期记录误填结束日期的情况。
  const longTerm = latest(matched.filter(item => item.priority === 1 && item.effectiveDate <= date))
  return temporary || longTerm
}

function itemStatus(row: ActualRow, date: string) {
  const value = normalizeCapacity(row.values[date])
  if (value == null) return 'empty'
  const effective = effectiveCapacityFor(row, date)
  if (!effective) return 'unconfigured'
  if (value < effective.standardCapacity) return 'warning'
  if (effective.standardCapacity > 0 && value > effective.standardCapacity * 1.2) return 'danger'
  return 'normal'
}

function itemActuals(date: string) {
  return actualRows.value.map(row => ({
    row,
    value: normalizeCapacity(row.values[date]),
    status: itemStatus(row, date),
    hint: capacityHint(row, date),
  })).filter(item => item.value != null)
}

const matrixDates = computed(() => {
  const [year, mon] = month.value.split('-').map(Number)
  const dayCount = new Date(year, mon, 0).getDate()
  return Array.from({ length: dayCount }, (_, index) =>
    `${year}-${String(mon).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`)
})

function cellKey(row: ActualRow, date: string) {
  return `${row.processId}|${row.resourceCode}|${date}`
}

function normalizeCapacity(value: unknown): number | null {
  if (value === '' || value == null) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

const referenceDate = computed(() => selectedDate.value.startsWith(`${month.value}-`)
  ? selectedDate.value : `${month.value}-01`)

function referenceCapacityFor(row: ActualRow) {
  return effectiveCapacityFor(row, referenceDate.value)
}

const chartColors = ['#6d5ce8', '#2787d8', '#29a77f', '#e09a2d', '#d95c75', '#7b879c']
const chartMaxValue = computed(() => {
  const max = Math.max(0, ...actualRows.value.flatMap(row => matrixDates.value
    .map(date => normalizeCapacity(row.values[date]) || 0)))
  return Math.max(10, Math.ceil(max / 10) * 10)
})
const chartTicks = computed(() => Array.from({ length: 4 }, (_, index) =>
  Math.round(chartMaxValue.value * (4 - index) / 4)))

function chartBarHeight(row: ActualRow, date: string) {
  return `${(normalizeCapacity(row.values[date]) || 0) / chartMaxValue.value * 100}%`
}

function chartBarTitle(row: ActualRow, date: string) {
  const actual = normalizeCapacity(row.values[date])
  return `${row.process} ${shortDate(date)}：${actual == null ? '未录入' : `${actual} 件`}；${capacityHint(row, date)}`
}

function isDirty(row: ActualRow, date: string) {
  return normalizeCapacity(row.values[date]) !== (originalValues.value[cellKey(row, date)] ?? null)
}

const dirtyCount = computed(() => actualRows.value.reduce((count, row) =>
  count + matrixDates.value.filter(date => isDirty(row, date)).length, 0))

function capacityHint(row: ActualRow, date: string) {
  const effective = effectiveCapacityFor(row, date)
  if (!effective) return '当天未配置有效产能，不参与不足判定'
  const type = effective.priority === 2 ? '临时产能' : '长期产能'
  return `当天按${type} ${effective.standardCapacity} 台/日判定`
}

function shortDate(date: string) {
  const [, mon, day] = date.split('-')
  return `${Number(mon)}/${Number(day)}`
}

function weekday(date: string) {
  return ['日', '一', '二', '三', '四', '五', '六'][new Date(`${date}T00:00:00`).getDay()]
}

const normalizedSelection = computed(() => {
  if (!selectionStart.value || !selectionEnd.value) return null
  return {
    top: Math.min(selectionStart.value.row, selectionEnd.value.row),
    bottom: Math.max(selectionStart.value.row, selectionEnd.value.row),
    left: Math.min(selectionStart.value.col, selectionEnd.value.col),
    right: Math.max(selectionStart.value.col, selectionEnd.value.col),
  }
})

function clearSelection() { selectionStart.value = null; selectionEnd.value = null }
function isSelected(row: number, col: number) {
  const area = normalizedSelection.value
  return !!area && row >= area.top && row <= area.bottom && col >= area.left && col <= area.right
}
function isSelectionCorner(row: number, col: number) {
  const area = normalizedSelection.value
  return !!area && row === area.bottom && col === area.right
}

function startSelection(row: number, col: number, event: MouseEvent) {
  if (filling.value) return
  if (event.shiftKey && selectionStart.value) selectionEnd.value = { row, col }
  else { selectionStart.value = { row, col }; selectionEnd.value = { row, col } }
  selecting.value = true
}

function enterCell(row: number, col: number) {
  if (selecting.value || filling.value) selectionEnd.value = { row, col }
}

function startFill(event: MouseEvent) {
  event.preventDefault(); event.stopPropagation()
  if (!normalizedSelection.value) return
  fillSource.value = { ...normalizedSelection.value }
  filling.value = true
}

function finishPointerAction() {
  if (filling.value && fillSource.value && normalizedSelection.value) {
    const source = fillSource.value
    const target = normalizedSelection.value
    const sourceValues: Array<Array<number | null>> = []
    for (let r = source.top; r <= source.bottom; r += 1) {
      sourceValues.push([])
      for (let c = source.left; c <= source.right; c += 1) sourceValues.at(-1)!.push(actualRows.value[r].values[matrixDates.value[c]])
    }
    for (let r = target.top; r <= target.bottom; r += 1) for (let c = target.left; c <= target.right; c += 1) {
      const sourceRow = (r - source.top) % sourceValues.length
      const sourceCol = (c - source.left) % sourceValues[0].length
      actualRows.value[r].values[matrixDates.value[c]] = sourceValues[sourceRow][sourceCol]
    }
    toast('已完成下拉填充，日历数据已同步')
  }
  selecting.value = false; filling.value = false; fillSource.value = null
}

function selectionText() {
  const area = normalizedSelection.value
  if (!area) return ''
  const lines: string[] = []
  for (let r = area.top; r <= area.bottom; r += 1) {
    const line: string[] = []
    for (let c = area.left; c <= area.right; c += 1) line.push(String(actualRows.value[r].values[matrixDates.value[c]] ?? ''))
    lines.push(line.join('\t'))
  }
  return lines.join('\n')
}

async function copySelection(event?: ClipboardEvent) {
  const text = selectionText()
  if (!text) return toast('请先框选要复制的单元格')
  if (event) { event.preventDefault(); event.clipboardData?.setData('text/plain', text) }
  else {
    try { await navigator.clipboard.writeText(text) } catch { return toast('浏览器未授予剪贴板权限') }
  }
  toast('已复制选中区域')
}

async function pasteCells(event?: ClipboardEvent) {
  const anchor = selectionStart.value
  if (!anchor) return toast('请先选中粘贴起始单元格')
  let text = event?.clipboardData?.getData('text/plain') || ''
  if (!text) {
    try { text = await navigator.clipboard.readText() } catch { return toast('请使用 Ctrl+V 粘贴 Excel 数据') }
  }
  event?.preventDefault()
  const grid = text.replace(/\r/g, '').trimEnd().split('\n').map(line => line.split('\t'))
  grid.forEach((line, rowOffset) => line.forEach((value, colOffset) => {
    const row = actualRows.value[anchor.row + rowOffset]
    const date = matrixDates.value[anchor.col + colOffset]
    if (row && date) row.values[date] = value.trim() === '' ? null : Number(value) || 0
  }))
  selectionEnd.value = { row: Math.min(actualRows.value.length - 1, anchor.row + grid.length - 1), col: Math.min(matrixDates.value.length - 1, anchor.col + Math.max(...grid.map(line => line.length)) - 1) }
  toast(`已粘贴 ${grid.length} 行数据，日历已同步`)
}

async function saveActuals() {
  const items: ActualCapacitySaveItem[] = actualRows.value.flatMap(row => matrixDates.value
    .filter(date => isDirty(row, date))
    .map(date => ({
    zjdl: row.category,
    zjxl: row.component,
    processKey: row.process,
    resourceKey: row.resourceCode,
    prodDate: date,
    capacity: normalizeCapacity(row.values[date]),
  })))
  if (!items.length) return toast('没有检测到修改，无需保存')
  saving.value = true
  try {
    const count = await saveActualCapacity(items)
    toast(`实际产能已保存，共更新 ${count} 条`)
    await loadActualRows()
  } catch (error) {
    toast(error instanceof Error ? error.message : '实际产能保存失败')
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  document.addEventListener('mouseup', finishPointerAction)
  window.addEventListener('beforeunload', handleBeforeUnload)
  loadPage()
})
onUnmounted(() => {
  document.removeEventListener('mouseup', finishPointerAction)
  window.removeEventListener('beforeunload', handleBeforeUnload)
})
onBeforeRouteLeave(confirmDiscardChanges)
onBeforeRouteUpdate(confirmDiscardChanges)
</script>

<template>
  <div class="page-wrap actual-page" @copy="copySelection" @paste="pasteCells">
    <div v-if="toastMessage" class="toast"><span>✓</span>{{ toastMessage }}</div>
    <section class="actual-page-toolbar">
      <div><button class="back-button" @click="router.push('/')"><AppIcon name="arrow-left" />返回产能总览</button><h1>实际产能维护</h1></div>
      <label><span>当前组件小类</span><SearchSelect :model-value="componentId" :options="componentOptions" @update:model-value="selectComponent" /></label>
    </section>

    <section class="maintenance-card actual-only-card">
      <header class="section-header">
        <div><span class="section-number purple"><AppIcon name="calendar" :size="17" /></span><span><h2>{{ componentNode.name }}实际产能</h2></span></div>
        <div class="legend"><span><i class="normal"></i>达标</span><span><i class="warning"></i>产能不足</span><span><i class="danger"></i>超出当前产能 20%</span><span><i class="unconfigured"></i>未配置基准</span><span><i class="empty"></i>未录入</span></div>
      </header>

      <div class="matrix-section excel-section">
        <div class="matrix-heading">
          <div><h3>物品实际生产明细</h3></div>
          <div class="matrix-actions"><span v-if="dirtyCount" class="dirty-count">待保存 {{ dirtyCount }} 格</span><span v-if="normalizedSelection" class="selection-count">已选 {{ normalizedSelection.bottom - normalizedSelection.top + 1 }} × {{ normalizedSelection.right - normalizedSelection.left + 1 }}</span><button class="button ghost small" @click="copySelection()"><AppIcon name="clipboard" :size="15" />复制选区</button><button class="button ghost small" @click="pasteCells()"><AppIcon name="clipboard" :size="15" />粘贴</button><button class="button primary small" :disabled="saving || loading" @click="saveActuals"><AppIcon name="save" :size="15" />{{ saving ? '保存中…' : dirtyCount ? `保存 ${dirtyCount} 项修改` : '保存' }}</button></div>
        </div>
        <div class="matrix-wrap excel-wrap">
          <table class="capacity-matrix excel-matrix" :style="{ width: `${548 + matrixDates.length * 78}px`, minWidth: `${548 + matrixDates.length * 78}px` }">
            <thead><tr><th class="row-number-head">#</th><th class="resource-code-col">资源编码</th><th class="sticky-col">资源描述 / 物品</th><th class="start-date-col">起始日期</th><th class="standard-capacity-col"><span>标准产能</span><small>{{ shortDate(referenceDate) }}</small></th><th v-for="(date,index) in matrixDates" :key="date" :class="{ weekend: ['六','日'].includes(weekday(date)) }"><span>第{{ index + 1 }}天</span><small>{{ shortDate(date) }} 周{{ weekday(date) }}</small></th></tr></thead>
            <tbody>
              <tr v-for="(row, rowIndex) in actualRows" :key="row.processId">
                <td class="row-number">{{ rowIndex + 1 }}</td><td class="resource-code-col"><b>{{ row.resourceCode }}</b></td><td class="sticky-col"><b>{{ row.process }}</b><small>{{ componentNode.name }}</small></td><td class="start-date-col">{{ month }}-01</td><td class="standard-capacity-col"><strong>{{ referenceCapacityFor(row)?.standardCapacity ?? '—' }}</strong><small v-if="referenceCapacityFor(row)">{{ referenceCapacityFor(row)?.priority === 2 ? '临时' : '长期' }}</small></td>
                <td v-for="(date, colIndex) in matrixDates" :key="date" class="excel-cell" :class="[{ selected: isSelected(rowIndex,colIndex), corner: isSelectionCorner(rowIndex,colIndex), dirty: isDirty(row,date) }, itemStatus(row,date)]" :title="capacityHint(row, date)" @mousedown="startSelection(rowIndex,colIndex,$event)" @mouseenter="enterCell(rowIndex,colIndex)">
                  <input v-model.number="row.values[date]" type="number" min="0" @focus="selectionStart = selectionStart || { row: rowIndex, col: colIndex }; selectionEnd = selectionEnd || { row: rowIndex, col: colIndex }" />
                  <i v-if="isSelectionCorner(rowIndex,colIndex)" class="fill-handle" title="拖动下拉填充" @mousedown="startFill"></i>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="capacity-chart-section">
        <div class="chart-heading">
          <h3>{{ componentNode.name }}大工序日产能</h3>
          <div class="chart-legend"><span v-for="(row, index) in actualRows" :key="row.processId"><i :style="{ background: chartColors[index % chartColors.length] }"></i>{{ row.process }}</span></div>
        </div>
        <div class="chart-layout">
          <div class="chart-y-axis"><span v-for="tick in chartTicks" :key="tick">{{ tick }}</span><span>0</span></div>
          <div class="chart-scroll">
            <div class="capacity-chart" :style="{ width: `${Math.max(900, matrixDates.length * 68)}px` }">
              <div class="chart-grid-lines"><i v-for="tick in chartTicks" :key="tick"></i><i></i></div>
              <div class="chart-days">
                <div v-for="date in matrixDates" :key="date" class="chart-day">
                  <div class="chart-bars"><i v-for="(row, rowIndex) in actualRows" :key="row.processId" :style="{ height: chartBarHeight(row, date), background: chartColors[rowIndex % chartColors.length] }" :title="chartBarTitle(row, date)"></i></div>
                  <b>{{ shortDate(date) }}</b><small>周{{ weekday(date) }}</small>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="calendar-section-heading"><h3>月度实际产能日历</h3><small>点击日期可切换上方表格的标准产能参考日</small></div>
      <div class="calendar-toolbar">
        <div class="month-switch"><button @click="changeMonth(-1)"><AppIcon name="chevron-right" class="flip" /></button><h3>{{ calendarTitle }}</h3><button @click="changeMonth(1)"><AppIcon name="chevron-right" /></button><button class="today-button" @click="goToday">今天</button></div>
      </div>
      <div class="calendar-grid item-calendar">
        <div v-for="day in ['一','二','三','四','五','六','日']" :key="day" class="calendar-week">周{{ day }}</div>
        <button v-for="cell in calendarCells" :key="cell.date" class="calendar-day item-day" :class="{ outside: !cell.current, selected: selectedDate === cell.date, today: cell.isToday }" @click="selectedDate = cell.date">
          <span class="day-number">{{ cell.day }}<small v-if="cell.isToday">今天</small></span>
          <div v-if="cell.current" class="day-items">
            <span v-for="item in itemActuals(cell.date)" :key="item.row.processId" class="day-item-chip" :class="item.status" :title="`${item.row.process}：${item.value}件；${item.hint}`"><b>{{ item.row.process }}</b><em>{{ item.value }}件</em></span>
            <span v-if="!itemActuals(cell.date).length" class="no-items">未录入</span>
          </div>
        </button>
      </div>
    </section>
  </div>
</template>
