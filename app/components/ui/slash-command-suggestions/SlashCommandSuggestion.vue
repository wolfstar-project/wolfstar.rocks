<script setup lang="ts">
import type { HTMLAttributes } from "vue"

import { cn } from "@/lib/utils"

/* Rows under a bot's heading carry no icon: the heading has it. */
const hasIcon = !!useSlots().icon

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes["class"]
    /** Command path without the leading slash, e.g. `moderation ban`. */
    name: string
    description?: string
    /** Name of the app the command belongs to, shown on the right. */
    appLabel?: string
    active?: boolean
    disabled?: boolean
  }>(),
  { active: false, disabled: false }
)
</script>

<template>
  <!--
    In a picker narrower than 480px, the app name moves beside the command
    name, and the description takes the full width under them, on up to two
    lines.
  -->
  <div
    role="option"
    :aria-selected="props.active"
    :aria-disabled="props.disabled || undefined"
    :data-state="props.active ? 'active' : 'inactive'"
    :style="{
      '--slash-suggestion-text-col': hasIcon ? 2 : 1,
      '--slash-suggestion-label-col': hasIcon ? 3 : 2,
    }"
    :class="
      cn(
        'grid min-h-14 items-center gap-3 rounded-[var(--newt-radius-md)] px-2 py-1.5',
        '[@container_(max-width:480px)]:gap-x-2 [@container_(max-width:480px)]:gap-y-0.5',
        props.disabled
          ? 'cursor-default opacity-60'
          : 'cursor-pointer hover:bg-newt-bg-hover',
        'data-[state=active]:bg-newt-bg-active',
        hasIcon ? 'grid-cols-[auto_minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_auto]',
        props.class
      )
    "
  >
    <slot name="icon" />
    <div
      class="flex min-w-0 flex-col gap-0.5 [@container_(max-width:480px)]:contents"
    >
      <span
        class="text-base font-medium leading-tight text-newt-text-primary [@container_(max-width:480px)]:row-start-1 [@container_(max-width:480px)]:col-start-[var(--slash-suggestion-text-col)]"
      >
        /{{ props.name }}
      </span>
      <span
        v-if="props.description"
        class="truncate text-xs leading-snug text-newt-text-secondary [@container_(max-width:480px)]:col-[var(--slash-suggestion-text-col)/-1] [@container_(max-width:480px)]:row-start-2 [@container_(max-width:480px)]:line-clamp-2 [@container_(max-width:480px)]:whitespace-normal"
      >
        {{ props.description }}
      </span>
    </div>
    <span
      v-if="props.appLabel"
      class="shrink-0 text-xs text-newt-text-secondary [@container_(max-width:480px)]:col-start-[var(--slash-suggestion-label-col)] [@container_(max-width:480px)]:row-start-1"
    >
      {{ props.appLabel }}
    </span>
  </div>
</template>
