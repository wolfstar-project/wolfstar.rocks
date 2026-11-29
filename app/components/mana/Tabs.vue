<template>
	<div data-mana-component="tabs" :data-variant="variant">
		<div class="mana-tabs-strip">
			<div
				ref="list"
				class="mana-tabs-list"
				role="tablist"
				:aria-label="ariaLabel"
				:data-indicator-ready="indicator ? 'true' : undefined"
			>
				<button
					v-for="item in items"
					:id="tabId(item.id)"
					:key="item.id"
					type="button"
					class="mana-tab-item"
					role="tab"
					:aria-selected="item.id === activeId"
					:aria-controls="
						item.id === activeId && $slots.panel ? panelId(item.id) : undefined
					"
					:disabled="item.disabled"
					:tabindex="item.id === activeId ? 0 : -1"
					@click="select(item)"
					@keydown="onKeydown($event, item)"
				>
					<Icon v-if="item.icon" :name="item.icon" size="16px" aria-hidden="true" />
					<ManaText as="span" variant="body-sm/medium" color="currentColor">
						{{ item.label }}
					</ManaText>
					<ManaText
						v-if="item.count !== undefined"
						as="span"
						variant="body-sm/normal"
						color="text-muted"
					>
						({{ item.count }})
					</ManaText>
				</button>
				<div
					v-if="indicator"
					class="mana-tabs-indicator"
					:style="{
						width: `${indicator.width}px`,
						transform: `translateX(${indicator.left}px)`,
					}"
				></div>
			</div>
			<div class="mana-tabs-rail"></div>
		</div>
		<div
			v-if="activeItem && $slots.panel"
			:id="panelId(activeItem.id)"
			class="mana-tab-panel"
			role="tabpanel"
			tabindex="0"
			:aria-labelledby="tabId(activeItem.id)"
		>
			<slot name="panel" :item="activeItem"></slot>
		</div>
	</div>
</template>

<script setup lang="ts">
interface ManaTabItem {
	id: string;
	label: string;
	/** An Iconify name. */
	icon?: string;
	count?: number;
	disabled?: boolean;
}

/**
 * Mana's `Tabs`, with the keyboard of the ARIA tabs pattern: the arrows move
 * the focus and the selection together, Home and End go to the first and the
 * last tab.
 */
const selected = defineModel<string>({ default: "" });

const {
	items,
	variant = "default",
	ariaLabel,
} = defineProps<{
	items: readonly ManaTabItem[];
	variant?: "default" | "overlay" | "pill";
	ariaLabel?: string;
}>();

const baseId = useId();
const list = useTemplateRef("list");
const indicator = ref<{ left: number; width: number } | null>(null);

// The selection only counts while it names an enabled tab, so one tab always keeps the focus.
const activeId = computed(() => {
	const enabled = items.filter((item) => !item.disabled);
	return (enabled.find((item) => item.id === selected.value) ?? enabled[0])?.id ?? "";
});
const activeItem = computed(() => items.find((item) => item.id === activeId.value));

const tabId = (id: string) => `mana-tabs-${baseId}-tab-${id}`;
const panelId = (id: string) => `mana-tabs-${baseId}-panel-${id}`;

function select(item: ManaTabItem) {
	if (item.disabled) return;
	selected.value = item.id;
}

function onKeydown(event: KeyboardEvent, current: ManaTabItem) {
	const enabled = items.filter((item) => !item.disabled);
	const index = enabled.findIndex((item) => item.id === current.id);
	if (index === -1) return;
	let next: ManaTabItem | undefined;
	if (event.key === "ArrowRight") next = enabled[(index + 1) % enabled.length];
	else if (event.key === "ArrowLeft")
		next = enabled[(index - 1 + enabled.length) % enabled.length];
	else if (event.key === "Home") next = enabled[0];
	else if (event.key === "End") next = enabled.at(-1);
	if (!next) return;
	event.preventDefault();
	select(next);
	document.getElementById(tabId(next.id))?.focus();
}

function measure() {
	const active = list.value?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
	indicator.value = active ? { left: active.offsetLeft, width: active.offsetWidth } : null;
}

watch([activeId, () => items], () => nextTick(measure), { flush: "post" });
onMounted(measure);
useResizeObserver(list, measure);
</script>
