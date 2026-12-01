import {
	ManaButton,
	ManaCheckbox,
	ManaCheckboxGroup,
	ManaField,
	ManaMessageItem,
	ManaModal,
	ManaScroller,
	ManaSwitch,
	ManaTabs,
	ManaTextArea,
	ManaTextInput,
	UFormField,
} from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import "~/assets/css/mana.css";

const TAB_ITEMS = [
	{ id: "general", label: "General" },
	{ id: "logs", label: "Logs", disabled: true },
	{ id: "roles", label: "Roles" },
];

describe("Mana primitives", () => {
	describe("ManaMessageItem", () => {
		it("heads a message with its avatar, name and time, and labels its reactions", async () => {
			const message = await mountSuspended(ManaMessageItem, {
				props: {
					author: "WolfStar",
					avatarSrc: "https://cdn.discordapp.com/avatar.png",
					timestamp: "Today at 12:04",
					isoTimestamp: "2026-11-29T12:04:00.000Z",
					reactions: [{ id: "tada", emoji: "🎉", count: 12, label: "🎉, 12 reactions" }],
					reactionsLabel: "Reactions",
				},
				slots: { default: () => "Hello" },
			});
			expect(message.attributes("role")).toBe("listitem");
			expect(message.attributes("data-group-start")).toBe("true");
			expect(message.find(".avatar_2i8Bfm").exists()).toBe(true);
			expect(message.get("h3").text()).toContain("WolfStar");
			expect(message.get("time").attributes("datetime")).toBe("2026-11-29T12:04:00.000Z");
			expect(message.get(".messageContent_2i8Bfm").text()).toBe("Hello");
			const reaction = message.get('[role="group"][aria-label="Reactions"] [role="img"]');
			expect(reaction.attributes("aria-label")).toBe("🎉, 12 reactions");
		});

		it("drops the header when grouped, and the avatar when compact", async () => {
			const grouped = await mountSuspended(ManaMessageItem, {
				props: { author: "WolfStar", grouped: true, compactTimestamp: "12:04" },
			});
			expect(grouped.attributes("data-group-start")).toBeUndefined();
			expect(grouped.find("h3").exists()).toBe(false);
			expect(grouped.get('[data-slot="timestamp-alt"]').text()).toContain("12:04");

			const compact = await mountSuspended(ManaMessageItem, {
				props: { author: "WolfStar", compact: true, timestamp: "12:04" },
			});
			expect(compact.find(".avatar_2i8Bfm").exists()).toBe(false);
			expect(compact.get("h3").element.firstElementChild?.textContent).toContain("12:04");
		});
	});

	describe("ManaScroller", () => {
		it("is a thin vertical scroller by default, and fades only when asked", async () => {
			const plain = await mountSuspended(ManaScroller, { slots: { default: () => "List" } });
			expect(plain.classes()).toContain("mana-scroller");
			expect(plain.attributes("data-orientation")).toBe("vertical");
			expect(plain.attributes("data-variant")).toBe("thin");
			expect(plain.attributes("data-fade")).toBeUndefined();
			expect(plain.text()).toBe("List");

			const rail = await mountSuspended(ManaScroller, {
				props: { variant: "none", fade: true },
			});
			expect(rail.attributes("data-variant")).toBe("none");
			expect(rail.attributes("data-fade")).toBe("");
		});
	});

	describe("ManaButton", () => {
		it("is a button that takes Mana's variant, and turns busy while it loads", async () => {
			const button = await mountSuspended(ManaButton, {
				props: { variant: "secondary", loading: true, text: "Save" },
			});
			const element = button.get("button");
			expect(element.attributes("data-mana-component")).toBe("button");
			expect(element.attributes("data-variant")).toBe("secondary");
			expect(element.attributes("aria-busy")).toBe("true");
			expect(element.attributes("disabled")).toBeDefined();
			expect(element.text()).toContain("Save");
		});

		it("is a link with `to`, unless it is disabled", async () => {
			const link = await mountSuspended(ManaButton, { props: { to: "/app", text: "Open" } });
			expect(link.find("a").exists()).toBe(true);

			const disabled = await mountSuspended(ManaButton, {
				props: { to: "/app", text: "Open", disabled: true },
			});
			expect(disabled.find("a").exists()).toBe(false);
			expect(disabled.get("button").attributes("disabled")).toBeDefined();
		});
	});

	describe("ManaCheckbox", () => {
		it("ticks on change, names itself from its label and ties its description", async () => {
			const box = await mountSuspended(ManaCheckbox, {
				props: { modelValue: false, label: "Kick", description: "Removes the member." },
			});
			const input = box.get<HTMLInputElement>('input[type="checkbox"]');
			expect(box.element.tagName).toBe("LABEL");
			expect(box.text()).toContain("Kick");
			const description = box.get("#" + input.attributes("aria-describedby"));
			expect(description.text()).toBe("Removes the member.");

			input.element.checked = true;
			await input.trigger("change");
			expect(box.emitted("update:modelValue")?.[0]).toEqual([true]);
		});

		it("sets the native box back when a controlled parent keeps the value", async () => {
			const onUpdate = vi.fn();
			const box = await mountSuspended({
				components: { ManaCheckbox },
				setup: () => ({ onUpdate }),
				template: `<ManaCheckbox :model-value="false" aria-label="Select" @update:model-value="onUpdate" />`,
			});
			const input = box.get<HTMLInputElement>("input");
			expect(input.attributes("aria-label")).toBe("Select");
			input.element.checked = true;
			await input.trigger("change");
			await nextTick();
			expect(onUpdate).toHaveBeenCalledWith(true);
			expect(input.element.checked).toBe(false);
			expect(box.get("label").attributes("data-selected")).toBeUndefined();
		});

		it("shows a partly ticked box as indeterminate, with a dash", async () => {
			const box = await mountSuspended(ManaCheckbox, {
				props: { modelValue: false, indeterminate: true, ariaLabel: "Every log" },
			});
			expect(box.get<HTMLInputElement>("input").element.indeterminate).toBe(true);
			expect(box.attributes("data-indeterminate")).toBe("true");
			expect(box.attributes("data-selected")).toBe("true");
			expect(box.find(".mana-checkbox-dash").exists()).toBe(true);
		});

		it("does not tick while disabled, and marks a card", async () => {
			const box = await mountSuspended(ManaCheckbox, {
				props: { modelValue: true, disabled: true, label: "Ban", variant: "card" },
			});
			expect(box.attributes("data-variant")).toBe("card");
			expect(box.attributes("data-selected")).toBe("true");
			const input = box.get<HTMLInputElement>("input");
			expect(input.attributes("disabled")).toBeDefined();

			// `trigger` skips a disabled element, so the change is dispatched by hand.
			input.element.checked = false;
			input.element.dispatchEvent(new Event("change"));
			await nextTick();
			expect(box.emitted("update:modelValue")).toBeUndefined();
			expect(box.attributes("data-selected")).toBe("true");
		});

		it("takes a Nuxt UI field's id and help", async () => {
			const field = await mountSuspended({
				components: { ManaCheckbox, UFormField },
				template: `<UFormField label="Alert" help="Posts in a channel."><ManaCheckbox /></UFormField>`,
			});
			const input = field.get("input");
			expect(field.get("label").attributes("for")).toBe(input.attributes("id"));
			const help = field.get("#" + input.attributes("aria-describedby"));
			expect(help.text()).toBe("Posts in a channel.");
		});
	});

	describe("ManaCheckboxGroup", () => {
		const ITEMS = [
			{ value: "links", label: "Links" },
			{ value: "images", label: "Images", description: "Pictures and GIFs." },
			{ value: "bots", label: "Bots", disabled: true },
		];

		it("adds and removes values, and keeps a disabled item disabled", async () => {
			const group = await mountSuspended(ManaCheckboxGroup, {
				props: { modelValue: ["links"], items: ITEMS, ariaLabel: "Keep" },
			});
			expect(group.attributes("role")).toBe("group");
			expect(group.attributes("aria-label")).toBe("Keep");
			const inputs = group.findAll<HTMLInputElement>("input");
			expect(inputs.map((input) => input.element.checked)).toEqual([true, false, false]);
			expect(inputs[2]?.attributes("disabled")).toBeDefined();

			inputs[1]!.element.checked = true;
			await inputs[1]!.trigger("change");
			expect(group.emitted("update:modelValue")?.[0]).toEqual([["links", "images"]]);

			inputs[0]!.element.checked = false;
			await inputs[0]!.trigger("change");
			expect(group.emitted("update:modelValue")?.[1]).toEqual([["images"]]);
		});

		it("is named by a Nuxt UI field's label and gives the boxes no shared id", async () => {
			const field = await mountSuspended({
				components: { ManaCheckboxGroup, UFormField },
				setup: () => ({ items: ITEMS }),
				template: `<UFormField label="Keep"><ManaCheckboxGroup :items="items" /></UFormField>`,
			});
			const group = field.get('[role="group"]');
			const label = field.get("#" + group.attributes("aria-labelledby"));
			expect(label.text()).toBe("Keep");
			const ids = field.findAll("input").map((input) => input.attributes("id"));
			expect(ids.every((id) => id === undefined)).toBe(true);
		});
	});

	describe("ManaSwitch", () => {
		it("flips its model on click and names itself from its label", async () => {
			const toggle = await mountSuspended(ManaSwitch, {
				props: { modelValue: false, label: "Moderation" },
			});
			const control = toggle.get('[role="switch"]');
			expect(control.attributes("aria-checked")).toBe("false");

			const label = toggle.get("label");
			expect(control.attributes("aria-labelledby")).toBe(label.attributes("id"));
			expect(label.attributes("for")).toBe(control.attributes("id"));

			await control.trigger("click");
			expect(toggle.emitted("update:modelValue")?.[0]).toEqual([true]);
		});

		it("sits before its label, as the dashboard's switches did before Mana", async () => {
			const toggle = await mountSuspended(ManaSwitch, {
				props: { modelValue: true, label: "Log it" },
			});
			expect(toggle.get(".mana-field-container").attributes("data-layout")).toBe("inline");

			const stacked = await mountSuspended(ManaSwitch, {
				props: { modelValue: true, label: "Log it", layout: "vertical" },
			});
			expect(stacked.get(".mana-field-container").attributes("data-layout")).toBe("vertical");
		});

		it("draws each switch of a grid just before its own label", async () => {
			const grid = await mountSuspended(
				{
					components: { ManaSwitch },
					template: `<div style="display: grid; grid-template-columns: repeat(3, 1fr); width: 900px">
						<ManaSwitch label="Alert the channel" />
						<ManaSwitch label="Log it" />
						<ManaSwitch label="Delete the message" />
					</div>`,
				},
				{ attachTo: document.body },
			);
			for (const field of grid.findAll(".mana-field-container")) {
				const control = field.get('[role="switch"]').element.getBoundingClientRect();
				const label = field.get("label").element.getBoundingClientRect();
				const cell = field.element.getBoundingClientRect();
				expect(control.left).toBeLessThan(label.left);
				// The label follows the switch, not the far end of the cell.
				expect(label.left - control.right).toBeLessThan(cell.width / 4);
			}
			grid.unmount();
		});

		it("keeps a hint given alone, tied to the switch", async () => {
			const toggle = await mountSuspended(ManaSwitch, {
				props: {
					modelValue: false,
					ariaLabel: "Moderation",
					helperText: "Warns and bans.",
				},
			});
			const hint = toggle.get(".mana-field-status--helper");
			expect(hint.text()).toBe("Warns and bans.");
			expect(toggle.get('[role="switch"]').attributes("aria-describedby")).toBe(
				hint.attributes("id"),
			);
		});

		it("takes its name from `ariaLabel`, and does not flip while disabled", async () => {
			const toggle = await mountSuspended(ManaSwitch, {
				props: { modelValue: false, disabled: true, ariaLabel: "Moderation" },
			});
			const control = toggle.get('[role="switch"]');
			expect(control.attributes("aria-label")).toBe("Moderation");
			await control.trigger("click");
			expect(toggle.emitted("update:modelValue")).toBeUndefined();
		});

		it("is disabled by a disabled field around it", async () => {
			const wrapper = await mountSuspended({
				components: { ManaField, ManaSwitch },
				template: `<ManaField label="Moderation" disabled><ManaSwitch /></ManaField>`,
			});
			const control = wrapper.get('[role="switch"]');
			expect(control.attributes("disabled")).toBeDefined();
			await control.trigger("click");
			expect(control.attributes("aria-checked")).toBe("false");
		});

		// The dashboard's forms are still Nuxt UI's: a click on the field's
		// label must flip the switch, and its help must describe it.
		it("takes the id and help of the Nuxt UI field around it", async () => {
			const wrapper = await mountSuspended({
				components: { ManaSwitch, UFormField },
				template: `<UFormField label="Enabled" help="Members can appeal."><ManaSwitch aria-label="Enabled" /></UFormField>`,
			});
			const control = wrapper.get('[role="switch"]');
			expect(wrapper.get("label").attributes("for")).toBe(control.attributes("id"));
			const help = wrapper.get('[id$="-help"]');
			expect(help.text()).toBe("Members can appeal.");
			expect(control.attributes("aria-describedby")).toBe(help.attributes("id"));
		});
	});

	describe("ManaTextInput", () => {
		it("keeps its id and required without a field", async () => {
			const input = await mountSuspended(ManaTextInput, {
				props: { id: "name", required: true },
				attrs: { "aria-label": "Name" },
			});
			const element = input.get("input");
			expect(element.attributes("id")).toBe("name");
			expect(element.attributes("required")).toBeDefined();
		});

		it("ties its error message to the input and marks it invalid", async () => {
			const input = await mountSuspended(ManaTextInput, {
				props: { modelValue: "", label: "Name", errorMessage: "Too short" },
			});
			const element = input.get("input");
			const error = input.get('[role="alert"]');
			expect(element.attributes("aria-invalid")).toBe("true");
			expect(element.attributes("aria-describedby")).toContain(error.attributes("id"));
		});

		it("passes other attributes to the input, and clears it", async () => {
			const input = await mountSuspended(ManaTextInput, {
				props: { modelValue: "WolfStar", label: "Name", clearable: true },
				attrs: { placeholder: "A name", maxlength: "32" },
			});
			const element = input.get("input");
			expect(element.attributes("placeholder")).toBe("A name");
			expect(element.attributes("maxlength")).toBe("32");

			await input.get(".mana-text-input-clear").trigger("click");
			expect(input.emitted("update:modelValue")?.at(-1)).toEqual([""]);
		});

		it("writes a composition (an IME) once, when it ends, as v-model does", async () => {
			const input = await mountSuspended(ManaTextInput, { attrs: { "aria-label": "Name" } });
			const element = input.get<HTMLInputElement>("input").element;

			element.value = "ｗ";
			element.dispatchEvent(new InputEvent("input", { bubbles: true, isComposing: true }));
			expect(input.emitted("update:modelValue")).toBeUndefined();

			element.value = "わ";
			element.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
			expect(input.emitted("update:modelValue")?.at(-1)).toEqual(["わ"]);
		});
	});

	// The dashboard's forms are still Nuxt UI's: a click on the field's label
	// must reach the control, and its help and error must describe it.
	describe("Mana text controls in a Nuxt UI field", () => {
		it("takes the field's id, help and error, and lets its frame be sized", async () => {
			const wrapper = await mountSuspended({
				components: { ManaTextInput, UFormField },
				template: `<UFormField label="Name" help="Shown in Discord." error="Too short"><ManaTextInput class="w-22" placeholder="A name" /></UFormField>`,
			});
			const input = wrapper.get("input");
			expect(wrapper.get("label").attributes("for")).toBe(input.attributes("id"));
			expect(input.attributes("aria-invalid")).toBe("true");
			expect(input.attributes("aria-describedby")).toContain(
				wrapper.get('[id$="-error"]').attributes("id"),
			);
			expect(input.attributes("placeholder")).toBe("A name");
			expect(input.classes()).not.toContain("w-22");
			expect(wrapper.get(".mana-input-field-container").classes()).toContain("w-22");
		});

		it("hands out its input, for a caller to focus", async () => {
			const input = await mountSuspended(ManaTextInput, { attrs: { "aria-label": "Name" } });
			expect((input.vm as unknown as { inputRef: HTMLInputElement | null }).inputRef).toBe(
				input.get("input").element,
			);
		});

		it("takes the field's id for a text area too", async () => {
			const wrapper = await mountSuspended({
				components: { ManaTextArea, UFormField },
				template: `<UFormField label="Reason"><ManaTextArea /></UFormField>`,
			});
			expect(wrapper.get("label").attributes("for")).toBe(
				wrapper.get("textarea").attributes("id"),
			);
		});

		it("grows a text area with its text, from its rows", async () => {
			const area = await mountSuspended(ManaTextArea, {
				props: { modelValue: "", rows: 2, autosize: true },
				attrs: { "aria-label": "Reason" },
				attachTo: document.body,
			});
			const textarea = area.get<HTMLTextAreaElement>("textarea");
			const height = () => Number.parseFloat(textarea.element.style.height);
			await vi.waitFor(() => expect(height()).toBeGreaterThan(0));
			const empty = height();
			await area.setProps({ modelValue: "one\ntwo\nthree\nfour\nfive" });
			await vi.waitFor(() => expect(height()).toBeGreaterThan(empty));

			// The same text, wrapped onto more lines by a narrower box.
			await area.setProps({ modelValue: "word ".repeat(40) });
			textarea.element.style.width = "600px";
			await vi.waitFor(() => expect(height()).toBeGreaterThan(0));
			const wide = height();
			textarea.element.style.width = "150px";
			await vi.waitFor(() => expect(height()).toBeGreaterThan(wide));
			area.unmount();
		});
	});

	describe("ManaTabs", () => {
		it("moves the selection with the arrows, past a disabled tab", async () => {
			const tabs = await mountSuspended(ManaTabs, {
				props: { items: TAB_ITEMS, modelValue: "general", ariaLabel: "Sections" },
			});
			const [first] = tabs.findAll('[role="tab"]');
			expect(first?.attributes("aria-selected")).toBe("true");
			expect(first?.attributes("tabindex")).toBe("0");

			await first?.trigger("keydown", { key: "ArrowRight" });
			expect(tabs.emitted("update:modelValue")?.[0]).toEqual(["roles"]);

			await first?.trigger("keydown", { key: "End" });
			expect(tabs.emitted("update:modelValue")?.at(-1)).toEqual(["roles"]);
		});

		it("opens on the first enabled tab when nothing is selected", async () => {
			const tabs = await mountSuspended(ManaTabs, {
				props: {
					items: [
						{ id: "general", label: "General", disabled: true },
						...TAB_ITEMS.slice(1),
					],
				},
			});
			expect(tabs.get('[role="tab"][aria-selected="true"]').text()).toContain("Roles");
		});

		it("leaves a selection that became disabled for the first enabled tab", async () => {
			const tabs = await mountSuspended(ManaTabs, {
				props: { items: TAB_ITEMS, modelValue: "logs" },
			});
			const selected = tabs.get('[role="tab"][aria-selected="true"]');
			expect(selected.text()).toContain("General");
			expect(selected.attributes("tabindex")).toBe("0");
		});

		it("links the open panel to its tab", async () => {
			const tabs = await mountSuspended(ManaTabs, {
				props: { items: TAB_ITEMS, modelValue: "roles" },
				slots: { panel: "<p>Roles panel</p>" },
			});
			const panel = tabs.get('[role="tabpanel"]');
			const selected = tabs.get('[role="tab"][aria-selected="true"]');
			expect(panel.attributes("aria-labelledby")).toBe(selected.attributes("id"));
			expect(selected.attributes("aria-controls")).toBe(panel.attributes("id"));
		});
	});

	describe("ManaModal", () => {
		it("is a dialog named by its title, with Mana's enter state", async () => {
			const modal = await mountSuspended(ManaModal, {
				props: { open: true, title: "Unsaved changes" },
				slots: { default: "<p>Leave without saving?</p>" },
				attachTo: document.body,
			});
			await nextTick();
			const dialog = document.querySelector('[role="dialog"]');
			expect(dialog?.getAttribute("data-mana-component")).toBe("modal");
			expect(dialog?.getAttribute("data-state")).toBe("enter");
			const titleId = dialog?.getAttribute("aria-labelledby");
			expect(titleId && document.getElementById(titleId)?.textContent).toContain(
				"Unsaved changes",
			);
			modal.unmount();
		});

		it("is described by its subtitle, and takes a title from its slot", async () => {
			const modal = await mountSuspended(ManaModal, {
				props: {
					open: true,
					subtitle: "Your edits are not saved.",
					fullScreenOnMobile: true,
				},
				slots: { title: "<span>Unsaved <b>changes</b></span>" },
				attachTo: document.body,
			});
			await nextTick();
			const dialog = document.querySelector('[role="dialog"]');
			const describedBy = dialog?.getAttribute("aria-describedby");
			expect(describedBy && document.getElementById(describedBy)?.textContent).toContain(
				"Your edits are not saved.",
			);
			const titleId = dialog?.getAttribute("aria-labelledby");
			expect(titleId && document.getElementById(titleId)?.textContent).toContain(
				"Unsaved changes",
			);
			expect(dialog?.getAttribute("data-full-screen-on-mobile")).toBe("true");
			modal.unmount();
		});

		it("says when it has left, once its exit animation ends", async () => {
			const modal = await mountSuspended(ManaModal, {
				props: { open: true, title: "Remove" },
				attachTo: document.body,
			});
			await nextTick();
			await modal.setProps({ open: false });
			const dialog = document.querySelector('[role="dialog"]');
			dialog?.dispatchEvent(new AnimationEvent("animationend", { bubbles: true }));
			expect(modal.emitted("afterLeave")).toHaveLength(1);
			modal.unmount();
		});
	});
});
