<script setup lang="ts">
import type { HTMLAttributes } from "vue"

import { cn } from "@/lib/utils"

const props = withDefaults(
  defineProps<{ class?: HTMLAttributes["class"]; active?: boolean }>(),
  { active: false }
)
</script>

<template>
  <button
    type="button"
    :aria-pressed="props.active"
    :data-state="props.active ? 'active' : 'inactive'"
    :class="
      cn(
        'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-newt-text-muted transition-colors duration-fast ease-newt',
        'hover:bg-newt-bg-hover hover:text-newt-text-primary',
        /* The selected app wears a ring 2px outside the button, so it stays concentric with the icon. */
        'data-[state=active]:text-newt-text-primary data-[state=active]:shadow-[0_0_0_2px_var(--newt-text-link)]',
        /* The keyboard ring sits outside the selected one. The rail's padding leaves room for both. */
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-newt-text-primary data-[state=active]:focus-visible:outline-offset-4',
        props.class
      )
    "
  >
    <slot />
  </button>
</template>
