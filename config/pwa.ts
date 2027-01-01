import type { ModuleOptions } from "@vite-pwa/nuxt";
import { isDevelopment } from "std-env";

const isStorybook = process.env.STORYBOOK === "true" || process.env.VITEST_STORYBOOK === "true";

export const pwa: Partial<ModuleOptions> = {
	client: {
		installPrompt: true,
	},
	devOptions: {
		enabled: process.env.VITE_DEV_PWA === "true",
		type: "module",
	},
	disable: isDevelopment && process.env.VITE_DEV_PWA !== "true",
	buildSW: {
		globPatterns: ["**/*.{js,css,html,png,svg,ico}"],
		// Blog post images are runtime content, not app-shell assets. Keep them out
		// of the precache manifest so large images (e.g. OG images) don't exceed
		// workbox's file-size limit and fail the build.
		// Nuxt Studio ships multi-MB editor apps under `_studio-app/` — exclude the
		// whole tree so production builds with nuxt-studio don't blow the precache.
		// The Open Graph images are for the crawlers of other sites and the splash screens
		// for iOS, which asks for the one it needs: no page shows either, and together
		// they were a third of what every new visitor downloaded in the background.
		globIgnores: [
			"**/assets/blog/**",
			"**/_studio-app/**",
			"_og/**",
			"_og-static-fonts/**",
			"apple-splash-*.png",
		],
		// Relative to the project root: `srcDir` no longer exists in v2.
		swSrc: "service-worker/sw.ts",
	},
	injectRegister: "auto",
	manifest: {
		background_color: "#050505",
		categories: ["discord", "bot", "wolfstar", "moderation", "automation", "cyborg", "logging"],
		dir: "ltr",
		display: "minimal-ui",
		icons: [
			{
				purpose: "any",
				sizes: "144x144",
				src: "/android-chrome-144x144.png",
				type: "image/png",
			},
			{
				purpose: "any",
				sizes: "192x192",
				src: "/android-chrome-192x192.png",
				type: "image/png",
			},
			{
				purpose: "any",
				sizes: "256x256",
				src: "/android-chrome-256x256.png",
				type: "image/png",
			},
			{
				purpose: "any",
				sizes: "384x384",
				src: "/android-chrome-384x384.png",
				type: "image/png",
			},
			{
				purpose: "any",
				sizes: "512x512",
				src: "/android-chrome-512x512.png",
				type: "image/png",
			},
			{
				purpose: "maskable",
				sizes: "512x512",
				src: "/maskable_icon.png",
				type: "image/png",
			},
		],
		lang: "en_US",
		name: "WolfStar",
		orientation: "portrait-primary",
		scope: "/",
		screenshots: [
			{
				label: "WolfStar Homepage",
				sizes: "1800x1080",
				src: "/screenshots/dark-1.webp",
				type: "image/webp",
			},
			{
				label: "WolfStar Homepage (light theme)",
				sizes: "1800x1080",
				src: "/screenshots/light-1.webp",
				type: "image/webp",
			},
		],
		short_name: "WolfStar",
		shortcuts: [
			{
				description: "Go to WolfStar's dashboard",
				icons: [
					{
						sizes: "96x96",
						src: "/android-chrome-96x96.png",
						type: "image/png",
					},
				],
				name: "WolfStar",
				short_name: "Homepage",
				url: "/",
			},
			{
				description: "View WolfStar's commands",
				icons: [
					{
						sizes: "96x96",
						src: "/android-chrome-96x96.png",
						type: "image/png",
					},
				],
				name: "WolfStar commands",
				short_name: "Commands",
				url: "/commands",
			},
			{
				description: "Read WolfStar's Terms of Service",
				icons: [
					{
						sizes: "96x96",
						src: "/android-chrome-96x96.png",
						type: "image/png",
					},
				],
				name: "WolfStar Terms of Service",
				short_name: "Terms of Service",
				url: "/terms",
			},
			{
				description: "Read WolfStar's Privacy Policy",
				icons: [
					{
						sizes: "96x96",
						src: "/android-chrome-96x96.png",
						type: "image/png",
					},
				],
				name: "WolfStar Privacy Policy",
				short_name: "Privacy Policy",
				url: "/privacy",
			},
		],
		start_url: "/",
		theme_color: "#fd171b",
	},
	pwaAssets: {
		disabled: isStorybook,
		config: false,
	},

	// New-deployment detection and the reload prompt are owned by
	// nuxt-skew-protection. Keep the PWA in "prompt" mode so a new service
	// worker installs but waits instead of auto-reloading the page: "autoUpdate"
	// would refresh users before they can act on the skew-protection prompt. The
	// prompt's reload action activates the waiting worker (see skew/Prompt.client.vue).
	registerType: "prompt",
	scope: "/",
	strategies: "buildSW",
};
