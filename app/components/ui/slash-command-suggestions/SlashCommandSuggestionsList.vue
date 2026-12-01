<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { scrollbarClassName } from "@/components/ui/scrollbar"

import { cn } from "@/lib/utils"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()
</script>

<template>
  <div
    role="listbox"
    :class="
      cn(
        'col-start-2 row-start-1 min-w-0 overflow-y-auto px-2 pb-2 pt-0',
        scrollbarClassName,
        props.class
      )
    "
  >
    <slot />
  </div>
</template>
