import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import CapacityOverview from './views/CapacityOverview.vue'
import CapacityMaintenance from './views/CapacityMaintenance.vue'
import './styles.css'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'overview', component: CapacityOverview },
    { path: '/capacity/:id?', name: 'maintenance', component: CapacityMaintenance },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior(to) {
    if (to.hash) return { el: to.hash, behavior: 'smooth', top: 88 }
    return { top: 0 }
  },
})

createApp(App).use(router).mount('#app')
