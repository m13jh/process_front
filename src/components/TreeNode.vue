<script setup lang="ts">
import { ref, watch } from 'vue'
import type { ProcessNode } from '../types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ node: ProcessNode; selectedId: string; level?: number; expandAll?: boolean }>()
const emit = defineEmits<{ select: [node: ProcessNode] }>()
const expanded = ref((props.level || 0) < 2)

watch(() => props.expandAll, value => {
  if (typeof value === 'boolean') expanded.value = value
})
</script>

<template>
  <div class="tree-node">
    <button
      class="tree-row"
      :class="[{ selected: selectedId === node.id }, `level-${level || 0}`]"
      :style="{ paddingLeft: `${12 + (level || 0) * 20}px` }"
      @click="emit('select', node)"
    >
      <span class="tree-toggle" :class="{ placeholder: !node.children?.length }" @click.stop="node.children?.length && (expanded = !expanded)">
        <AppIcon :name="expanded ? 'chevron-down' : 'chevron-right'" :size="14" />
      </span>
      <span class="tree-kind"><AppIcon :name="node.type === 'category' ? 'layers' : node.type === 'component' ? 'box' : 'tree'" :size="16" /></span>
      <span class="tree-label"><b>{{ node.name }}<small v-if="node.meta">（{{ node.meta }}）</small></b></span>
    </button>
    <div v-if="node.children?.length && expanded" class="tree-children">
      <TreeNode v-for="child in node.children" :key="child.id" :node="child" :selected-id="selectedId" :level="(level || 0) + 1" :expand-all="expandAll" @select="emit('select', $event)" />
    </div>
  </div>
</template>
