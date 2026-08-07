<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'

export interface SearchOption { value: string; label: string; description?: string }

const props = defineProps<{
  modelValue: string
  options: SearchOption[]
  placeholder?: string
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const root = ref<HTMLElement>()
const open = ref(false)
const query = ref('')

const selected = computed(() => props.options.find(option => option.value === props.modelValue))
const filtered = computed(() => {
  const term = query.value.trim().toLowerCase()
  return props.options.filter(option => !term || `${option.label} ${option.description || ''}`.toLowerCase().includes(term))
})

watch(() => props.modelValue, () => { query.value = '' })

function choose(value: string) {
  emit('update:modelValue', value)
  open.value = false
  query.value = ''
}

function clear(event: MouseEvent) {
  event.stopPropagation()
  emit('update:modelValue', '')
  open.value = false
  query.value = ''
}

function onOutside(event: MouseEvent) {
  if (!root.value?.contains(event.target as Node)) open.value = false
}

onMounted(() => document.addEventListener('mousedown', onOutside))
onUnmounted(() => document.removeEventListener('mousedown', onOutside))
</script>

<template>
  <div ref="root" class="search-select" :class="{ open, disabled }">
    <button type="button" class="search-select-trigger" :disabled="disabled" @click="open = !open">
      <span :class="{ placeholder: !selected }">{{ selected?.label || placeholder || '请选择' }}</span>
      <span class="select-tail">
        <span v-if="modelValue" class="select-clear" title="清除" aria-label="清除当前条件" @click="clear">×</span>
        <AppIcon name="chevron-down" :size="14" />
      </span>
    </button>
    <div v-if="open" class="search-select-menu">
      <div class="search-select-input"><AppIcon name="search" :size="14" /><input v-model="query" autofocus placeholder="输入关键字模糊查询" /></div>
      <div class="search-select-options">
        <button v-for="option in filtered" :key="option.value" type="button" :class="{ selected: option.value === modelValue }" @click="choose(option.value)">
          <span><b>{{ option.label }}</b><small v-if="option.description">{{ option.description }}</small></span>
          <span v-if="option.value === modelValue" class="checkmark">✓</span>
        </button>
        <div v-if="!filtered.length" class="search-select-empty">未找到匹配项</div>
      </div>
    </div>
  </div>
</template>
