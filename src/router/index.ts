import { createRouter, createWebHistory } from "vue-router";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/",
      name: "Home",
      redirect: "/ai-briefing",
    },
    {
      path: "/ai-briefing",
      name: "AiBriefing",
      component: () => import("@/views/ai-briefing/index.vue"),
    },
    {
      // 站内现货占位页：AI 摘要符号跳转目标（独立 demo 无真实交易页）
      path: "/spot/:symbol",
      name: "Spot",
      component: () => import("@/views/spot-placeholder.vue"),
    },
  ],
});

export default router;
