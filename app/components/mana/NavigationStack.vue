<template>
	<div
		ref="root"
		data-mana-component="navigation-stack"
		:data-swiping="swiping ? 'true' : undefined"
		:data-animated="animated ? undefined : 'false'"
	>
		<!-- A popped screen stays last while it leaves, on the same DOM, so it is not mounted again. -->
		<div
			v-for="(entry, index) in screens"
			:key="entry.key"
			data-mana-component="navigator-screen"
			:data-presentation="entry.presentation ?? 'card'"
			:data-layer="layerOf(index)"
			:data-entering="
				layerOf(index) === 'top' && enteringKey === entry.key && index > 0
					? 'true'
					: undefined
			"
			:data-has-shadow="
				index > 0 && (entry.presentation ?? 'card') === 'card' ? 'true' : undefined
			"
			:data-under-presentation="layerOf(index) === 'under' ? topPresentation : undefined"
			:data-swiping="swiping && layerOf(index) !== 'hidden' ? 'true' : undefined"
			:aria-hidden="layerOf(index) === 'top' ? undefined : 'true'"
			:inert="layerOf(index) !== 'top'"
			:style="swipeStyle(index)"
		>
			<ManaNavigatorHeader
				v-if="titleOf(entry) || entry.subtitle || index > 0 || rootAction"
				as="div"
				:title-as="titleAs"
				:title="titleOf(entry)"
				:subtitle="entry.subtitle"
				bordered
				:back="index > 0 || rootAction ? 'button' : undefined"
				:leading-action="index === 0 || entry.presentation === 'modal' ? 'close' : 'back'"
				@back="index > 0 ? pop() : emit('close')"
			>
				<template v-if="$slots.trailing" #trailing>
					<slot name="trailing" :entry :nav="context" />
				</template>
			</ManaNavigatorHeader>
			<div class="mana-nav-screen-body">
				<slot name="screen" :entry :nav="context" />
			</div>
			<div
				v-if="layerOf(index) === 'under'"
				class="mana-nav-screen-scrim"
				:style="swiping ? { opacity: Math.max(0, (1 - swipeProgress) * 0.32) } : undefined"
				aria-hidden="true"
			></div>
		</div>
	</div>
</template>

<script setup lang="ts">
import { attachStackSwipeBack, NAV_SPRING, settleStackExit } from "discord-mana-ui/core";

/**
 * Mana's `NavigationStack` (`packages/svelte/src/lib/mobile/NavigationStack.svelte`,
 * the playground's "Pages + Swipe-Back"): screens pushed over one another,
 * each with its header and back control, that slide in from the trailing
 * edge and go back with a swipe from the leading one.
 *
 * Unlike Mana's, the stack can open deeper than its root (`initialStack`),
 * the root's header can carry a close control (`rootAction`, which emits
 * `close`), the screens under the top one are inert, and focus moves to the
 * screen that opens and back to the control that opened it.
 */
type NavigationPresentation = "card" | "modal" | "fade";

export interface NavigationStackScreen {
	id: string;
	title?: string | undefined;
	subtitle?: string | undefined;
	presentation?: NavigationPresentation | undefined;
	params?: Record<string, unknown> | undefined;
}

interface NavigationStackEntry extends NavigationStackScreen {
	key: string;
}

type ScreenOptions = Pick<NavigationStackScreen, "title" | "subtitle" | "presentation">;

export interface NavigationStackContext {
	readonly stack: readonly NavigationStackEntry[];
	readonly depth: number;
	readonly canGoBack: boolean;
	push: (id: string, params?: Record<string, unknown>, options?: ScreenOptions) => void;
	pop: () => void;
	popToRoot: () => void;
	replace: (id: string, params?: Record<string, unknown>, options?: ScreenOptions) => void;
}

const {
	initialStack,
	gestureEnabled = true,
	gestureResponseDistance = 50,
	rootAction,
	titleAs = "h2",
	screenTitle,
	animated = true,
} = defineProps<{
	/** The root screen first, then any screens already open over it. */
	initialStack: [NavigationStackScreen, ...NavigationStackScreen[]];
	gestureEnabled?: boolean | undefined;
	/** How far from the leading edge a swipe back may start, in pixels. */
	gestureResponseDistance?: number | undefined;
	/** A close control in the root's header. */
	rootAction?: "close" | undefined;
	titleAs?: "h1" | "h2" | "span" | undefined;
	/** A screen's title, read on each render (a translation that follows the locale); else its own. */
	screenTitle?: ((entry: NavigationStackEntry) => string | undefined) | undefined;
	/** Whether screens slide in and out; off, a screen replaces the last at once. */
	animated?: boolean | undefined;
}>();

const emit = defineEmits<{ close: [] }>();

defineSlots<{
	screen: (props: { entry: NavigationStackEntry; nav: NavigationStackContext }) => unknown;
	trailing?: (props: { entry: NavigationStackEntry; nav: NavigationStackContext }) => unknown;
}>();

let seq = 0;
const toEntry = (screen: NavigationStackScreen): NavigationStackEntry => ({
	...screen,
	key: `nav-${++seq}`,
});

const stack = shallowRef<NavigationStackEntry[]>(initialStack.map(toEntry));
const enteringKey = ref<string | null>(null);
const exiting = shallowRef<{
	entry: NavigationStackEntry;
	fromProgress?: number | undefined;
	velocityX?: number | undefined;
} | null>(null);
const swiping = ref(false);
const swipeProgress = ref(0);
const root = useTemplateRef<HTMLDivElement>("root");

// The control each pushed screen was opened from, to give focus back on pop.
const openers = new Map<string, HTMLElement>();

const topPresentation = computed<NavigationPresentation>(
	() => stack.value.at(-1)?.presentation ?? "card",
);

const titleOf = (entry: NavigationStackEntry) => screenTitle?.(entry) ?? entry.title;

const screens = computed(() =>
	exiting.value ? [...stack.value, exiting.value.entry] : stack.value,
);

function layerOf(index: number): "top" | "under" | "hidden" | "exiting" {
	const length = stack.value.length;
	if (index >= length) return "exiting";
	if (index === length - 1) return "top";
	return index === length - 2 ? "under" : "hidden";
}

function isRtl(): boolean {
	return root.value ? getComputedStyle(root.value).direction === "rtl" : false;
}

function swipeStyle(index: number) {
	if (!swiping.value) return undefined;
	const direction = isRtl() ? -1 : 1;
	const layer = layerOf(index);
	if (layer === "top")
		return { transform: `translateX(${direction * swipeProgress.value * 100}%)` };
	if (layer === "under") {
		return { transform: `translateX(${direction * -30 * (1 - swipeProgress.value)}%)` };
	}
	return undefined;
}

/** Focus goes to the screen on top: its header's first control, or the screen. */
async function focusTop(target?: HTMLElement) {
	await nextTick();
	if (target?.isConnected) {
		target.focus();
		return;
	}
	const screen = root.value?.querySelector<HTMLElement>(
		':scope > [data-mana-component="navigator-screen"][data-layer="top"]',
	);
	screen?.querySelector<HTMLElement>(".mana-nav-header-action, button, a[href], input")?.focus();
}

let exitTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleClearExit() {
	clearTimeout(exitTimer);
	exitTimer = setTimeout(() => {
		exiting.value = null;
	}, NAV_SPRING.duration);
}

// Safari does not focus a button on click: the control last pressed in the
// stack stands for the opener when focus is elsewhere.
let lastPressed: HTMLElement | undefined;

function openerOf(element: Element | null | undefined): HTMLElement | undefined {
	const control = element?.closest<HTMLElement>("button, a[href], [tabindex]");
	return control && root.value?.contains(control) ? control : undefined;
}

useEventListener(root, "pointerdown", (event) => {
	lastPressed = openerOf(event.target instanceof Element ? event.target : null);
});
// A key press acts on the focused control, which is then the opener.
useEventListener(root, "keydown", () => {
	lastPressed = undefined;
});

function push(id: string, params?: Record<string, unknown>, options?: ScreenOptions) {
	const entry = toEntry({ id, params, ...options });
	const opener = lastPressed ?? openerOf(document.activeElement);
	lastPressed = undefined;
	if (opener) openers.set(entry.key, opener);
	exiting.value = null;
	enteringKey.value = animated ? entry.key : null;
	stack.value = [...stack.value, entry];
	void focusTop();
}

function popTo(length: number, swipe?: { progress: number; velocityX: number }) {
	const popped = stack.value.at(-1);
	if (!popped || stack.value.length <= length) return;
	const opener = openers.get(stack.value[length]?.key ?? "");
	for (const entry of stack.value.slice(length)) openers.delete(entry.key);
	enteringKey.value = null;
	if (animated) {
		exiting.value = {
			entry: popped,
			fromProgress: swipe?.progress,
			velocityX: swipe?.velocityX,
		};
		scheduleClearExit();
		void settleExit();
	}
	stack.value = stack.value.slice(0, length);
	void focusTop(opener);
}

const pop = () => popTo(stack.value.length - 1);
const popToRoot = () => popTo(1);

function replace(id: string, params?: Record<string, unknown>, options?: ScreenOptions) {
	const entry = toEntry({ id, params, ...options });
	enteringKey.value = animated ? entry.key : null;
	stack.value = [...stack.value.slice(0, -1), entry];
}

const context: NavigationStackContext = {
	get stack() {
		return stack.value;
	},
	get depth() {
		return stack.value.length;
	},
	get canGoBack() {
		return stack.value.length > 1;
	},
	pop,
	popToRoot,
	push,
	replace,
};

defineExpose(context);

// A swipe that let go part way continues from where the finger left it.
async function settleExit() {
	const leaving = exiting.value;
	if (leaving?.fromProgress === undefined) return;
	await nextTick();
	const node = root.value?.querySelector<HTMLElement>(
		':scope > [data-mana-component="navigator-screen"][data-layer="exiting"]',
	);
	if (!node) return;
	settleStackExit(node, {
		fromProgress: leaving.fromProgress,
		rtl: isRtl(),
		velocityX: leaving.velocityX ?? 0,
		width: root.value?.getBoundingClientRect().width,
	});
}

watchEffect((onCleanup) => {
	const surface = root.value;
	if (!surface || !gestureEnabled) return;
	const detach = attachStackSwipeBack(surface, {
		canSwipeBack: () =>
			stack.value.length > 1 && (stack.value.at(-1)?.presentation ?? "card") === "card",
		edgeWidth: gestureResponseDistance,
		getWidth: () => surface.getBoundingClientRect().width || 390,
		onSwipeEnd: (shouldPop, velocityX, progress) => {
			swiping.value = false;
			swipeProgress.value = 0;
			if (shouldPop) popTo(stack.value.length - 1, { progress, velocityX });
		},
		onSwipeProgress: (progress) => {
			swipeProgress.value = progress;
		},
		onSwipeStart: () => {
			enteringKey.value = null;
			swiping.value = true;
		},
	});
	onCleanup(detach);
});

onBeforeUnmount(() => clearTimeout(exitTimer));
</script>

<style>
/*
 * Mana's rules for the stack (`discord-mana-ui/css`), in its layer, on Mana's
 * tokens with newt/ui's behind them, so the stack works outside the
 * dashboard's Mana sheet too.
 */
@layer mana {
	@keyframes mana-nav-card-in {
		from {
			transform: translateX(100%);
		}
		to {
			transform: translateX(0);
		}
	}

	@keyframes mana-nav-card-out {
		from {
			transform: translateX(0);
		}
		to {
			transform: translateX(100%);
		}
	}

	@keyframes mana-nav-card-in-rtl {
		from {
			transform: translateX(-100%);
		}
		to {
			transform: translateX(0);
		}
	}

	@keyframes mana-nav-card-out-rtl {
		from {
			transform: translateX(0);
		}
		to {
			transform: translateX(-100%);
		}
	}

	@keyframes mana-nav-modal-in {
		from {
			transform: translateY(100%);
		}
		to {
			transform: translateY(0);
		}
	}

	@keyframes mana-nav-modal-out {
		from {
			transform: translateY(0);
		}
		to {
			transform: translateY(100%);
		}
	}

	@keyframes mana-nav-fade-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	@keyframes mana-nav-fade-out {
		from {
			opacity: 1;
		}
		to {
			opacity: 0;
		}
	}

	[data-mana-component="navigation-stack"] {
		--mana-nav-spring: linear(
			0,
			0.088,
			0.251,
			0.422,
			0.573,
			0.696,
			0.791,
			0.861,
			0.911,
			0.945,
			0.968,
			0.982,
			0.991,
			0.996,
			0.998,
			1
		);
		--mana-nav-duration: 360ms;
		--_nav-screen: var(
			--mana-navigation-background,
			var(--background-base-low, var(--newt-bg-base))
		);
		--_nav-shadow: var(--shadow-mobile-navigator-x, -12px 0 32px oklch(0% 0 0 / 0.45));

		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		background: var(--_nav-screen);
		color: var(--text-default, var(--newt-text-primary));
		touch-action: pan-y;
		box-sizing: border-box;
	}

	[data-mana-component="navigation-stack"][data-swiping="true"] {
		user-select: none;
		-webkit-user-select: none;
	}

	[data-mana-component="navigation-stack"] > [data-mana-component="navigator-screen"] {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		background: var(--_nav-screen);
		overflow: hidden;
		box-sizing: border-box;
		transform: translateX(0);
		transition:
			transform var(--mana-nav-duration) var(--mana-nav-spring),
			opacity 220ms ease;
		will-change: transform, opacity;
		/* The header's own background is the screen's. */
		--mana-navigator-background: var(--_nav-screen);
	}

	[data-mana-component="navigator-screen"][data-layer="top"] {
		z-index: 2;
	}

	[data-mana-component="navigator-screen"][data-layer="top"][data-has-shadow="true"],
	[data-mana-component="navigator-screen"][data-layer="exiting"] {
		box-shadow: var(--_nav-shadow);
	}

	[data-mana-component="navigator-screen"][data-layer="under"] {
		z-index: 1;
		transform: translateX(-30%);
		pointer-events: none;
	}

	[data-mana-component="navigator-screen"][data-layer="under"][data-under-presentation="modal"],
	[data-mana-component="navigator-screen"][data-layer="under"][data-under-presentation="fade"] {
		transform: translateX(0);
	}

	[data-mana-component="navigator-screen"][data-layer="exiting"] {
		z-index: 3;
		pointer-events: none;
	}

	[data-mana-component="navigator-screen"][data-layer="hidden"] {
		z-index: 0;
		visibility: hidden;
		pointer-events: none;
		transform: translateX(-30%);
	}

	[data-mana-component="navigator-screen"][data-entering="true"][data-presentation="card"] {
		animation: mana-nav-card-in var(--mana-nav-duration) var(--mana-nav-spring) both;
	}

	[data-mana-component="navigator-screen"][data-entering="true"][data-presentation="modal"] {
		animation: mana-nav-modal-in var(--mana-nav-duration) var(--mana-nav-spring) both;
	}

	[data-mana-component="navigator-screen"][data-entering="true"][data-presentation="fade"] {
		animation: mana-nav-fade-in 220ms ease both;
	}

	[data-mana-component="navigator-screen"][data-layer="exiting"][data-presentation="card"] {
		animation: mana-nav-card-out var(--mana-nav-duration) var(--mana-nav-spring) both;
	}

	[data-mana-component="navigator-screen"][data-layer="exiting"][data-presentation="modal"] {
		animation: mana-nav-modal-out 260ms cubic-bezier(0.4, 0, 1, 1) both;
	}

	[data-mana-component="navigator-screen"][data-layer="exiting"][data-presentation="fade"] {
		animation: mana-nav-fade-out 180ms ease both;
	}

	[data-mana-component="navigator-screen"][data-swiping="true"] {
		animation: none;
		transition: none;
	}

	[dir="rtl"] [data-mana-component="navigator-screen"][data-layer="top"][data-has-shadow="true"],
	[dir="rtl"] [data-mana-component="navigator-screen"][data-layer="exiting"] {
		box-shadow: 12px 0 32px oklch(0% 0 0 / 0.45);
	}

	[dir="rtl"] [data-mana-component="navigator-screen"][data-layer="under"],
	[dir="rtl"] [data-mana-component="navigator-screen"][data-layer="hidden"] {
		transform: translateX(30%);
	}

	[dir="rtl"]
		[data-mana-component="navigator-screen"][data-entering="true"][data-presentation="card"] {
		animation-name: mana-nav-card-in-rtl;
	}

	[dir="rtl"]
		[data-mana-component="navigator-screen"][data-layer="exiting"][data-presentation="card"] {
		animation-name: mana-nav-card-out-rtl;
	}

	.mana-nav-screen-scrim {
		position: absolute;
		inset: 0;
		z-index: 10;
		background: var(--black, oklch(0% 0 0));
		opacity: 0;
		pointer-events: none;
		transition: opacity var(--mana-nav-duration) var(--mana-nav-spring);
	}

	[data-mana-component="navigator-screen"][data-layer="under"] > .mana-nav-screen-scrim {
		opacity: 0.32;
	}

	[data-mana-component="navigator-screen"][data-swiping="true"] > .mana-nav-screen-scrim {
		transition: none;
	}

	.mana-nav-screen-body {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		display: flex;
		flex-direction: column;
	}

	/* No slide: the screen under sits where it will be, and nothing moves it. */
	[data-mana-component="navigation-stack"][data-animated="false"]
		> [data-mana-component="navigator-screen"] {
		transition: none;
	}

	[data-mana-component="navigation-stack"][data-animated="false"]
		> [data-mana-component="navigator-screen"][data-layer="under"],
	[dir="rtl"]
		[data-mana-component="navigation-stack"][data-animated="false"]
		> [data-mana-component="navigator-screen"][data-layer="under"] {
		transform: translateX(0);
	}

	[data-mana-component="navigation-stack"][data-animated="false"] .mana-nav-screen-scrim {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		[data-mana-component="navigator-screen"][data-entering="true"] {
			animation-name: mana-nav-fade-in;
			animation-duration: 180ms;
		}

		[data-mana-component="navigator-screen"][data-layer="exiting"] {
			animation-name: mana-nav-fade-out;
			animation-duration: 160ms;
		}

		[data-mana-component="navigator-screen"][data-layer="under"] {
			transform: translateX(0);
		}
	}
}
</style>
