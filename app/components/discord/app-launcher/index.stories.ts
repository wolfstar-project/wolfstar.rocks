import { ref } from "vue";
import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordAppLauncher from "./index.vue";

const meta = preview.meta({
	component: DiscordAppLauncher,
	title: "Components/Discord/AppLauncher",
	decorators: [discordDecorator],
	args: {
		open: true,
	},
});

export const Main = meta.story({
	render: (args) => ({
		components: { DiscordAppLauncher },
		setup: () => {
			const open = ref(args.open ?? true);
			return { args, open };
		},
		template: `
			<div class="flex min-h-[46rem] items-end justify-center bg-newt-bg-base p-6">
				<div class="w-full max-w-[31.5rem]">
					<DiscordAppLauncher v-bind="args" v-model:open="open" />
				</div>
			</div>
		`,
	}),
});

export const MobileSheet = meta.story({
	globals: {
		viewport: { value: "mobile1", isRotated: false },
	},
	args: {
		initialSheetSnap: "half",
	},
	render: (args) => ({
		components: { DiscordAppLauncher },
		setup: () => {
			const open = ref(args.open ?? true);
			return { args, open };
		},
		template: `
			<div class="flex min-h-[100dvh] items-end justify-center bg-newt-bg-base">
				<div class="w-full max-w-[24rem]">
					<DiscordAppLauncher v-bind="args" v-model:open="open" />
				</div>
			</div>
		`,
	}),
});

export const MobileSheetFull = meta.story({
	globals: {
		viewport: { value: "mobile1", isRotated: false },
	},
	args: {
		initialSheetSnap: "full",
	},
	render: (args) => ({
		components: { DiscordAppLauncher },
		setup: () => {
			const open = ref(args.open ?? true);
			return { args, open };
		},
		template: `
			<div class="flex min-h-[100dvh] items-end justify-center bg-newt-bg-base">
				<div class="w-full max-w-[24rem]">
					<DiscordAppLauncher v-bind="args" v-model:open="open" />
				</div>
			</div>
		`,
	}),
});

export const Closed = meta.story({
	args: {
		open: false,
	},
	render: (args) => ({
		components: { DiscordAppLauncher },
		setup: () => {
			const open = ref(false);
			return { args, open };
		},
		template: `
			<div class="flex min-h-[12rem] flex-col items-center justify-center gap-3 bg-newt-bg-base p-6">
				<button
					type="button"
					class="rounded bg-newt-brand px-3 py-2 text-sm text-newt-on-accent"
					@click="open = true"
				>
					Open Apps
				</button>
				<DiscordAppLauncher v-bind="args" v-model:open="open" />
			</div>
		`,
	}),
});
