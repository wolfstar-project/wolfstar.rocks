import preview from "../../../.storybook/preview";

/**
 * The callback page hydrates the OAuth session and redirects immediately.
 * Stories use inline render functions to display each visual state statically,
 * without mounting the full page and triggering navigation.
 */
const meta = preview.meta({
	title: "Pages/OAuth/Callback",
	tags: ["!autodocs"],
	parameters: {
		layout: "padded",
		chromatic: { disableSnapshot: true },
	},
});

export const NoCode = meta.story({
	render: () => ({
		template: `
			<div>
				<h1 class="sr-only">OAuth Callback</h1>
				<OauthStatusPanel
					tone="warning"
					title="Sign In Required"
					icon="heroicons:exclamation-triangle"
				>
					<template #description>
						This page can't be accessed directly. Please
						<ULink to="/login" class="font-medium underline">sign in</ULink>
						to continue.
					</template>
					<template #actions>
						<UButton color="primary" to="/login" size="sm" class="w-full sm:w-auto">
							Go to sign in
						</UButton>
					</template>
				</OauthStatusPanel>
			</div>
		`,
	}),
});

export const SigningIn = meta.story({
	render: () => ({
		template: `
			<div>
				<OauthStatusPanel
					tone="info"
					loading
					title="Signing You In"
					icon="ph:discord-logo-fill"
				>
					<template #description>Connecting to Discord...</template>
				</OauthStatusPanel>
			</div>
		`,
	}),
});

export const SignInError = meta.story({
	render: () => ({
		template: `
			<div>
				<OauthStatusPanel
					tone="error"
					title="Sign-In Failed"
					icon="heroicons:x-circle"
				>
					<template #description>
						The authorization code was invalid or expired. Please try signing in again.
					</template>
					<template #actions>
						<UButton color="primary" to="/login" size="sm" class="w-full sm:w-auto">
							Try Again
						</UButton>
					</template>
				</OauthStatusPanel>
			</div>
		`,
	}),
});

export const SessionNotFound = meta.story({
	render: () => ({
		template: `
			<div>
				<OauthStatusPanel
					tone="error"
					title="Session Not Found"
					icon="heroicons:x-circle"
				>
					<template #description>
						Your session could not be loaded. Please sign in again.
					</template>
					<template #actions>
						<UButton color="primary" to="/login" size="sm" class="w-full sm:w-auto">
							Try Again
						</UButton>
					</template>
				</OauthStatusPanel>
			</div>
		`,
	}),
});

export const SignInSuccess = meta.story({
	render: () => ({
		template: `
			<div>
				<OauthStatusPanel
					tone="success"
					title="Welcome redstar!"
					icon="heroicons:check-circle"
				>
					<template #description>Redirecting you to the dashboard...</template>
				</OauthStatusPanel>
			</div>
		`,
	}),
});
