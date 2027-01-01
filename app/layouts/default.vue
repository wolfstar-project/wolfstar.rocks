<template>
	<div class="app-layout" :class="appName">
		<a
			href="#maincontent"
			class="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-content focus:shadow-lg focus:outline focus:outline-2 focus:outline-transparent"
		>
			{{ ts("a11y.skip_to_content") }}
		</a>
		<AppHeader />

		<UMain
			id="maincontent"
			tabindex="-1"
			class="focus:outline-none"
			:aria-label="ts('a11y.main_content')"
		>
			<slot></slot>
		</UMain>

		<ClientOnly>
			<DeferredMount>
				<div class="fixed right-4 bottom-4 z-50 flex items-center justify-end">
					<LazyFeedbackButton />
					<LazyScrollToTopButton />
				</div>
			</DeferredMount>
		</ClientOnly>

		<ClientOnly>
			<DeferredMount>
				<div class="fixed bottom-4 left-4 z-50 flex flex-col space-y-2">
					<LazySkewPrompt />
				</div>
			</DeferredMount>
		</ClientOnly>

		<!-- Above the floating buttons: on a phone the notice spans the screen's width. -->
		<ClientOnly>
			<DeferredMount>
				<div class="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex sm:right-auto">
					<LazyConsentManager />
				</div>
			</DeferredMount>
		</ClientOnly>

		<AppFooter />
	</div>
</template>

<script setup lang="ts">
const { ts } = useI18n();
const appName = inject(ProviderAppNameKey, ref<"wolfstar" | "staryl">("wolfstar"));
</script>

<style scoped>
@reference "@/assets/css/main.css";
.app-layout {
	@apply flex min-h-screen flex-col;
	position: relative;
	/* Its own stacking context, so the glow below sits under the page, not over it. */
	isolation: isolate;
	background-color: var(--color-base-100);
	/* Prevent wide interactive previews from creating page-level horizontal scroll. */
	overflow-x: clip;
}

.app-layout::before {
	position: absolute;
	z-index: -1;
	inset: 0;
	background-image:
		radial-gradient(
			ellipse at 50% 0%,
			oklch(from var(--color) l c h / 0.2) 0%,
			transparent 80%
		),
		linear-gradient(to bottom, var(--color-base-100) 0%, transparent 20%);
	background-size:
		max(100vw, 600px) 50rem,
		100% 100%;
	background-repeat: no-repeat;
	pointer-events: none;
	content: "";
}
.app-layout.wolfstar {
	--color: var(--color-primary);
}
.app-layout.staryl {
	--color: var(--color-branding-staryl);
}
/* Staryl's glow is its logo's yellow and blue, one on each side of the page. */
.app-layout.staryl::before {
	background-image:
		radial-gradient(
			ellipse at 22% 0%,
			oklch(from var(--staryl-yellow) l c h / 0.22) 0%,
			transparent 70%
		),
		radial-gradient(
			ellipse at 78% 0%,
			oklch(from var(--staryl-blue) l c h / 0.34) 0%,
			transparent 70%
		),
		linear-gradient(to bottom, var(--color-base-100) 0%, transparent 20%);
	background-size:
		max(100vw, 600px) 50rem,
		max(100vw, 600px) 50rem,
		100% 100%;
}
</style>
