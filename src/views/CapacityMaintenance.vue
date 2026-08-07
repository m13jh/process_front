<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import SearchSelect from '../components/SearchSelect.vue'
import { buildActualRows, capacityRecords, findNode, processTree } from '../mock/capacity'
import type { ActualRow } from '../types'

const route = useRoute()
const router = useRouter()
const componentId = computed(() => String(route.params.id || 'storage-converter'))
const componentNode = computed(() => findNode(processTree, componentId.value) || findNode(processTree, 'storage-converter')!)
const componentRecords = computed(() => capacityRecords.filter(row => row.componentId === componentId.value))
const componentOptions = computed(() => capacityRecords.reduce<{ value: string; label: string }[]>((list, row) => {
  if (!list.some(item => item.value === row.componentId)) list.push({ value: row.componentId, label: row.component })
  return list
}, []))
const month = ref('2026-08')
const selectedDate = ref('2026-08-07')
const actualRows = ref<ActualRow[]>(buildActualRows(componentId.value))
const toastMessage = ref('')
const selectionStart = ref<{ row: number; col: number } | null>(null)
const selectionEnd = ref<{ row: number; col: number } | null>(null)
const selecting = ref(false)
const filling = ref(false)
const fillSource = ref<{ top: number; bottom: number; left: number; right: number } | null>(null)

watch(componentId, id => { actualRows.value = buildActualRows(id); clearSelection() }, { immediate: true })

function selectComponent(value: string) {
  router.replace({ name: 'maintenance', params: { id: value } })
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
    return { date: key, day: date.getDate(), current: date.getMonth() === mon - 1, isToday: key === '2026-08-07' }
  })
})

function changeMonth(delta: number) {
  const [year, mon] = month.value.split('-').map(Number)
  const next = new Date(year, mon - 1 + delta, 1)
  month.value = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
}

function standardFor(row: ActualRow) {
  return componentRecords.value.find(item => item.processId === row.processId)?.standardCapacity || 0
}

function itemStatus(row: ActualRow, date: string) {
  const value = row.values[date]
  if (value == null) return 'empty'
  const ratio = value / Math.max(1, standardFor(row))
  if (ratio > 1.2) return 'danger'
  if (ratio < .8) return 'warning'
  return 'normal'
}

function itemActuals(date: string) {
  return actualRows.value.map(row => ({ row, value: row.values[date], status: itemStatus(row, date) })).filter(item => item.value != null)
}

const matrixDates = computed(() => Array.from({ length: 15 }, (_, index) => {
  const [year, mon] = month.value.split('-').map(Number)
  const date = new Date(year, mon - 1, index + 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}))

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

onMounted(() => document.addEventListener('mouseup', finishPointerAction))
onUnmounted(() => document.removeEventListener('mouseup', finishPointerAction))
</script>

<template>
  <div class="page-wrap actual-page" @copy="copySelection" @paste="pasteCells">
    <div v-if="toastMessage" class="toast"><span>✓</span>{{ toastMessage }}</div>
    <section class="actual-page-toolbar">
      <div><button class="back-button" @click="router.push('/')"><AppIcon name="arrow-left" />返回产能总览</button><h1>实际产能维护</h1><p>按物品维护每日实际生产件数，日历与明细表实时联动。</p></div>
      <label><span>当前组件小类</span><SearchSelect :model-value="componentId" :options="componentOptions" @update:model-value="selectComponent" /></label>
    </section>

    <section class="maintenance-card actual-only-card">
      <header class="section-header">
        <div><span class="section-number purple"><AppIcon name="calendar" :size="17" /></span><span><h2>{{ componentNode.name }}实际产能日历</h2><p>每天展示各物品实际生产件数</p></span></div>
        <div class="legend"><span><i class="normal"></i>正常</span><span><i class="warning"></i>偏低</span><span><i class="danger"></i>超出标准 ±20%</span><span><i class="empty"></i>未录入</span></div>
      </header>
      <div class="calendar-toolbar">
        <div class="month-switch"><button @click="changeMonth(-1)"><AppIcon name="chevron-right" class="flip" /></button><h3>{{ calendarTitle }}</h3><button @click="changeMonth(1)"><AppIcon name="chevron-right" /></button><button class="today-button" @click="month = '2026-08'; selectedDate = '2026-08-07'">今天</button></div>
        <div class="calendar-summary"><span>已录入物品</span><b>{{ actualRows.length }} 项</b><div><i style="width: 87.1%"></i></div></div>
      </div>
      <div class="calendar-grid item-calendar">
        <div v-for="day in ['一','二','三','四','五','六','日']" :key="day" class="calendar-week">周{{ day }}</div>
        <button v-for="cell in calendarCells" :key="cell.date" class="calendar-day item-day" :class="{ outside: !cell.current, selected: selectedDate === cell.date, today: cell.isToday }" @click="selectedDate = cell.date">
          <span class="day-number">{{ cell.day }}<small v-if="cell.isToday">今天</small></span>
          <div v-if="cell.current" class="day-items">
            <span v-for="item in itemActuals(cell.date)" :key="item.row.processId" class="day-item-chip" :class="item.status" :title="`${item.row.process}：${item.value}件`"><b>{{ item.row.process }}</b><em>{{ item.value }}件</em></span>
            <span v-if="!itemActuals(cell.date).length" class="no-items">未录入</span>
          </div>
        </button>
      </div>

      <div class="matrix-section excel-section">
        <div class="matrix-heading">
          <div><h3>物品实际生产明细</h3><p>拖动选择区域，支持 Ctrl+C / Ctrl+V 多行复制粘贴；拖动选区右下角可下拉填充。</p></div>
          <div class="matrix-actions"><span v-if="normalizedSelection" class="selection-count">已选 {{ normalizedSelection.bottom - normalizedSelection.top + 1 }} × {{ normalizedSelection.right - normalizedSelection.left + 1 }}</span><button class="button ghost small" @click="copySelection()"><AppIcon name="clipboard" :size="15" />复制选区</button><button class="button ghost small" @click="pasteCells()"><AppIcon name="clipboard" :size="15" />粘贴</button><button class="button primary small" @click="toast('实际产能已保存（Mock）')"><AppIcon name="save" :size="15" />保存</button></div>
        </div>
        <div class="matrix-wrap excel-wrap">
          <table class="capacity-matrix excel-matrix">
            <thead><tr><th class="row-number-head">#</th><th class="resource-code-col">资源编码</th><th class="sticky-col">资源描述 / 物品</th><th class="start-date-col">起始日期</th><th v-for="(date,index) in matrixDates" :key="date" :class="{ weekend: ['六','日'].includes(weekday(date)) }"><span>第{{ index + 1 }}天</span><small>{{ shortDate(date) }} 周{{ weekday(date) }}</small></th></tr></thead>
            <tbody>
              <tr v-for="(row, rowIndex) in actualRows" :key="row.processId">
                <td class="row-number">{{ rowIndex + 1 }}</td><td class="resource-code-col"><b>{{ row.resourceCode }}</b></td><td class="sticky-col"><b>{{ row.process }}</b><small>{{ componentNode.name }}</small></td><td class="start-date-col">{{ month }}-01</td>
                <td v-for="(date, colIndex) in matrixDates" :key="date" class="excel-cell" :class="[{ selected: isSelected(rowIndex,colIndex), corner: isSelectionCorner(rowIndex,colIndex) }, itemStatus(row,date)]" @mousedown="startSelection(rowIndex,colIndex,$event)" @mouseenter="enterCell(rowIndex,colIndex)">
                  <input v-model.number="row.values[date]" type="number" min="0" @focus="selectionStart = selectionStart || { row: rowIndex, col: colIndex }; selectionEnd = selectionEnd || { row: rowIndex, col: colIndex }" />
                  <i v-if="isSelectionCorner(rowIndex,colIndex)" class="fill-handle" title="拖动下拉填充" @mousedown="startFill"></i>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="matrix-tip"><AppIcon name="info" :size="15" /><span>表格中的每一行代表一个物品；任何编辑、粘贴和下拉填充都会立即反映到上方日历。</span></div>
      </div>
    </section>
  </div>
</template>
