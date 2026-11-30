<script setup lang="ts">
import type { HTMLAttributes } from "vue"

import { cn } from "@/lib/utils"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()
</script>

<template>
  <div
    :class="
      cn(
        'mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-newt-text-muted',
        props.class
      )
    "
  >
    <slot />
  </div>
</template>
