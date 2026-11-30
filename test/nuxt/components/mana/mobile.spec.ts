import { ManaMobileChatInput, ManaNavigatorHeader } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { h } from "vue";

describe("ManaNavigatorHeader", () => {
	it("shows the title, the online subtitle and the back control's badge", async () => {
		const header = await mountSuspended(ManaNavigatorHeader, {
			props: {
				back: "button",
				backBadge: 99,
				statusDot: true,
				subtitle: "2 Online",
				title: "Design Team",
				titleChevron: true,
			},
		});
		expect(header.element.tagName).toBe("HEADER");
		expect(header.get("h1").text()).toBe("Design Team");
		expect(header.get(".mana-nav-header-subtitle").text()).toBe("2 Online");
		expect(header.find(".mana-nav-header-status-dot").exists()).toBe(true);

		const back = header.get("button.mana-nav-header-action");
		// The name holds the badge the button shows (WCAG 2.5.3).
		expect(back.attributes("aria-label")).toBe("Back 99");
		expect(back.get(".mana-nav-header-badge").text()).toBe("99");
		await back.trigger("click");
		expect(header.emitted("back")).toHaveLength(1);
	});

	it("does not widen a parent sized to its content with a long title", async () => {
		const header = await mountSuspended(
			{
				components: { ManaNavigatorHeader },
				template: `<div style="width: min-content"><ManaNavigatorHeader back="decoration" :title="title" /></div>`,
				setup: () => ({
					title: "a-very-long-channel-name-that-has-to-truncate-on-a-phone",
				}),
			},
			{ attachTo: document.body },
		);
		const title = header.get(".mana-nav-header-title").element;
		expect(header.element.getBoundingClientRect().width).toBeLessThan(title.scrollWidth);
		header.unmount();
	});

	it("draws a decorative back control and a title button inside a page", async () => {
		const header = await mountSuspended(ManaNavigatorHeader, {
			props: {
				as: "div",
				back: "decoration",
				title: "general",
				titleAs: "span",
				titleLabel: "Open channel info",
			},
		});
		expect(header.element.tagName).toBe("DIV");
		expect(header.find("h1").exists()).toBe(false);
		expect(header.findAll("button")).toHaveLength(1);
		const decoration = header.get("[data-decoration='true']");
		expect(decoration.attributes("aria-hidden")).toBe("true");

		const title = header.get("button.mana-nav-header-title-row");
		expect(title.attributes("aria-label")).toBe("Open channel info");
		await title.trigger("click");
		expect(header.emitted("titleClick")).toHaveLength(1);
	});
});

describe("ManaMobileChatInput", () => {
	it("keeps send off and shows the trailing accessory while the field is empty", async () => {
		const input = await mountSuspended(ManaMobileChatInput, {
			props: { label: "Message composer", placeholder: "Message #general" },
			slots: { trailing: () => h("button", { class: "mic", type: "button" }, "mic") },
		});
		expect(input.attributes("role")).toBe("group");
		expect(input.attributes("aria-label")).toBe("Message composer");
		expect(input.get("input").attributes("placeholder")).toBe("Message #general");
		expect(input.find(".mic").exists()).toBe(true);
		expect(input.find("[aria-label='Send message']").exists()).toBe(false);
	});

	it("lights send up with text and sends on Enter", async () => {
		const input = await mountSuspended(ManaMobileChatInput, {
			props: { label: "Message composer", modelValue: "hello" },
			slots: { trailing: () => h("button", { class: "mic", type: "button" }, "mic") },
		});
		const send = input.get("[aria-label='Send message']");
		expect(send.classes()).toContain("mana-mobile-chat-send-btn");
		expect(send.attributes("disabled")).toBeUndefined();
		expect(input.find(".mic").exists()).toBe(false);

		await input.get("input").trigger("keydown", { key: "Enter" });
		expect(input.emitted("submit")).toEqual([["hello"]]);
	});

	it("keeps Enter for the input method while a composition is open", async () => {
		const input = await mountSuspended(ManaMobileChatInput, {
			props: { label: "Message composer", modelValue: "안녕" },
		});
		await input.get("input").trigger("keydown", { isComposing: true, key: "Enter" });
		expect(input.emitted("submit")).toBeUndefined();
	});

	it("draws the floating scrim unless it is turned off", async () => {
		const floating = await mountSuspended(ManaMobileChatInput, {
			props: { floating: true, label: "Message composer" },
		});
		expect(floating.attributes("data-scrim")).toBe("true");
		await floating.setProps({ scrim: false });
		expect(floating.attributes("data-floating")).toBe("true");
		expect(floating.attributes("data-scrim")).toBeUndefined();

		const docked = await mountSuspended(ManaMobileChatInput, {
			props: { label: "Message composer" },
		});
		expect(docked.attributes("data-scrim")).toBeUndefined();
	});

	it("wires the field as a combobox and reports the arrow keys with autocomplete", async () => {
		const input = await mountSuspended(ManaMobileChatInput, {
			props: {
				ariaControls: "suggestions",
				ariaExpanded: true,
				autocomplete: true,
				label: "Message composer",
			},
		});
		const field = input.get("input");
		expect(field.attributes("role")).toBe("combobox");
		expect(field.attributes("aria-controls")).toBe("suggestions");
		await field.trigger("keydown", { key: "ArrowUp" });
		await field.trigger("keydown", { key: "Escape" });
		expect(input.emitted("navigate")).toEqual([["up"]]);
		expect(input.emitted("escape")).toHaveLength(1);
	});
});
