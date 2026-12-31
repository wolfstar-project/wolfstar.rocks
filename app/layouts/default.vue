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
	/* Its own stacking context, so a z-index in the page never rises over a dialog. */
	isolation: isolate;
	background-color: var(--color-base-100);
	/* Prevent wide interactive previews from creating page-level horizontal scroll. */
	overflow-x: clip;
}
</style>
