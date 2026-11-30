<script setup lang="ts">
import type { HTMLAttributes } from "vue"

import { cn } from "@/lib/utils"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()
</script>

<template>
  <div :class="cn('mt-2 flex flex-wrap items-center gap-x-4 gap-y-3', props.class)">
    <slot />
  </div>
</template>
