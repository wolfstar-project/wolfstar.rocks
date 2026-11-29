<template>
	<div
		class="mana-app-shell"
		:data-framed="framed ? 'true' : undefined"
		:data-surface-style="surfaceStyle"
		:data-has-statusbar="$slots.statusBar ? 'true' : undefined"
		:data-dragging="draggingEdge ? 'true' : undefined"
		:style="shellStyle"
	>
		<div v-if="titleBar" class="mana-shell-titlebar">
			<div class="mana-shell-titlebar-leading">
				<slot name="titleBarLeading"></slot>
			</div>
			<div class="mana-shell-titlebar-center">
				<slot name="titleBarIcon"></slot>
				<ManaText
					v-if="titleBar.title !== undefined"
					as="span"
					variant="body-sm/medium"
					color="currentColor"
				>
					{{ titleBar.title }}
				</ManaText>
			</div>
			<div class="mana-shell-titlebar-trailing">
				<slot name="titleBarTrailing"></slot>
			</div>
		</div>
		<slot v-else name="topBar"></slot>

		<div class="mana-shell-body">
			<div
				v-if="$slots.rail || $slots.sidebar || $slots.dock"
				class="mana-shell-nav"
				:data-has-rail="$slots.rail ? 'true' : 'false'"
				:data-sidebar-style="sidebarStyle"
			>
				<div v-if="$slots.rail" class="mana-shell-nav-rail"><slot name="rail"></slot></div>
				<div v-if="$slots.sidebar" ref="sidebarPanel" class="mana-shell-nav-sidebar">
					<slot name="sidebar"></slot>
				</div>
				<div v-if="$slots.dock" class="mana-shell-dock-slot"><slot name="dock"></slot></div>
				<div
					v-if="resizableSidebar && $slots.sidebar"
					v-bind="separatorAttrs('sidebar')"
					class="mana-shell-resize-handle mana-shell-resize-handle--right"
					:aria-label="ts('mana.resize_sidebar')"
					@pointerdown="startDrag('sidebar', $event)"
					@keydown="resizeWithKeys('sidebar', $event)"
				></div>
			</div>

			<div class="mana-shell-surface-wrap">
				<div class="mana-shell-surface">
					<div class="mana-shell-primary">
						<slot name="header"></slot>
						<component :is="contentAs" class="mana-shell-content">
							<slot></slot>
						</component>
					</div>

					<aside
						v-if="$slots.aside && asideOpen"
						ref="asidePanel"
						class="mana-shell-aside"
					>
						<div
							v-if="resizableAside"
							v-bind="separatorAttrs('aside')"
							class="mana-shell-resize-handle mana-shell-resize-handle--left"
							:aria-label="ts('mana.resize_aside')"
							@pointerdown="startDrag('aside', $event)"
							@keydown="resizeWithKeys('aside', $event)"
						></div>
						<slot name="aside"></slot>
					</aside>
				</div>
			</div>
		</div>

		<slot name="statusBar"></slot>
		<!-- What covers or floats over the whole shell: a loader, a toast, a prompt. -->
		<slot name="overlays"></slot>
	</div>
</template>

<script setup lang="ts">
/**
 * Mana's `AppShell` block (`packages/svelte/src/lib/blocks/AppShell.svelte`):
 * a title bar or a top bar, the navigation (server rail, sidebar and a dock
 * floating over their foot), the surface with its header, content and aside,
 * and a status bar.
 *
 * Unlike Mana's port, the sidebar keeps the width its CSS gives it until the
 * person drags it, so a page can size it per breakpoint; the resize handles
 * also move with the arrow keys; and `contentAs` lets a page that renders its
 * own `<main>` keep it the only one.
 */
type Edge = "sidebar" | "aside";

const {
	titleBar,
	sidebarStyle = "outer",
	surfaceStyle = "inset",
	asideOpen = true,
	resizableSidebar = false,
	resizableAside = false,
	defaultSidebarWidth,
	minSidebarWidth = 176,
	maxSidebarWidth = 340,
	defaultAsideWidth,
	minAsideWidth = 220,
	maxAsideWidth = 520,
	framed = false,
	height,
	contentAs = "main",
} = defineProps<{
	/** A desktop app's title bar; it replaces the `topBar` slot. */
	titleBar?: { title?: string };
	sidebarStyle?: "outer" | "surface";
	surfaceStyle?: "inset" | "docked";
	asideOpen?: boolean;
	resizableSidebar?: boolean;
	resizableAside?: boolean;
	defaultSidebarWidth?: number;
	minSidebarWidth?: number;
	maxSidebarWidth?: number;
	defaultAsideWidth?: number;
	minAsideWidth?: number;
	maxAsideWidth?: number;
	framed?: boolean;
	height?: number | string;
	contentAs?: string;
}>();

const { ts } = useI18n();

const RESIZE_STEP = 16;
const widths = reactive<Record<Edge, number | undefined>>({
	sidebar: defaultSidebarWidth,
	aside: defaultAsideWidth,
});
const draggingEdge = ref<Edge>();
let dragStart: { x: number; width: number } | undefined;

const shellStyle = computed(() => ({
	"--mana-sidebar-width": widths.sidebar === undefined ? undefined : `${widths.sidebar}px`,
	"--mana-aside-width": widths.aside === undefined ? undefined : `${widths.aside}px`,
	"height": typeof height === "number" ? `${height}px` : height,
}));

function bounds(edge: Edge): [number, number] {
	return edge === "sidebar" ? [minSidebarWidth, maxSidebarWidth] : [minAsideWidth, maxAsideWidth];
}

function clampWidth(edge: Edge, width: number) {
	const [min, max] = bounds(edge);
	return Math.min(max, Math.max(min, width));
}

const panels = {
	sidebar: useTemplateRef<HTMLElement>("sidebarPanel"),
	aside: useTemplateRef<HTMLElement>("asidePanel"),
};
// The width each panel renders at, so the separators report one before any resize.
const measured = reactive<Record<Edge, number | undefined>>({
	sidebar: undefined,
	aside: undefined,
});
for (const edge of ["sidebar", "aside"] as const) {
	// Measured as soon as the panel is drawn, then kept up as it changes size.
	watch(
		panels[edge],
		(panel) => {
			measured[edge] = panel?.getBoundingClientRect().width;
		},
		{ flush: "post", immediate: true },
	);
	useResizeObserver(panels[edge], ([entry]) => {
		if (entry) measured[edge] = entry.borderBoxSize[0]?.inlineSize ?? entry.contentRect.width;
	});
}

/** The edge's width now: the one it was dragged to, or the one its CSS gives it. */
function currentWidth(edge: Edge) {
	const width = widths[edge];
	if (width !== undefined) return width;
	return panels[edge].value?.getBoundingClientRect().width ?? measured[edge] ?? bounds(edge)[0];
}

function valueNow(edge: Edge) {
	const width = widths[edge] ?? measured[edge];
	return width === undefined ? undefined : Math.round(width);
}

function separatorAttrs(edge: Edge) {
	const [min, max] = bounds(edge);
	return {
		"role": "separator",
		"tabindex": 0,
		"aria-orientation": "vertical" as const,
		"aria-valuemin": min,
		"aria-valuemax": max,
		"aria-valuenow": valueNow(edge),
		"data-dragging": draggingEdge.value === edge ? "true" : undefined,
	};
}

function startDrag(edge: Edge, event: PointerEvent) {
	event.preventDefault();
	dragStart = { x: event.clientX, width: currentWidth(edge) };
	draggingEdge.value = edge;
}

function resizeWithKeys(edge: Edge, event: KeyboardEvent) {
	// The sidebar grows to the right, the aside to the left.
	const grow = edge === "sidebar" ? "ArrowRight" : "ArrowLeft";
	const shrink = edge === "sidebar" ? "ArrowLeft" : "ArrowRight";
	if (event.key !== grow && event.key !== shrink) return;
	event.preventDefault();
	const width = currentWidth(edge);
	widths[edge] = clampWidth(edge, width + (event.key === grow ? RESIZE_STEP : -RESIZE_STEP));
}

useEventListener("pointermove", (event: PointerEvent) => {
	const edge = draggingEdge.value;
	if (!edge || !dragStart) return;
	const dx = event.clientX - dragStart.x;
	widths[edge] = clampWidth(edge, dragStart.width + (edge === "sidebar" ? dx : -dx));
});

// A cancelled pointer (a touch taken over by scrolling, a lost window) ends the drag too.
useEventListener(["pointerup", "pointercancel"], () => {
	draggingEdge.value = undefined;
	dragStart = undefined;
});
</script>
