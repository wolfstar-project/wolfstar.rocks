<template>
	<nav class="mana-app-sidebar" :aria-label="label">
		<div v-if="$slots.header" class="mana-app-sidebar-header"><slot name="header"></slot></div>

		<div v-if="searchable" class="mana-app-sidebar-search">
			<ManaTextInput
				v-model="query"
				type="search"
				size="sm"
				clearable
				:placeholder="searchPlaceholder"
				:aria-label="searchPlaceholder"
			>
				<template #leading>
					<UIcon name="ic:round-search" class="size-4 text-(--icon-muted)" />
				</template>
			</ManaTextInput>
		</div>

		<ManaScroller fade class="mana-app-sidebar-scroller">
			<slot name="before"></slot>
			<!-- The fixed groups stick to the top of the scroller, so the general
			     entries stay in reach while a long list of modules scrolls under them. -->
			<div
				v-for="part of parts"
				:key="part.id"
				:class="part.fixed ? 'mana-app-sidebar-fixed' : 'contents'"
			>
				<template v-for="group of part.groups" :key="group.id">
					<slot name="group-before" :group></slot>
					<section
						class="mana-app-sidebar-group"
						:data-collapsed="isCollapsed(group) ? 'true' : undefined"
						:data-labelled="group.label ? 'true' : undefined"
					>
						<div v-if="group.label" class="mana-app-sidebar-group-header">
							<button
								v-if="group.collapsible"
								type="button"
								class="mana-app-sidebar-group-toggle"
								:aria-expanded="!isCollapsed(group)"
								@click="toggle(group)"
							>
								<span class="mana-app-sidebar-group-caret" aria-hidden="true">
									<UIcon name="ic:round-expand-more" class="size-3.5" />
								</span>
								<ManaText as="span" variant="body-xs/medium" color="currentColor">
									{{ group.label }}
								</ManaText>
							</button>
							<ManaText
								v-else
								as="span"
								variant="body-xs/medium"
								color="text-muted"
								class="mana-app-sidebar-group-label"
							>
								{{ group.label }}
							</ManaText>
							<slot
								name="group-trailing"
								:group
								:collapsed="isCollapsed(group)"
							></slot>
						</div>

						<ul v-if="!isCollapsed(group)" class="mana-app-sidebar-list">
							<li
								v-for="item of group.items"
								:key="item.id"
								:class="{ 'mana-app-sidebar-row': $slots['item-trailing'] }"
							>
								<button
									type="button"
									class="mana-app-sidebar-item"
									:disabled="item.disabled"
									:data-active="item.id === activeId ? 'true' : undefined"
									:data-variant="item.variant ?? 'default'"
									:aria-current="item.id === activeId ? 'page' : undefined"
									@click="emit('select', item.id)"
								>
									<span
										v-if="item.icon"
										class="mana-app-sidebar-item-icon"
										aria-hidden="true"
									>
										<UIcon :name="item.icon" class="size-4" />
									</span>
									<ManaText
										as="span"
										variant="body-sm/medium"
										color="currentColor"
										class="mana-app-sidebar-item-label"
									>
										{{ item.label }}
									</ManaText>
									<span
										v-if="$slots['item-badge']"
										class="mana-app-sidebar-item-badge"
									>
										<slot name="item-badge" :item></slot>
									</span>
								</button>
								<slot name="item-trailing" :item></slot>
							</li>
						</ul>
					</section>
				</template>
			</div>
			<p v-if="filtered.length === 0" class="mana-app-sidebar-empty">
				<ManaText as="span" variant="body-sm/normal" color="text-muted">
					<slot name="empty">{{ ts("mana.no_results") }}</slot>
				</ManaText>
			</p>
			<slot name="after"></slot>
		</ManaScroller>

		<div v-if="$slots.footer" class="mana-app-sidebar-footer"><slot name="footer"></slot></div>
	</nav>
</template>

<script setup lang="ts">
import type { ManaSidebarGroup } from "~/utils/mana";

/**
 * Mana's `AppSidebar` block (`packages/svelte/src/lib/blocks/AppSidebar.svelte`):
 * an optional header and filter, groups of items under small labels (a
 * group can fold away), and a footer.
 *
 * Unlike Mana's, a parent may own which groups are folded (`collapsed` with
 * `toggleGroup`), an item's badge is the `item-badge` slot, and the
 * `item-trailing` slot puts a control beside an item rather than inside it.
 * The `before` and `after` slots scroll with the groups, above and below them,
 * and `group-before` puts something above one group.
 */
const {
	groups,
	activeId,
	searchable = false,
	searchPlaceholder,
	label,
	collapsed,
} = defineProps<{
	groups: readonly ManaSidebarGroup[];
	activeId?: string;
	searchable?: boolean;
	searchPlaceholder?: string;
	/** Names the navigation for assistive technology. */
	label: string;
	/** Which groups are folded, when the parent keeps it. */
	collapsed?: Readonly<Record<string, boolean>>;
}>();

const emit = defineEmits<{
	select: [id: string];
	toggleGroup: [id: string];
}>();

const { ts } = useI18n();

const query = ref("");
const ownCollapsed = ref<Record<string, boolean>>({});
const needle = computed(() => query.value.trim().toLowerCase());

const filtered = computed(() =>
	needle.value
		? groups
				.map((group) => ({
					...group,
					items: group.items.filter((item) =>
						item.label.toLowerCase().includes(needle.value),
					),
				}))
				.filter((group) => group.items.length > 0)
		: groups,
);

// The fixed groups first, in one sticky block, then the rest in their order.
const parts = computed(() => {
	const fixed = filtered.value.filter((group) => group.fixed);
	const rest = filtered.value.filter((group) => !group.fixed);
	return [
		{ fixed: true, groups: fixed, id: "fixed" },
		{ fixed: false, groups: rest, id: "rest" },
	].filter((part) => part.groups.length > 0);
});

function isCollapsed(group: ManaSidebarGroup) {
	// A filter shows every match, folded group or not.
	if (!group.collapsible || needle.value) return false;
	return (collapsed ?? ownCollapsed.value)[group.id] ?? group.defaultCollapsed ?? false;
}

function toggle(group: ManaSidebarGroup) {
	if (collapsed === undefined) ownCollapsed.value[group.id] = !isCollapsed(group);
	emit("toggleGroup", group.id);
}
</script>
