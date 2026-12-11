<template>
	<div class="text-base-content">
		<WolfstarHeroSection
			:build-time
			:build-version="buildInfo.version"
			:invite-url="Invites.WolfStar"
		/>

		<WolfstarProductProofSection />

		<SectionBoundary>
			<WolfstarModerationShowcaseSection />
		</SectionBoundary>

		<SectionBoundary>
			<WolfstarDashboardSection />
		</SectionBoundary>

		<SectionBoundary>
			<WolfstarCommandsSection />
		</SectionBoundary>

		<OtherApps :apps="[otherApps.Staryl]" />

		<WolfstarCtaSection :invite-url="Invites.WolfStar" />
	</div>
</template>

<script setup lang="ts">
definePageMeta({
	alias: ["/"],
});

const { ts } = useI18n();

useSeoMetadata({
	description: () => ts("marketing.wolfstar.seo.description"),
	shouldOgImage: true,
	title: () => ts("marketing.wolfstar.seo.title"),
});

const otherApps = useApp();
const Invites = useInvites();
const site = useSiteConfig();
// nuxt-site-config types `name` as optional; nuxt.config.ts always sets it.
const siteName = site.name ?? "WolfStar";

useDiscordLinkCard(() => ({
	buttons: [{ label: ts("marketing.wolfstar.cta.invite"), url: Invites.WolfStar }],
	description: ts("marketing.wolfstar.seo.description"),
	thumbnailDescription: siteName,
	thumbnailUrl: `${site.url}/avatars/wolfstar.png`,
	title: siteName,
}));
const { buildInfo } = useAppConfig();
const buildTime = computed(() => new Date(buildInfo.time));
</script>
