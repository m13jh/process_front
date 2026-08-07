<script setup lang="ts">
import { useRoute } from 'vue-router'
import AppIcon from './components/AppIcon.vue'

const route = useRoute()
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <router-link class="brand" to="/">
        <span class="brand-mark"><AppIcon name="factory" :size="22" /></span>
        <span>
          <strong>大工序产能维护</strong>
          <small>Capacity Operations</small>
        </span>
      </router-link>
      <nav class="main-nav" aria-label="主导航">
        <router-link to="/" :class="{ active: route.name === 'overview' }">
          <AppIcon name="dashboard" :size="17" />产能总览
        </router-link>
        <router-link to="/capacity/storage-converter" :class="{ active: route.name === 'maintenance' }">
          <AppIcon name="calendar" :size="17" />实际产能
        </router-link>
      </nav>
      <div class="header-actions">
        <button class="icon-button" aria-label="消息"><AppIcon name="bell" :size="19" /><i></i></button>
        <span class="header-divider"></span>
        <div class="user-block">
          <span class="avatar">王</span>
          <span><b>王晓敏</b><small>计划运营员</small></span>
          <AppIcon name="chevron-down" :size="14" />
        </div>
      </div>
    </header>
    <main class="app-main"><router-view /></main>
  </div>
</template>
