import preview from "../../../.storybook/preview";

/**
 * The login page initiates Discord OAuth on mount and shows a loading status
 * panel while the browser redirects.
 */
const meta = preview.meta({
	title: "Pages/OAuth/Login",
	tags: ["!autodocs"],
	parameters: {
		layout: "padded",
		chromatic: { disableSnapshot: true },
		docs: {
			description: {
				component:
					"On mount, the page initiates the Discord OAuth flow via Better Auth. " +
					"While redirecting, it shows a centered loading status panel.",
			},
		},
	},
});

export const Default = meta.story({
	render: () => ({
		template: `
			<div>
				<h1 class="sr-only">Sign In</h1>
				<OauthStatusPanel
					tone="info"
					loading
					title="Redirecting to Discord"
					icon="ph:discord-logo-fill"
				>
					<template #description>
						Opening Discord so you can authorize WolfStar...
					</template>
				</OauthStatusPanel>
			</div>
		`,
	}),
});
