import type { GuildData } from "#server/database";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import * as v from "valibot";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import Form from "~/components/guild/settings/Form.vue";
import { createMockGuildData } from "~~/test/mocks/guildData";

// Mock guild settings data
const mockOriginalSettings = createMockGuildData("123456789012345678", {
	// The form under test edits two free-text fields. V7 has no prefix, so the
	// test's `prefix` field is stored in `rolesMuted`, the other string setting.
	rolesMuted: "!",
	language: "en-US",
});

// Mock composable state
const mockGuildSettings = ref<GuildData>(mockOriginalSettings);
const mockOriginalGuildSettings = ref<GuildData>(mockOriginalSettings);
const mockGuildSettingsChanges = ref<GuildData | undefined>(undefined);
const mockResetCounter = ref(0);

const mockSetGuildSettings = vi.fn();
const mockSetGuildSettingsChanges = vi.fn();
const mockRemoveChange = vi.fn();
const mockResetGuildSettingsChanges = vi.fn(() => {
	mockGuildSettingsChanges.value = undefined;
	mockResetCounter.value += 1;
});

mockNuxtImport("useGuildSettings", () => () => ({
	guildSettings: mockGuildSettings,
	originalGuildSettings: mockOriginalGuildSettings,
	setGuildSettings: mockSetGuildSettings,
}));

mockNuxtImport("useGuildSettingsChanges", () => () => ({
	guildSettingsChanges: mockGuildSettingsChanges,
	resetCounter: mockResetCounter,
	setGuildSettingsChanges: mockSetGuildSettingsChanges,
	removeChange: mockRemoveChange,
	resetGuildSettingsChanges: mockResetGuildSettingsChanges,
}));

// Simple test schema
const testSchema = v.object({
	prefix: v.optional(v.string()),
	language: v.optional(v.string()),
});

type TestSchema = v.InferOutput<typeof testSchema>;

describe("Form - Reset Behavior", () => {
	beforeEach(() => {
		// Clear mocks between tests
		vi.clearAllMocks();

		// Reset state to original values
		mockGuildSettings.value = { ...mockOriginalSettings };
		mockOriginalGuildSettings.value = { ...mockOriginalSettings };
		mockGuildSettingsChanges.value = undefined;
		mockResetCounter.value = 0;

		// Clear state between tests
		if (import.meta.client) {
			clearNuxtState();
		}
	});

	it("should revert local state when resetCounter increments", async () => {
		// Create a test wrapper component that uses Form
		const TestWrapper = defineComponent({
			components: { Form },
			setup() {
				const state = reactive<TestSchema>({
					prefix: mockGuildSettings.value.rolesMuted ?? "",
					language: mockGuildSettings.value.language,
				});

				function mapToGuildData(formState: TestSchema): Partial<GuildData> {
					const changes: Partial<GuildData> = {};
					if (formState.prefix) {
						changes.rolesMuted = formState.prefix;
					}
					if (formState.language) {
						changes.language = formState.language;
					}
					return changes;
				}

				return { state, mapToGuildData, testSchema };
			},
			template: `
				<Form :schema="testSchema" :state="state" :map-to-guild-data="mapToGuildData">
					<div class="space-y-4">
						<div>
							<input id="prefix-input" v-model="state.prefix" />
						</div>
						<div>
							<input id="language-input" v-model="state.language" />
						</div>
					</div>
				</Form>
			`,
		});

		const wrapper = await mountSuspended(TestWrapper);

		// Wait for form initialization
		await nextTick();
		await nextTick();

		// Initial state should match original settings
		const prefixInput = wrapper.find("#prefix-input");
		const languageInput = wrapper.find("#language-input");

		expect((prefixInput.element as HTMLInputElement).value).toBe("!");
		expect((languageInput.element as HTMLInputElement).value).toBe("en-US");

		// Simulate user editing the form
		await prefixInput.setValue("?");
		await languageInput.setValue("es-ES");
		await nextTick();

		// Verify state changed
		expect((prefixInput.element as HTMLInputElement).value).toBe("?");
		expect((languageInput.element as HTMLInputElement).value).toBe("es-ES");

		// Verify changes were staged (form watcher should have triggered)
		await nextTick();
		expect(mockSetGuildSettingsChanges).toHaveBeenCalled();

		// Trigger reset by incrementing resetCounter
		mockResetGuildSettingsChanges();
		await nextTick();
		await nextTick();

		// Verify state was reverted to original values
		expect((prefixInput.element as HTMLInputElement).value).toBe("!");
		expect((languageInput.element as HTMLInputElement).value).toBe("en-US");

		// Verify staged changes were cleared
		expect(mockGuildSettingsChanges.value).toBeUndefined();
	});

	// A section can hold two forms (Commands does). Each one only owns its own
	// keys, so reverting an edit in one must not wipe what the other staged.
	it("drops only its own keys when an edit is reverted by hand", async () => {
		const TestWrapper = defineComponent({
			components: { Form },
			setup() {
				const state = reactive<TestSchema>({
					prefix: mockGuildSettings.value.rolesMuted ?? "",
					language: mockGuildSettings.value.language,
				});

				function mapToGuildData(formState: TestSchema): Partial<GuildData> {
					return { rolesMuted: formState.prefix, language: formState.language };
				}

				return { state, mapToGuildData, testSchema };
			},
			template: `
				<Form :schema="testSchema" :state="state" :map-to-guild-data="mapToGuildData">
					<input id="prefix-input" v-model="state.prefix" />
				</Form>
			`,
		});

		const wrapper = await mountSuspended(TestWrapper);
		await nextTick();
		await nextTick();

		const prefixInput = wrapper.find("#prefix-input");
		await prefixInput.setValue("?");
		await nextTick();
		expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({ rolesMuted: "?" });

		mockSetGuildSettingsChanges.mockClear();
		await prefixInput.setValue("!");
		await nextTick();

		expect(mockRemoveChange).toHaveBeenCalledWith("rolesMuted");
		expect(mockSetGuildSettingsChanges).not.toHaveBeenCalledWith(undefined);
	});

	it("should not revert state if originalState is not initialized", async () => {
		// Set originalGuildSettings to undefined to prevent initialization
		mockOriginalGuildSettings.value = undefined as any;

		const TestWrapper = defineComponent({
			components: { Form },
			setup() {
				const state = reactive<TestSchema>({
					prefix: "!",
					language: "en-US",
				});

				return { state, testSchema };
			},
			template: `
				<Form :schema="testSchema" :state="state">
					<div>
						<input id="prefix-input" v-model="state.prefix" />
					</div>
				</Form>
			`,
		});

		const wrapper = await mountSuspended(TestWrapper);
		await nextTick();

		const prefixInput = wrapper.find("#prefix-input");

		// Edit the form
		await prefixInput.setValue("?");
		expect((prefixInput.element as HTMLInputElement).value).toBe("?");

		// Trigger reset while not initialized
		mockResetGuildSettingsChanges();
		await nextTick();

		// State should NOT be reverted (stays edited)
		expect((prefixInput.element as HTMLInputElement).value).toBe("?");
	});

	it("should not retrigger change staging after reset", async () => {
		const TestWrapper = defineComponent({
			components: { Form },
			setup() {
				const state = reactive<TestSchema>({
					prefix: mockGuildSettings.value.rolesMuted ?? "",
					language: mockGuildSettings.value.language,
				});

				function mapToGuildData(formState: TestSchema): Partial<GuildData> {
					return {
						rolesMuted: formState.prefix,
						language: formState.language,
					};
				}

				return { state, mapToGuildData, testSchema };
			},
			template: `
				<Form :schema="testSchema" :state="state" :map-to-guild-data="mapToGuildData">
					<div>
						<input id="prefix-input" v-model="state.prefix" />
					</div>
				</Form>
			`,
		});

		const wrapper = await mountSuspended(TestWrapper);
		await nextTick();
		await nextTick();

		const prefixInput = wrapper.find("#prefix-input");

		// Clear mock call history after initialization
		mockSetGuildSettingsChanges.mockClear();

		// Edit the form
		await prefixInput.setValue("?");
		await nextTick();

		// Verify change was staged
		expect(mockSetGuildSettingsChanges).toHaveBeenCalled();

		// Clear call history
		mockSetGuildSettingsChanges.mockClear();

		// Trigger reset
		mockResetGuildSettingsChanges();
		await nextTick();
		await nextTick();

		// Verify setGuildSettingsChanges was NOT called during reset
		// (the watcher should be skipped due to isResetting guard)
		expect(mockSetGuildSettingsChanges).not.toHaveBeenCalled();
	});

	it("should work with mapToGuildData function", async () => {
		const TestWrapper = defineComponent({
			components: { Form },
			setup() {
				// Use a custom schema with nested structure
				const state = reactive({
					prefixWrapper: {
						value: mockGuildSettings.value.rolesMuted ?? "",
					},
				});

				// Custom mapping function
				function mapToGuildData(formState: typeof state): Partial<GuildData> {
					return {
						rolesMuted: formState.prefixWrapper.value,
					};
				}

				return { state, mapToGuildData, testSchema };
			},
			template: `
				<Form :schema="testSchema" :state="state" :map-to-guild-data="mapToGuildData">
					<div>
						<input id="prefix-input" v-model="state.prefixWrapper.value" />
					</div>
				</Form>
			`,
		});

		const wrapper = await mountSuspended(TestWrapper);
		await nextTick();
		await nextTick();

		const prefixInput = wrapper.find("#prefix-input");

		// Initial value
		expect((prefixInput.element as HTMLInputElement).value).toBe("!");

		// Edit
		await prefixInput.setValue("??");
		await nextTick();
		expect((prefixInput.element as HTMLInputElement).value).toBe("??");

		// Reset
		mockResetGuildSettingsChanges();
		await nextTick();
		await nextTick();

		// Should revert to original
		expect((prefixInput.element as HTMLInputElement).value).toBe("!");
	});

	describe("when the stored settings change", () => {
		const TwoKeysForm = defineComponent({
			components: { Form },
			setup() {
				const state = reactive({ language: "en-US", rolesMuted: "!" });
				return { state, testSchema };
			},
			template: `
				<Form :schema="testSchema" :state="state">
					<input id="muted-input" v-model="state.rolesMuted" />
					<input id="language-input" v-model="state.language" />
				</Form>
			`,
		});

		async function mountEdited() {
			const wrapper = await mountSuspended(TwoKeysForm);
			await nextTick();
			await nextTick();
			await wrapper.find("#muted-input").setValue("??");
			await nextTick();
			return wrapper;
		}

		async function reset() {
			mockResetGuildSettingsChanges();
			await nextTick();
			await nextTick();
		}

		const inputValue = (wrapper: Awaited<ReturnType<typeof mountEdited>>, id: string) =>
			(wrapper.find(id).element as HTMLInputElement).value;

		// A section left with an edit staged opens again showing it: the saved
		// value is still what the form compares with and resets to.
		it("keeps an edit staged on an earlier visit, and resets it to what is stored", async () => {
			mockGuildSettingsChanges.value = { rolesMuted: "??" } as GuildData;
			const Reopened = defineComponent({
				components: { Form },
				setup() {
					const state = reactive({ language: "en-US", rolesMuted: "??" });
					return { state, testSchema };
				},
				template: `
					<Form :schema="testSchema" :state="state">
						<input id="muted-input" v-model="state.rolesMuted" />
						<input id="language-input" v-model="state.language" />
					</Form>
				`,
			});
			const wrapper = await mountSuspended(Reopened);
			await nextTick();
			await nextTick();

			await wrapper.find("#language-input").setValue("de");
			await nextTick();
			expect(mockRemoveChange).not.toHaveBeenCalledWith("rolesMuted");
			expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith(
				expect.objectContaining({ language: "de", rolesMuted: "??" }),
			);

			await reset();
			expect((wrapper.find("#muted-input").element as HTMLInputElement).value).toBe("!");
		});

		// General keeps the language as a picker item, not as the saved string.
		it("puts the saved value back into a picker item when it resets", async () => {
			mockGuildSettingsChanges.value = { language: "de" } as GuildData;
			const Picker = defineComponent({
				components: { Form },
				setup() {
					const state = reactive({ language: { label: "Deutsch", value: "de" } });
					const map = (form: typeof state): Partial<GuildData> => ({
						language: form.language.value,
					});
					return { map, state, testSchema: v.any() };
				},
				template: `
					<Form :schema="testSchema" :state="state" :map-to-guild-data="map">
						<span id="language-value">{{ state.language.value }}</span>
					</Form>
				`,
			});
			const wrapper = await mountSuspended(Picker);
			await nextTick();
			await nextTick();

			await reset();
			expect(wrapper.find("#language-value").text()).toBe("en-US");
		});

		it("resets an edit to what is stored after a save of keys it does not hold", async () => {
			const wrapper = await mountEdited();

			mockOriginalGuildSettings.value = {
				...mockOriginalGuildSettings.value,
				commandsDisabled: ["ban"],
			};
			await nextTick();
			await reset();

			expect(inputValue(wrapper, "#muted-input")).toBe("!");
		});

		it("moves only the key that changed, so the other one still resets", async () => {
			const wrapper = await mountEdited();

			await wrapper.find("#language-input").setValue("it-IT");
			mockOriginalGuildSettings.value = {
				...mockOriginalGuildSettings.value,
				language: "it-IT",
			};
			await nextTick();
			await reset();

			expect(inputValue(wrapper, "#muted-input")).toBe("!");
			expect(inputValue(wrapper, "#language-input")).toBe("it-IT");
		});

		// WOLFSTAR-ROCKS-8H and 8J: a partial rebase must not leave reactive
		// proxies in the baseline, which `structuredClone` refuses to copy.
		it("resets a list to its own copy after a save moved another key", async () => {
			const errors: Array<unknown> = [];
			let formState = { commandsDisabled: [] as Array<string>, language: "" };
			const ListForm = defineComponent({
				components: { Form },
				setup() {
					formState = reactive({ commandsDisabled: ["ban"], language: "en-US" });
					onErrorCaptured((error) => {
						errors.push(error);
						return false;
					});
					return { state: formState, testSchema: v.any() };
				},
				template: `<Form :schema="testSchema" :state="state" />`,
			});
			await mountSuspended(ListForm);
			await nextTick();
			await nextTick();

			formState.language = "it-IT";
			mockOriginalGuildSettings.value = {
				...mockOriginalGuildSettings.value,
				language: "it-IT",
			};
			await nextTick();

			formState.commandsDisabled.push("kick");
			await reset();
			expect(errors).toStrictEqual([]);
			expect(formState.commandsDisabled).toStrictEqual(["ban"]);

			// The restored list is a copy: editing it leaves what Reset goes back to.
			formState.commandsDisabled.push("kick");
			await reset();
			expect(formState.commandsDisabled).toStrictEqual(["ban"]);
		});

		// Changing server moves the stored settings and the reset counter at once.
		it("resets a list when the stored settings and the reset arrive together", async () => {
			const errors: Array<unknown> = [];
			let formState = { commandsDisabled: [] as Array<string>, language: "" };
			const ListForm = defineComponent({
				components: { Form },
				setup() {
					formState = reactive({ commandsDisabled: ["ban"], language: "en-US" });
					onErrorCaptured((error) => {
						errors.push(error);
						return false;
					});
					return { state: formState, testSchema: v.any() };
				},
				template: `<Form :schema="testSchema" :state="state" />`,
			});
			await mountSuspended(ListForm);
			await nextTick();
			await nextTick();

			formState.language = "it-IT";
			mockOriginalGuildSettings.value = {
				...mockOriginalGuildSettings.value,
				language: "it-IT",
			};
			await reset();

			expect(errors).toStrictEqual([]);
			expect(formState).toStrictEqual({ commandsDisabled: ["ban"], language: "it-IT" });
		});

		it("moves everything when its state is not shaped like the settings", async () => {
			let formState: Record<string, unknown> = {};
			const NestedForm = defineComponent({
				components: { Form },
				setup() {
					const state = reactive({ muted: { value: "!" } });
					formState = state;
					const mapToGuildData = (form: typeof state): Partial<GuildData> => ({
						rolesMuted: form.muted.value,
					});
					return { mapToGuildData, state, testSchema };
				},
				template: `
					<Form :schema="testSchema" :state="state" :map-to-guild-data="mapToGuildData">
						<input id="muted-input" v-model="state.muted.value" />
					</Form>
				`,
			});
			const wrapper = await mountSuspended(NestedForm);
			await nextTick();
			await nextTick();
			await wrapper.find("#muted-input").setValue("??");

			mockOriginalGuildSettings.value = {
				...mockOriginalGuildSettings.value,
				rolesMuted: "??",
			};
			await nextTick();
			await reset();

			expect((wrapper.find("#muted-input").element as HTMLInputElement).value).toBe("??");
			// A settings key it does not hold must not end up in the form's state.
			expect(Object.keys(formState)).toStrictEqual(["muted"]);
		});
	});
});
