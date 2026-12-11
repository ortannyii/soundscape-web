import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition ?? { top: 0 }
  },
  routes: [
    { path: '/', name: 'home', component: HomeView },
    {
      path: '/explore',
      name: 'explore',
      component: () => import('../views/ExploreView.vue'),
      meta: { title: '场景探索' },
    },
    {
      path: '/studio/:id',
      name: 'studio',
      component: () => import('../views/StudioView.vue'),
      props: true,
      meta: { title: '创作工作台' },
    },
    {
      path: '/collection',
      name: 'collection',
      component: () => import('../views/StatusView.vue'),
      props: { title: '我的声境', message: '作品保存与管理将在工作台接入后开放。' },
      meta: { title: '我的声境' },
    },
    {
      path: '/focus',
      name: 'focus',
      component: () => import('../views/StatusView.vue'),
      props: { title: '专注模式', message: '专注计时将在专注模块接入后开放。' },
      meta: { title: '专注模式' },
    },
    {
      path: '/analytics',
      name: 'analytics',
      component: () => import('../views/StatusView.vue'),
      props: { title: '专注统计', message: '专注统计会在专注记录功能接入后开放。' },
      meta: { title: '专注统计' },
    },
    {
      path: '/:pathMatch(.*)*',
      component: () => import('../views/StatusView.vue'),
      props: { title: '页面未找到', message: '可以返回场景探索继续浏览。' },
      meta: { title: '页面未找到' },
    },
  ],
})

router.afterEach((to) => {
  const title = to.meta.title
  document.title = typeof title === 'string' ? `${title} · SoundScape 声境` : 'SoundScape 声境'
})

export default router
