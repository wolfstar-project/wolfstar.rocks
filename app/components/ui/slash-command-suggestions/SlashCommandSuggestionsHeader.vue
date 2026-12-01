<script setup lang="ts">
import type { HTMLAttributes } from "vue"

import { cn } from "@/lib/utils"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()
</script>

<template>
  <!--
    Sticky section header, as used by the "Frequently Used" block. Its top
    padding is the gap above the section: the list has none, so a row never
    scrolls into a strip above the header.
  -->
  <p
    role="presentation"
    :class="
      cn(
        'sticky top-0 z-[1] m-0 flex items-center gap-2 bg-newt-bg-floating px-2 pb-1.5 pt-3 text-[13px] font-semibold leading-4 text-newt-text-primary',
        props.class
      )
    "
  >
    <slot />
  </p>
</template>
