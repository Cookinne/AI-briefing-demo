<template>
  <svg
    aria-hidden="true"
    fill="none"
    pointer-events="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="2"
    :height="size"
    :width="size"
    viewBox="0 0 24 24"
  >
    <path
      v-if="name === 'x'"
      d="M18 6L6 18M6 6L18 18"
    />
    <path
      v-else-if="name === 'chevron-left'"
      d="M15 18L9 12L15 6"
    />
    <path
      v-else-if="name === 'chevron-right'"
      d="M9 19L16 12L9 5"
    />
    <template v-else-if="name === 'sun'">
      <circle
        cx="12"
        cy="12"
        r="4"
      />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </template>
    <path
      v-else-if="name === 'moon'"
      d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"
    />
    <template v-else-if="name === 'star'">
      <path d="M11.5 3.2a.55.55 0 0 1 1 0l2.5 5.2 5.7.8a.55.55 0 0 1 .3.94l-4.15 4 1 5.65a.55.55 0 0 1-.8.58L12 17.6l-5.1 2.7a.55.55 0 0 1-.8-.58l1-5.65-4.15-4a.55.55 0 0 1 .3-.94l5.7-.8z" />
    </template>
    <template v-else-if="name === 'search'">
      <circle
        cx="11"
        cy="11"
        r="7"
      />
      <path d="m20 20-3.5-3.5" />
    </template>
    <template v-else-if="name === 'bell'">
      <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </template>
    <path
      v-else-if="name === 'plus'"
      d="M12 5v14M5 12h14"
    />
    <template v-else-if="name === 'trash'">
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </template>
    <path
      v-else-if="name === 'zap'"
      d="M13 2 4 14h6l-1 8 9-12h-6z"
    />
    <template v-else-if="name === 'activity'">
      <path d="M22 12h-4l-3 8-6-16-3 8H2" />
    </template>
    <template v-else-if="name === 'gear'">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle
        cx="12"
        cy="12"
        r="3"
      />
    </template>
    <template v-else-if="name === 'flame'">
      <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
    </template>
    <template v-else-if="name === 'sparkles'">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
      <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />
    </template>
    <template v-else-if="name === 'command'">
      <path d="M15 6a3 3 0 1 1 3 3h-3zm0 0v6m0 0h6a3 3 0 1 1-3 3v-3zm0 0H9m6 0v6a3 3 0 1 1-3-3h3zm-6 0H3a3 3 0 1 1 3-3h3zm0 0V6a3 3 0 1 1 3 3h-3z" />
    </template>
    <template v-else-if="name === 'grip'">
      <circle
        cx="9"
        cy="6"
        r="1.3"
      />
      <circle
        cx="15"
        cy="6"
        r="1.3"
      />
      <circle
        cx="9"
        cy="12"
        r="1.3"
      />
      <circle
        cx="15"
        cy="12"
        r="1.3"
      />
      <circle
        cx="9"
        cy="18"
        r="1.3"
      />
      <circle
        cx="15"
        cy="18"
        r="1.3"
      />
    </template>
    <template v-else-if="name === 'alert'">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </template>
    <template v-else-if="name === 'chevron-up'">
      <path d="m18 15-6-6-6 6" />
    </template>
    <path
      v-else-if="name === 'arrow-up-right'"
      d="M7 17L17 7M9 7h8v8"
    />
  </svg>
</template>

<script setup lang="ts">
defineOptions({ name: "SvgIcon" });

// demo 项目线性图标全集，内联替代原项目的 unplugin-icons 全量映射
defineProps<{
  name:
    | "x"
    | "chevron-left"
    | "chevron-right"
    | "sun"
    | "moon"
    | "star"
    | "search"
    | "bell"
    | "plus"
    | "trash"
    | "zap"
    | "activity"
    | "gear"
    | "flame"
    | "sparkles"
  | "command"
  | "arrow-up-right"
  | "grip"
  | "alert"
  | "chevron-up";
  size?: string;
}>();
</script>
