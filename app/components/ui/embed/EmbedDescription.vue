<script setup lang="ts">
import type { HTMLAttributes } from "vue"

import { cn } from "@/lib/utils"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()
</script>

<template>
  <div
    :class="
      cn('text-[14px] leading-[20px] text-newt-text-secondary [overflow-wrap:anywhere]', props.class)
    "
  >
    <slot />
  </div>
</template>
