import type { OnboardingState } from "#shared/utils/onboarding";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount } from "@vue/test-utils";
import { ChannelType } from "discord-api-types/v10";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import LogChannel from "~/components/guild/onboarding/LogChannel.vue";
import Message from "~/components/guild/onboarding/Message.vue";
import OnboardingSection from "~/components/guild/settings/Onboarding.vue";
import {
	createMockChannel,
	createMockOauthFlattenedGuild,
	createMockRole,
} from "~~/test/mocks/discord";
import { createMockGuildData } from "~~/test/mocks/guildData";
import { createMockOnboardingStage, createMockOnboardingState } from "~~/test/mocks/onboarding";
import { errorResponse, jsonResolver, server } from "~~/test/nuxt/msw";
import { visibleText } from "~~/test/nuxt/utils/fields";

const GUILD_ID = "123456789012345678";
const MOD_LOG = "234567890123456789";
const VERIFY = "345678901234567890";
const MEMBER = "456789012345678901";

mockNuxtImport("useGuildData", () => () => ({
	guildData: ref(
		createMockOauthFlattenedGuild({
			channels: [
				createMockChannel({ id: MOD_LOG, name: "mod-log", type: ChannelType.GuildText }),
				createMockChannel({ id: VERIFY, name: "verify", type: ChannelType.GuildText }),
			],
			id: GUILD_ID,
			roles: [createMockRole({ id: MEMBER, name: "Member" })],
		}),
	),
}));

let answer: () => OnboardingState = () => createMockOnboardingState();

// Each test opens a guild of its own, so no answer kept for another is shown.
let guildNumber = 0;
let guildId = GUILD_ID;

async function mountSection(settings: { onboardingEnabled?: boolean } = {}) {
	useActiveGuild().selectGuild(guildId);
	useGuildSettings().setGuildSettings(
		createMockGuildData(guildId, { onboardingEnabled: true, ...settings }),
	);
	const wrapper = await mountSuspended(OnboardingSection);
	return wrapper;
}

// A section left mounted would read and write for the next test's server.
enableAutoUnmount(afterEach);

// Accessibility audits for the Onboarding section live in test/nuxt/a11y.spec.ts.
describe("GuildSettingsOnboarding", () => {
	beforeEach(() => {
		guildNumber += 1;
		guildId = `${GUILD_ID.slice(0, -3)}${String(guildNumber).padStart(3, "0")}`;
		answer = () => createMockOnboardingState();
		server.use(
			http.get(`/api/guilds/${guildId}/onboarding`, () => HttpResponse.json(answer())),
		);
	});

	it("counts the stages that are on and the passes of the week", async () => {
		answer = () =>
			createMockOnboardingState({
				stages: [
					createMockOnboardingStage({ id: "1" }),
					createMockOnboardingStage({ id: "2", name: "Server rules", position: 1 }),
					createMockOnboardingStage({
						enabled: false,
						id: "3",
						name: "Quick check",
						position: 2,
					}),
				],
				week: { failed: 11, passed: 148, waiting: 0 },
			});

		const wrapper = await mountSection();

		await vi.waitFor(() => expect(wrapper.text()).toContain("2 of 3 stages on"));
		expect(wrapper.text()).toContain("148 passed this week");
		expect(wrapper.text()).toContain("Every stage that is on can run.");
	});

	it("says the onboarding is off while its switch is, whatever the stages", async () => {
		answer = () => createMockOnboardingState({ stages: [createMockOnboardingStage()] });

		const wrapper = await mountSection({ onboardingEnabled: false });

		await vi.waitFor(() => expect(wrapper.find("h4").exists()).toBe(true));
		expect(wrapper.text()).toContain(
			"Onboarding is off. New members get in with no challenge.",
		);
		expect(
			wrapper.get('[aria-label="Turn Onboarding on or off"]').attributes("aria-checked"),
		).toBe("false");
	});

	it("lists a stage with what it asks, its role, what a failure costs and its week", async () => {
		answer = () =>
			createMockOnboardingState({
				stages: [
					createMockOnboardingStage({
						failureAction: "Kick",
						id: "7",
						roleId: MEMBER,
					}),
				],
				weekByStage: { "7": { failed: 9, passed: 131, waiting: 2 } },
			});

		const wrapper = await mountSection();

		await vi.waitFor(() => expect(wrapper.find("h4").exists()).toBe(true));
		expect(wrapper.find("h4").text()).toBe("Are you human?");
		expect(wrapper.findAll(".ob-chip").map((chip) => chip.text())).toStrictEqual([
			"On join",
			"Emoji",
			"Gives @Member",
			"Kick on failure",
		]);
		expect(wrapper.find(".ob-pill").text()).toBe("Ready");
		expect(wrapper.find("article").text()).toContain("131 passed · 9 failed this week");
		expect(wrapper.find("article").text()).toContain("2 waiting now");
	});

	it("says what is blocked, how to fix it, and which stage it stops", async () => {
		answer = () =>
			createMockOnboardingState({
				blockers: [{ code: "communityOff", stageIds: ["2"] }],
				stages: [
					createMockOnboardingStage({ id: "1" }),
					createMockOnboardingStage({
						id: "2",
						name: "Server rules",
						position: 1,
						trigger: "NativeOnboarding",
					}),
				],
			});

		const wrapper = await mountSection();

		await vi.waitFor(() => expect(wrapper.text()).toContain("What is blocked"));
		expect(wrapper.text()).toContain(
			"Stage 2 “Server rules” waits for Discord's onboarding, and this server has no Community.",
		);
		expect(wrapper.text()).toContain(
			"In Discord, open Server Settings, then Enable Community.",
		);
		expect(wrapper.text()).toContain("1 stage is blocked.");
		expect(wrapper.findAll(".ob-pill").map((pill) => pill.text())).toStrictEqual([
			"Ready",
			"Blocked",
		]);
	});

	it("shows no list of blockers when nothing is blocked", async () => {
		answer = () => createMockOnboardingState({ stages: [createMockOnboardingStage()] });

		const wrapper = await mountSection();

		await vi.waitFor(() => expect(wrapper.find("h4").exists()).toBe(true));
		expect(wrapper.text()).not.toContain("What is blocked");
	});

	it("says where the message is posted and where it logs", async () => {
		answer = () =>
			createMockOnboardingState({ logChannelId: MOD_LOG, messageChannelId: VERIFY });

		const wrapper = await mountSection();

		await vi.waitFor(() => expect(wrapper.text()).toContain("Posted in #verify."));
		expect(visibleText(wrapper.element)).toContain("mod-log");
	});

	it("says how to post the message when none is posted", async () => {
		const wrapper = await mountSection();

		await vi.waitFor(() =>
			expect(wrapper.text()).toContain(
				"Not posted yet. Pick a channel and post it: members press its button to start a stage.",
			),
		);
		expect(visibleText(wrapper.element)).toContain("No log channel");
		expect(wrapper.text()).toContain("No stage yet");
	});

	it("moves a stage down with its button, and sends the new order", async () => {
		let stored = createMockOnboardingState({
			revision: 3,
			stages: [
				createMockOnboardingStage({ id: "1" }),
				createMockOnboardingStage({ id: "2", name: "Server rules", position: 1 }),
			],
		});
		answer = () => stored;
		const orders: unknown[] = [];
		server.use(
			http.put(
				`/api/guilds/${guildId}/onboarding/stages/order`,
				jsonResolver(async (request) => {
					const body = (await request.json()) as { order: string[]; revision: number };
					orders.push(body);
					stored = {
						...stored,
						revision: stored.revision + 1,
						stages: body.order.flatMap((id, position) => {
							const stage = stored.stages.find((entry) => entry.id === id);
							return stage ? [{ ...stage, position }] : [];
						}),
					};
					return stored;
				}),
			),
		);

		const wrapper = await mountSection();
		await vi.waitFor(() => expect(wrapper.findAll("h4")).toHaveLength(2));
		expect(
			wrapper.get('[aria-label="Move stage Are you human? up"]').attributes("disabled"),
		).toBeDefined();

		await wrapper.get('[aria-label="Move stage Are you human? down"]').trigger("click");

		await vi.waitFor(() =>
			expect(wrapper.findAll("h4").map((name) => name.text())).toStrictEqual([
				"Server rules",
				"Are you human?",
			]),
		);
		expect(orders).toStrictEqual([{ order: ["2", "1"], revision: 3 }]);
	});

	it("saves an open editor with the revision it opened on, even after the page read again", async () => {
		let stored = createMockOnboardingState({
			revision: 3,
			stages: [createMockOnboardingStage({ id: "1" })],
		});
		answer = () => stored;
		const sent: unknown[] = [];
		server.use(
			http.patch(
				`/api/guilds/${guildId}/onboarding/stages/1`,
				jsonResolver(async (request) => {
					const body = (await request.json()) as { revision: number };
					sent.push(body.revision);
					if (body.revision !== stored.revision) {
						throw errorResponse({ data: { code: "conflict" }, statusCode: 409 });
					}
					return stored;
				}),
			),
		);

		const wrapper = await mountSection();
		await vi.waitFor(() => expect(wrapper.find("h4").exists()).toBe(true));
		await wrapper.get('[aria-label="Edit stage Are you human?"]').trigger("click");
		await vi.waitFor(() =>
			expect(document.querySelector('[role="dialog"] form')).not.toBeNull(),
		);

		// Another administrator renames the stage; the page reads it behind the editor.
		stored = {
			...stored,
			revision: 4,
			stages: [createMockOnboardingStage({ id: "1", name: "Renamed elsewhere" })],
		};
		await refreshNuxtData();
		await vi.waitFor(() => expect(wrapper.find("h4").text()).toBe("Renamed elsewhere"));

		const save = [...document.querySelectorAll<HTMLButtonElement>("button")].find(
			(button) => button.textContent?.trim() === "Save stage",
		);
		save?.click();

		await vi.waitFor(() => expect(sent).toStrictEqual([3]));
		await vi.waitFor(() =>
			expect(wrapper.text()).toContain(
				"Another administrator changed the onboarding while this page was open.",
			),
		);
		wrapper.unmount();
	});

	it("explains a conflict, stops the writes, and lets the administrator reload", async () => {
		let stored = createMockOnboardingState({
			revision: 3,
			stages: [createMockOnboardingStage({ id: "1" })],
		});
		answer = () => stored;
		server.use(
			http.patch(
				`/api/guilds/${guildId}/onboarding/stages/1`,
				jsonResolver(() => {
					throw errorResponse({ data: { code: "conflict" }, statusCode: 409 });
				}),
			),
		);

		const wrapper = await mountSection();
		await vi.waitFor(() => expect(wrapper.find("h4").exists()).toBe(true));
		// Another administrator renames the stage from the bot's panel.
		stored = {
			...stored,
			revision: 4,
			stages: [createMockOnboardingStage({ id: "1", name: "Renamed elsewhere" })],
		};

		await wrapper
			.get('[aria-label="Turn the stage Are you human? on or off"]')
			.trigger("click");

		await vi.waitFor(() =>
			expect(wrapper.text()).toContain(
				"Another administrator changed the onboarding while this page was open.",
			),
		);
		expect(wrapper.text()).toContain("Your change was not saved.");
		expect(wrapper.find("h4").text()).toBe("Are you human?");
		expect(
			wrapper.get('[aria-label="Edit stage Are you human?"]').attributes("disabled"),
		).toBeDefined();

		const reload = wrapper
			.findAll("button")
			.find((button) => button.text() === "Reload onboarding");
		await reload?.trigger("click");

		await vi.waitFor(() => expect(wrapper.find("h4").text()).toBe("Renamed elsewhere"));
		expect(wrapper.text()).not.toContain("Another administrator changed the onboarding");
		expect(
			wrapper.get('[aria-label="Edit stage Renamed elsewhere"]').attributes("disabled"),
		).toBeUndefined();
	});

	it("names the permissions WolfStar lacks when the log channel is refused", async () => {
		answer = () => createMockOnboardingState({ logChannelId: null });
		server.use(
			http.patch(
				`/api/guilds/${guildId}/onboarding`,
				jsonResolver(() => {
					throw errorResponse({
						data: { code: "logPermissions", missing: ["ViewChannel", "SendMessages"] },
						statusCode: 422,
					});
				}),
			),
		);

		const wrapper = await mountSection();
		await vi.waitFor(() => expect(wrapper.text()).toContain("Log channel"));
		const card = wrapper.findComponent(LogChannel);
		// The picker's list is a popover: its model is set as picking a channel sets it.
		card.findComponent({ name: "SelectChannel" }).vm.$emit("update:modelValue", MOD_LOG);
		await nextTick();

		await card.get("form").trigger("submit");

		await vi.waitFor(() =>
			expect(card.text()).toContain(
				"WolfStar cannot post in #mod-log: it lacks View Channel and Send Messages. The log channel was not changed.",
			),
		);
	});

	it("posts the verification message in the picked channel and shows where it went", async () => {
		let state = createMockOnboardingState({ messageChannelId: null, revision: 4 });
		answer = () => state;
		const bodies: unknown[] = [];
		server.use(
			http.put(
				`/api/guilds/${guildId}/onboarding/message`,
				jsonResolver(async (request) => {
					bodies.push(await request.json());
					state = createMockOnboardingState({ messageChannelId: VERIFY, revision: 5 });
					return state;
				}),
			),
		);

		const wrapper = await mountSection();
		await vi.waitFor(() => expect(wrapper.text()).toContain("Not posted yet."));
		const card = wrapper.findComponent(Message);
		card.findComponent({ name: "SelectChannel" }).vm.$emit("update:modelValue", VERIFY);
		await nextTick();

		await card.get("form").trigger("submit");

		await vi.waitFor(() => expect(card.text()).toContain("Posted in #verify."));
		expect(bodies).toStrictEqual([{ channelId: VERIFY, revision: 4 }]);
		expect(card.find("button[type=submit]").text()).toBe("Move message");
	});

	it("names the permissions WolfStar lacks when the message is refused", async () => {
		answer = () => createMockOnboardingState({ messageChannelId: null });
		server.use(
			http.put(
				`/api/guilds/${guildId}/onboarding/message`,
				jsonResolver(() => {
					throw errorResponse({
						data: { code: "messagePermissions", missing: ["SendMessages"] },
						statusCode: 422,
					});
				}),
			),
		);

		const wrapper = await mountSection();
		await vi.waitFor(() => expect(wrapper.text()).toContain("Not posted yet."));
		const card = wrapper.findComponent(Message);
		card.findComponent({ name: "SelectChannel" }).vm.$emit("update:modelValue", VERIFY);
		await nextTick();

		await card.get("form").trigger("submit");

		await vi.waitFor(() =>
			expect(card.text()).toContain(
				"WolfStar cannot post in #verify: it lacks Send Messages. The verification message was not posted.",
			),
		);
	});

	it("offers to try again when the onboarding cannot be read", async () => {
		server.use(
			http.get(
				`/api/guilds/${guildId}/onboarding`,
				jsonResolver(() => {
					throw errorResponse({ statusCode: 500 });
				}),
			),
		);

		const wrapper = await mountSection();

		await vi.waitFor(() => expect(wrapper.text()).toContain("Couldn't load the onboarding."));
		const retry = wrapper.findAll("button").find((button) => button.text() === "Try again");
		expect(retry?.exists()).toBe(true);
		expect(wrapper.find("article").exists()).toBe(false);
	});
});
