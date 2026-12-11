<template>
	<UHeader
		class="app-navbar"
		:title="ts('header.brand')"
		:aria-label="ts('header.site_header')"
		:ui="mobileMenuUi"
	>
		<template #left>
			<NuxtLink
				class="flex items-center gap-2.5"
				:to="currentApp.explore"
				:aria-label="ts('header.home', { name: currentApp.name })"
			>
				<AppLogoMark v-if="currentApp.name === 'WolfStar'" class="h-20 w-45" />
				<AppStarylLogoMark
					v-else-if="currentApp.name === 'Staryl'"
					class="h-12 w-auto text-base-content"
				/>
				<span
					v-else
					class="text-lg font-bold tracking-(--home-ls-tight) text-base-content"
					>{{ currentApp.name }}</span
				>
			</NuxtLink>
		</template>

		<div
			ref="desktopNav"
			class="hidden gap-0.5 rounded-full border border-(--home-border-subtle) bg-base-200 p-1 lg:inline-flex"
		>
			<UNavigationMenu
				v-model="openMenu"
				:items="desktopLinks"
				variant="link"
				content-orientation="vertical"
				:aria-label="ts('nav.main_navigation')"
				:ui="{
					link: 'h-9 gap-1 rounded-full pr-3 pl-4 text-sm font-medium text-muted hover:text-base-content data-[state=open]:bg-base-300 data-[state=open]:text-base-content',
					linkTrailingIcon: 'size-3.5',
					content: 'w-auto bg-transparent backdrop-blur-none',
					viewport: 'app-navbar-viewport',
					list: 'gap-0.5',
					root: 'gap-0',
				}"
			>
				<template #features-content>
					<ul class="app-navbar-panel w-105">
						<li v-for="feature of featureLinks" :key="feature.to">
							<NuxtLink
								:to="feature.to"
								class="app-navbar-row items-start"
								@click="closeMenu"
							>
								<span class="app-navbar-row-icon">
									<UIcon
										:name="feature.icon"
										class="size-4.5"
										aria-hidden="true"
									/>
								</span>
								<span class="flex min-w-0 flex-col gap-0.5">
									<span class="text-sm font-semibold text-base-content">
										{{ feature.label }}
									</span>
									<span class="app-navbar-row-description">
										{{ feature.description }}
									</span>
								</span>
							</NuxtLink>
						</li>
					</ul>
				</template>

				<template #applications-content>
					<ul class="app-navbar-panel w-75">
						<li v-for="application of applicationLinks" :key="application.to">
							<NuxtLink
								:to="application.to"
								class="app-navbar-row items-center"
								@click="closeMenu"
							>
								<NuxtImg
									:src="application.avatar.src"
									width="32"
									height="32"
									alt=""
									class="size-8 shrink-0 rounded-lg"
								/>
								<span class="flex min-w-0 flex-col">
									<span class="text-sm font-semibold text-base-content">
										{{ application.label }}
									</span>
									<span class="app-navbar-row-description text-xs">
										{{ application.description }}
									</span>
								</span>
							</NuxtLink>
						</li>
					</ul>
				</template>
			</UNavigationMenu>
		</div>

		<template #right>
			<div class="hidden items-center gap-2 md:flex">
				<UButton
					:label="ts('header.add_app')"
					size="sm"
					color="primary"
					:to="currentApp.invite"
					class="rounded-lg font-semibold"
				/>
				<ClientOnly>
					<LazyAppHeaderAuth />
					<template #fallback>
						<AppHeaderAuthSkeleton />
					</template>
				</ClientOnly>
			</div>
		</template>
		<template #body>
			<nav class="flex min-h-0 flex-1 flex-col gap-6" :aria-label="ts('nav.mobile_menu')">
				<UNavigationMenu
					orientation="vertical"
					:items="mobileLinks"
					class="-mx-1"
					:aria-label="ts('nav.mobile_navigation')"
					:ui="mobileNavigationUi"
				/>

				<div class="mt-auto flex flex-col items-center gap-3 border-t border-default pt-5">
					<UButton
						:label="ts('header.add_app')"
						size="md"
						color="primary"
						:to="currentApp.invite"
						class="rounded-lg font-semibold"
					/>
					<ClientOnly>
						<LazyAppHeaderAuth mobile />
						<template #fallback>
							<AppHeaderAuthSkeleton mobile />
						</template>
					</ClientOnly>
				</div>
			</nav>
		</template>
	</UHeader>
</template>

<script setup lang="ts">
const { ts } = useI18n();
const { applicationLinks, currentApp, desktopLinks, featureLinks, mobileLinks } = useHeader();

/**
 * The phone menu is a fullscreen `UModal` teleported to the body, so it gets the
 * dialog's raised surface (`app/themes/modal.ts`) and not the `--ui-header-height`
 * that `.app-navbar` sets. Paint it the page's colour and give its top row the
 * navbar's height, so opening it keeps the logo and the toggle where they were.
 */
const mobileMenuUi = {
	content: "bg-base-100",
	header: "h-20",
};

/**
 * The vertical menu theme (`app/themes/navigation-menu.ts`) is dressed for the
 * dashboard's sidebar: a tinted panel behind open groups and a raised, shadowed
 * pill for the active row. On the phone menu, which is one flat `bg-base-100`
 * sheet, both read as dark boxes. Groups stay on the sheet, with the rail as
 * their only edge, and the active row takes the same soft primary tint as the
 * desktop dropdown's icons.
 */
const mobileNavigationUi = {
	childLink: "rounded-lg px-3 py-2.5 text-sm",
	childLinkIcon: "size-5 shrink-0 text-primary group-hover:text-primary",
	childList: "ms-2 border-s border-default ps-2",
	content: "bg-transparent",
	link: "rounded-lg px-3 py-3 text-base font-medium aria-[current=page]:shadow-none aria-[current=page]:before:bg-(--home-blurple-soft)",
	linkLeadingAvatarSize: "xs",
};

/**
 * Value of the open desktop dropdown, `""` when none is open. The rows in the
 * custom content slots are plain links rather than `NavigationMenuLink`, so
 * nothing dismisses the panel on its own — and since the header survives
 * navigation, an in-page `#` target would otherwise stay covered by it.
 */
const openMenu = ref("");
const desktopNav = useTemplateRef<HTMLElement>("desktopNav");

/**
 * Closing unmounts the row that was just activated, which would drop focus to
 * the page body. Hand it back to the trigger that opened the panel, so the next
 * Tab continues from the menu instead of restarting past it.
 */
function closeMenu() {
	const trigger = desktopNav.value?.querySelector<HTMLElement>('button[aria-expanded="true"]');
	openMenu.value = "";
	void nextTick(() => trigger?.focus({ preventScroll: true }));
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* `UHeader` renders more than one root (the bar and its lazy phone menu), so Vue
   puts no scope attribute of this component on the bar: a scoped `.app-navbar`
   never matched it. The bar's two rules are global, and the class is unique. */
:global(.app-navbar) {
	--ui-header-height: 5rem;
	width: 100%;
	border-radius: 0;
	border-bottom: 1px solid var(--home-border-subtle);
	/* Solid, and the same surface as the page under it: the redesign's navbar is
	   one flat colour with the home page, not a translucent bar. `UHeader` ships
	   a see-through background with a blur, so both are overridden. */
	background-color: var(--color-base-100);
	backdrop-filter: none;
}

/* The dropdown chrome lives on the viewport so the panel below can size itself;
   `app/themes/navigation-menu.ts` dresses both for the dashboard's sidebar menu,
   which is a different surface, so the header undoes that here. */
:global(.app-navbar .app-navbar-viewport) {
	@apply rounded-xl shadow-2xl ring-0;
	background-color: var(--color-base-300);
	border: 1px solid var(--ui-border);
}

.app-navbar-panel {
	@apply flex max-w-[calc(100vw-2rem)] flex-col gap-0.5 p-2;
}

.app-navbar-row {
	@apply flex gap-3 rounded-lg px-3 py-2.5 transition-colors duration-200;
}

.app-navbar-row:hover,
.app-navbar-row:focus-visible {
	background-color: var(--color-base-200);
}

.app-navbar-row-icon {
	@apply flex size-9 shrink-0 items-center justify-center rounded-lg text-primary;
	background: var(--home-blurple-soft);
}

.app-navbar-row-description {
	@apply text-[0.8125rem] leading-snug text-muted;
}
</style>
