import type { GuildData } from "#server/database";
import type { ComponentInternalInstance } from "vue";
import { ConfigurableLoggingChannels } from "#shared/utils/settingsDataEntries";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { ChannelType } from "discord-api-types/v10";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import Channels from "~/components/guild/settings/Channels.vue";
import LogsBulkChannel from "~/components/guild/settings/LogsBulkChannel.vue";
import LogsSelectionBar from "~/components/guild/settings/LogsSelectionBar.vue";
import SelectChannel from "~/components/select/Channel.vue";
import { createMockChannel, createMockOauthFlattenedGuild } from "~~/test/mocks/discord";
import { createMockGuildData } from "~~/test/mocks/guildData";
import { visibleText } from "~~/test/nuxt/utils/fields";
import "~/assets/css/mana.css";

const GUILD_ID = "123456789012345678";
const LOG_CHANNEL = "234567890123456789";
const IGNORED_CHANNEL = "345678901234567890";
const OTHER_CHANNEL = "456789012345678901";

const createSettings = () =>
	createMockGuildData(GUILD_ID, {
		logsIgnoreAll: [IGNORED_CHANNEL],
		logsMemberAdd: LOG_CHANNEL,
	});

const mockGuildSettings = ref<GuildData | undefined>(createSettings());
const mockSetGuildSettingsChanges = vi.fn();

mockNuxtImport("useGuildSettings", () => () => ({
	guildSettings: mockGuildSettings,
	originalGuildSettings: ref(mockGuildSettings.value),
	setGuildSettings: vi.fn(),
}));

mockNuxtImport("useGuildSettingsChanges", () => () => ({
	guildSettingsChanges: ref<GuildData | undefined>(undefined),
	setGuildSettingsChanges: mockSetGuildSettingsChanges,
	removeChange: vi.fn(),
	resetGuildSettingsChanges: vi.fn(),
	resetCounter: ref(0),
}));

mockNuxtImport("useGuildData", () => () => ({
	guildData: ref(
		createMockOauthFlattenedGuild({
			channels: [
				createMockChannel({
					id: LOG_CHANNEL,
					name: "join-log",
					type: ChannelType.GuildText,
				}),
				createMockChannel({
					id: IGNORED_CHANNEL,
					name: "staff",
					type: ChannelType.GuildText,
				}),
				createMockChannel({
					id: OTHER_CHANNEL,
					name: "mod-log",
					type: ChannelType.GuildText,
				}),
			],
			id: GUILD_ID,
		}),
	),
}));

mockNuxtImport("useToast", () => () => ({ add: vi.fn() }));

const mockExperimentSettings = ref<string[]>(["logsComponentsLayout"]);

mockNuxtImport("useGuildExperiments", () => () => ({
	isAvailable: (setting: string) => mockExperimentSettings.value.includes(setting),
	settings: mockExperimentSettings,
}));

type Wrapper = VueWrapper;

function getState(wrapper: Wrapper) {
	// `setupState` is a Vue internal: it carries the `<script setup>` bindings but
	// is deliberately absent from the public `ComponentInternalInstance` type.
	const instance = wrapper.vm.$ as ComponentInternalInstance & {
		setupState: { state: Partial<GuildData> };
	};
	return instance.setupState.state;
}

function findBulkPicker(wrapper: Wrapper, label: string) {
	const picker = wrapper
		.findAllComponents(LogsBulkChannel)
		.find((bulk) => bulk.props("label") === label);
	if (!picker) throw new Error(`No bulk channel picker labelled "${label}"`);
	return picker;
}

// The menu itself renders in a portal; the picker's own event is what matters.
async function pickChannel(picker: ReturnType<typeof findBulkPicker>, channel: string | null) {
	picker.findComponent(SelectChannel).vm.$emit("update:modelValue", channel);
	await nextTick();
	await nextTick();
}

async function mountReady() {
	const wrapper = await mountSuspended(Channels);
	await nextTick();
	await nextTick();
	return wrapper;
}

async function startSelecting(wrapper: Wrapper) {
	const toggle = wrapper.findAll("button").find((button) => button.text() === "Select logs");
	if (!toggle) throw new Error("No Select logs button");
	await toggle.trigger("click");
	await flushPromises();
	return toggle;
}

async function tick(wrapper: Wrapper, ariaLabel: string) {
	// The box is a native checkbox, and the section is not in the document, where
	// a click would not fire its change: tick it as `setValue` does.
	const box = wrapper.get<HTMLInputElement>(`[aria-label="${ariaLabel}"]`);
	await box.setValue(!box.element.checked);
	await flushPromises();
}

const MEMBER_LOGS = [
	"logsMemberAdd",
	"logsMemberRemove",
	"logsMemberNicknameUpdate",
	"logsMemberUsernameUpdate",
	"logsBoosts",
] as const;

const MESSAGE_LOGS = [
	"logsMessageDelete",
	"logsMessageDeleteNsfw",
	"logsMessageUpdate",
	"logsMessageUpdateNsfw",
	"logsImage",
	"logsPrune",
] as const;

// Accessibility audits for the shared pickers live in test/nuxt/a11y.spec.ts.
describe("channels guild settings", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mockGuildSettings.value = createSettings();
		mockExperimentSettings.value = ["logsComponentsLayout"];

		if (import.meta.client) {
			clearNuxtState();
		}
	});

	// The form used to start empty whatever was saved, so opening the section
	// made configured log channels look unset.
	it("shows the channels that are already saved", async () => {
		const wrapper = await mountSuspended(Channels);

		await nextTick();

		const state = getState(wrapper);
		expect(state.logsMemberAdd).toBe(LOG_CHANNEL);
		expect(state.logsIgnoreAll).toStrictEqual([IGNORED_CHANNEL]);
		expect(state.logsMessageDelete).toBeNull();
		expect(visibleText(wrapper.element)).toContain("join-log");
	});

	it("does not stage anything on first render", async () => {
		await mountSuspended(Channels);

		await nextTick();
		await nextTick();

		expect(mockSetGuildSettingsChanges).not.toHaveBeenCalled();
	});

	it("stages only the setting that changed, under its V7 key", async () => {
		const wrapper = await mountSuspended(Channels);

		await nextTick();
		await nextTick();

		await wrapper.find('[aria-label="Toggle Twemoji reactions"]').trigger("click");
		await nextTick();

		expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({
			logsReactionEmojiIncludeTwemoji: true,
		});
	});

	it("has a switch for the Events module, and stages the flag when it is turned off", async () => {
		const wrapper = await mountReady();
		const moduleSwitch = wrapper.find('[aria-label="Toggle Events"]');

		expect(moduleSwitch.attributes("aria-checked")).toBe("true");

		await moduleSwitch.trigger("click");
		await nextTick();

		expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({ modulesLogs: false });
		expect(wrapper.find('[aria-label="Toggle Events"]').attributes("aria-checked")).toBe(
			"false",
		);
	});

	it("follows the saved settings when they change", async () => {
		const wrapper = await mountSuspended(Channels);

		await nextTick();

		mockGuildSettings.value = createMockGuildData(GUILD_ID, { logsMemberAdd: null });
		await nextTick();
		await nextTick();

		expect(getState(wrapper).logsMemberAdd).toBeNull();
	});

	describe("bulk channel pickers", () => {
		it("stacks the picker of every log above a full-width field, beside its button", async () => {
			const wrapper = await mountReady();

			const [all] = wrapper
				.findAllComponents(LogsBulkChannel)
				.toSorted((a, b) => b.props("keys").length - a.props("keys").length);
			if (!all) throw new Error("No bulk channel picker");
			expect(all.props("stacked")).toBe(true);
			expect(all.findComponent(SelectChannel).props("layout")).toBe("stacked");

			const group = findBulkPicker(wrapper, "Members: all logs");
			expect(group.props("stacked")).toBe(false);
			expect(group.findComponent(SelectChannel).props("layout")).toBe("row");
		});

		describe("layout of the all-logs row", () => {
			// The dashboard's own width is what the row sees, not the window's, so
			// the page is mounted in a box of the width under test.
			async function mountAt(width: number) {
				const host = await mountSuspended(
					{
						components: { Channels },
						template: `<div style="width: ${width}px"><Channels /></div>`,
					},
					{ attachTo: document.body },
				);
				await flushPromises();
				const toggle = host
					.findAll("button")
					.find((button) => button.text() === "Select logs")?.element;
				if (!toggle) throw new Error("No Select logs button");
				const card = toggle.parentElement;
				const field = card?.querySelector<HTMLElement>(".mana-input-field-wrapper");
				if (!card || !field) throw new Error("No all-logs picker beside the button");
				return {
					host,
					card: card.getBoundingClientRect(),
					field: field.getBoundingClientRect(),
					button: toggle.getBoundingClientRect(),
				};
			}

			it("puts the button on the select's bottom edge, at the same height", async () => {
				const { host, field, button } = await mountAt(800);

				expect(button.height).toBeCloseTo(field.height, 0);
				expect(button.bottom).toBeCloseTo(field.bottom, 0);
				expect(button.left).toBeGreaterThanOrEqual(field.right);
				expect(field.width).toBeGreaterThan(button.width);
				host.unmount();
			});

			it("gives the select the whole row on a phone, with the button under it", async () => {
				const { host, card, field, button } = await mountAt(360);

				expect(button.top).toBeGreaterThanOrEqual(field.bottom);
				// The card's padding is 20px on each side.
				expect(field.width).toBeGreaterThan(card.width - 48);
				host.unmount();
			});
		});

		it("tells whether the logs of a group share a channel", async () => {
			const wrapper = await mountReady();

			expect(visibleText(findBulkPicker(wrapper, "Members: all logs").element)).toContain(
				"Mixed",
			);
			expect(visibleText(findBulkPicker(wrapper, "Messages: all logs").element)).toContain(
				"Not logged",
			);

			await pickChannel(findBulkPicker(wrapper, "Members: all logs"), LOG_CHANNEL);

			expect(visibleText(findBulkPicker(wrapper, "Members: all logs").element)).toContain(
				"join-log",
			);
		});

		it("sets the channel of every log of its group, and stages it", async () => {
			const wrapper = await mountReady();

			await pickChannel(findBulkPicker(wrapper, "Members: all logs"), OTHER_CHANNEL);

			const state = getState(wrapper);
			for (const key of MEMBER_LOGS) expect(state[key]).toBe(OTHER_CHANNEL);
			expect(state.logsMessageDelete).toBeNull();
			expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith(
				Object.fromEntries(MEMBER_LOGS.map((key) => [key, OTHER_CHANNEL])),
			);
		});

		it("keeps the log of the messages deleted in bulk with the other logs of messages", async () => {
			const wrapper = await mountReady();

			await pickChannel(findBulkPicker(wrapper, "Messages: all logs"), OTHER_CHANNEL);

			const state = getState(wrapper);
			for (const key of MESSAGE_LOGS) expect(state[key]).toBe(OTHER_CHANNEL);
			expect(state.logsMemberAdd).not.toBe(OTHER_CHANNEL);
		});

		it("removes the channel of every log of its group when cleared", async () => {
			const wrapper = await mountReady();

			await pickChannel(findBulkPicker(wrapper, "Members: all logs"), OTHER_CHANNEL);
			await pickChannel(findBulkPicker(wrapper, "Members: all logs"), null);

			const state = getState(wrapper);
			for (const key of MEMBER_LOGS) expect(state[key]).toBeNull();
		});

		it("sets the channel of every log at once", async () => {
			const wrapper = await mountReady();

			await pickChannel(findBulkPicker(wrapper, "Every log"), OTHER_CHANNEL);

			const state = getState(wrapper);
			for (const entry of ConfigurableLoggingChannels) {
				expect(state[entry.key]).toBe(OTHER_CHANNEL);
			}
			// The ignored channels are not log channels.
			expect(state.logsIgnoreAll).toStrictEqual([IGNORED_CHANNEL]);
		});
	});

	describe("mass edit", () => {
		it("shows a checkbox per log only while selecting", async () => {
			const wrapper = await mountReady();
			expect(wrapper.find('[aria-label="Select Message delete logs"]').exists()).toBe(false);

			const toggle = await startSelecting(wrapper);

			expect(toggle.attributes("aria-pressed")).toBe("true");
			expect(wrapper.find('[aria-label="Select Message delete logs"]').exists()).toBe(true);
			expect(wrapper.find('[role="status"]').text()).toBe("No logs selected");
		});

		it("sets, then removes, the channel of the ticked logs only", async () => {
			const wrapper = await mountReady();
			await startSelecting(wrapper);
			await tick(wrapper, "Select Message delete logs");
			await tick(wrapper, "Select Role create logs");

			expect(wrapper.find('[role="status"]').text()).toBe("2 logs selected");

			await pickChannel(findBulkPicker(wrapper, "Selected logs"), OTHER_CHANNEL);

			const state = getState(wrapper);
			expect(state.logsMessageDelete).toBe(OTHER_CHANNEL);
			expect(state.logsRoleCreate).toBe(OTHER_CHANNEL);
			expect(state.logsMessageUpdate).toBeNull();
			expect(state.logsMemberAdd).toBe(LOG_CHANNEL);

			const remove = wrapper
				.findComponent(LogsSelectionBar)
				.findAll("button")
				.find((button) => button.text() === "Remove channel");
			await remove?.trigger("click");
			await nextTick();

			expect(state.logsMessageDelete).toBeNull();
			expect(state.logsRoleCreate).toBeNull();
			expect(state.logsMemberAdd).toBe(LOG_CHANNEL);
		});

		it("ticks a whole group, and shows a partly ticked one as mixed", async () => {
			const wrapper = await mountReady();
			await startSelecting(wrapper);
			await tick(wrapper, "Select every log in Roles");

			expect(wrapper.find('[role="status"]').text()).toBe("3 logs selected");
			const group = () =>
				wrapper.get<HTMLInputElement>('[aria-label="Select every log in Roles"]').element;
			expect(group().checked).toBe(true);
			expect(group().indeterminate).toBe(false);

			await tick(wrapper, "Select Role update logs");

			expect(group().indeterminate).toBe(true);
			expect(wrapper.find('[role="status"]').text()).toBe("2 logs selected");
		});

		it("forgets the selection when leaving the mode", async () => {
			const wrapper = await mountReady();
			await startSelecting(wrapper);
			await tick(wrapper, "Select Message delete logs");

			const cancel = wrapper
				.findComponent(LogsSelectionBar)
				.findAll("button")
				.find((button) => button.text() === "Cancel selection");
			await cancel?.trigger("click");
			await nextTick();

			expect(wrapper.findComponent(LogsSelectionBar).exists()).toBe(false);
			expect(wrapper.find('[aria-label="Select Message delete logs"]').exists()).toBe(false);

			await startSelecting(wrapper);
			expect(wrapper.find('[role="status"]').text()).toBe("No logs selected");
		});
	});

	describe("delivery", () => {
		it("shows how the logs reach their channels, from the saved settings", async () => {
			mockGuildSettings.value = createMockGuildData(GUILD_ID, {
				logsMessageUpdateStyle: "Separate",
				logsWebhooks: true,
				logsComponentsLayout: true,
			});
			const wrapper = await mountReady();

			const delivery = wrapper.find('[aria-labelledby="channels-delivery"]');
			expect(delivery.find("h3").text()).toBe("Delivery");
			expect(
				delivery
					.find('[aria-label="Toggle Send through webhooks"]')
					.attributes("aria-checked"),
			).toBe("true");
			expect(
				delivery
					.find('[aria-label="Toggle Experimental logs layout"]')
					.attributes("aria-checked"),
			).toBe("true");
			expect(
				delivery.find<HTMLInputElement>('input[type="radio"][value="Separate"]').element
					.checked,
			).toBe(true);
			expect(delivery.text()).toContain(
				"One text: what was removed struck through, what was added in bold.",
			);
		});

		it("offers the experimental logs layout only to a server in the experiment", async () => {
			mockExperimentSettings.value = [];
			const wrapper = await mountReady();

			expect(wrapper.find('[aria-label="Toggle Experimental logs layout"]').exists()).toBe(
				false,
			);
			expect(wrapper.find('[aria-label="Toggle Send through webhooks"]').exists()).toBe(true);
		});

		it("stages the experimental logs layout that is switched on", async () => {
			const wrapper = await mountReady();

			await wrapper.find('[aria-label="Toggle Experimental logs layout"]').trigger("click");
			await flushPromises();

			expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({
				logsComponentsLayout: true,
			});
		});

		it("stages the style of edited messages that is picked", async () => {
			const wrapper = await mountReady();

			await wrapper.find('input[type="radio"][value="Separate"]').setValue(true);
			await flushPromises();

			expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({
				logsMessageUpdateStyle: "Separate",
			});
		});
	});
});
