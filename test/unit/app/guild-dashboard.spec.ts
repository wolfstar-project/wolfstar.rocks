import { honeypotErrors } from "#shared/errors";
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import {
	classifyGuildError,
	guildSettingsSaveFailureToast,
	parseGuildSettings,
	parseGuildSettingsSaveResponse,
	resolveGuildIconSrc,
	resolveLegacyDashboardSection,
	resolveLegacyLogsTab,
	selectDashboardRailGuilds,
} from "~/utils/guild-dashboard";
import { createMockOauthFlattenedGuild } from "~~/test/mocks/discord";

describe("guild-dashboard utilities - guild switch watcher simulation", () => {
	it("should clear staged changes when guild ID changes", () => {
		let stagedChanges: Record<string, unknown> | undefined = { some: "changes" };
		let guildId = "guild-1";

		function setGuildSettingsChanges(value: Record<string, unknown> | undefined) {
			stagedChanges = value;
		}

		// Simulate the watcher logic from dashboard.vue
		function watcherCallback(newGuildId: string, oldGuildId: string) {
			if (oldGuildId && newGuildId !== oldGuildId) {
				setGuildSettingsChanges(undefined);
			}
		}

		// Initial state: has changes
		expect(stagedChanges).toStrictEqual({ some: "changes" });

		// Simulate guild switch
		const oldGuildId = guildId;
		guildId = "guild-2";
		watcherCallback(guildId, oldGuildId);

		// Changes should be cleared
		expect(stagedChanges).toBeUndefined();
	});

	it("should not clear changes if guild ID is same", () => {
		let stagedChanges: Record<string, unknown> | undefined = { some: "changes" };
		const guildId = "guild-1";

		function setGuildSettingsChanges(value: Record<string, unknown> | undefined) {
			stagedChanges = value;
		}

		function watcherCallback(newGuildId: string, oldGuildId: string) {
			if (oldGuildId && newGuildId !== oldGuildId) {
				setGuildSettingsChanges(undefined);
			}
		}

		// Initial state: has changes
		expect(stagedChanges).toStrictEqual({ some: "changes" });

		// Simulate same guild ID (no change)
		const oldGuildId = guildId;
		watcherCallback(guildId, oldGuildId);

		// Changes should NOT be cleared
		expect(stagedChanges).toStrictEqual({ some: "changes" });
	});

	it("should not clear changes on initial mount (no old guild ID)", () => {
		let stagedChanges: Record<string, unknown> | undefined = { some: "changes" };

		function setGuildSettingsChanges(value: Record<string, unknown> | undefined) {
			stagedChanges = value;
		}

		function watcherCallback(newGuildId: string, oldGuildId: string | undefined) {
			if (oldGuildId && newGuildId !== oldGuildId) {
				setGuildSettingsChanges(undefined);
			}
		}

		// Initial state: has changes
		expect(stagedChanges).toStrictEqual({ some: "changes" });

		// Simulate initial guild ID set (no oldGuildId)
		watcherCallback("guild-1", undefined);

		// Changes should NOT be cleared (no old guild ID)
		expect(stagedChanges).toStrictEqual({ some: "changes" });
	});
});

describe("resolveGuildIconSrc", () => {
	const guild = { id: "111", icon: "iconhash123", acronym: "TG" };

	it("resolves a CDN URL from unwrapped guild data", () => {
		const url = resolveGuildIconSrc(guild, { size: 64 });
		expect(url).toContain("/icons/111/iconhash123");
		expect(url).toContain("size=64");
	});

	it("returns undefined when the guild is missing", () => {
		expect(resolveGuildIconSrc(undefined)).toBeUndefined();
		expect(resolveGuildIconSrc(null)).toBeUndefined();
	});

	it("returns undefined when the guild has no icon hash", () => {
		expect(resolveGuildIconSrc({ id: "111", icon: null, acronym: "TG" })).toBeUndefined();
	});

	it("does not treat a ref wrapper as guild data (historical dashboard bug)", () => {
		const guildRef = ref(guild);
		// Passing the ref itself (instead of guildRef.value) must not produce a URL.
		expect(resolveGuildIconSrc(guildRef as unknown as typeof guild)).toBeUndefined();
		expect(resolveGuildIconSrc(guildRef.value)).toContain("/icons/111/iconhash123");
	});
});

describe("guild settings save failure feedback", () => {
	it("says what to fix when the server refused the honeypot's channel", () => {
		const t = (key: string) => key;
		const refused = { data: { code: honeypotErrors.TRAP_PERMISSIONS.code } };

		expect(guildSettingsSaveFailureToast(t, refused).description).toBe(
			"guild_settings.honeypot.errors.trap_permissions",
		);
		// Nested as ofetch wraps an h3 error body.
		expect(
			guildSettingsSaveFailureToast(t, {
				data: { data: { code: honeypotErrors.SAME_CHANNEL.code } },
			}).description,
		).toBe("guild_settings.honeypot.errors.same_channel");
		expect(guildSettingsSaveFailureToast(t, new Error("network")).description).toBe(
			"dashboard.update_failed_why dashboard.update_failed_fix",
		);
	});

	it("builds a localized error toast without clearing staged edits", () => {
		const stagedChanges: Record<string, unknown> = { prefix: "!" };
		const toasts: Array<ReturnType<typeof guildSettingsSaveFailureToast>> = [];
		const t = (key: string) => key;

		function onSaveFailure() {
			toasts.push(guildSettingsSaveFailureToast(t));
			// Intentionally do not clear stagedChanges — admin must be able to retry.
		}

		onSaveFailure();

		expect(stagedChanges).toStrictEqual({ prefix: "!" });
		expect(toasts).toHaveLength(1);
		expect(toasts[0]).toStrictEqual({
			color: "error",
			title: "dashboard.update_failed_message",
			description: "dashboard.update_failed_why dashboard.update_failed_fix",
			icon: "heroicons:x-circle",
		});
	});

	it("parses object PATCH responses as-is", () => {
		const payload = { prefix: "?" };
		expect(parseGuildSettingsSaveResponse(payload)).toBe(payload);
	});

	it("parses JSON string PATCH responses", () => {
		expect(parseGuildSettingsSaveResponse('{"prefix":"!"}')).toStrictEqual({ prefix: "!" });
	});

	it("throws on malformed JSON string PATCH responses so callers toast and keep edits", () => {
		expect(() => parseGuildSettingsSaveResponse("{bad")).toThrow(SyntaxError);
	});
});

describe("classifyGuildError", () => {
	it("classifies status 403 as forbidden", () => {
		expect(classifyGuildError(403)).toBe("forbidden");
	});

	it("classifies status 401 as unauthorized", () => {
		expect(classifyGuildError(401)).toBe("unauthorized");
	});

	it("classifies status 500 as default", () => {
		expect(classifyGuildError(500)).toBe("default");
	});

	it("classifies undefined status as default", () => {
		expect(classifyGuildError(undefined)).toBe("default");
	});

	it("classifies status 404 as default", () => {
		expect(classifyGuildError(404)).toBe("default");
	});
});

describe("parseGuildSettings", () => {
	it("parses valid JSON and returns the object", () => {
		const result = parseGuildSettings('{"key":"value"}', {});
		expect(result).toStrictEqual({ key: "value" });
	});

	it("returns the fallback when JSON is malformed", () => {
		const fallback = { existing: "data" };
		const result = parseGuildSettings("not-json", fallback);
		expect(result).toBe(fallback);
	});

	it("calls onError with the caught exception when JSON is malformed", () => {
		const onError = vi.fn();
		parseGuildSettings("{bad json", {}, onError);
		expect(onError).toHaveBeenCalledOnce();
		expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(SyntaxError);
	});

	it("does not call onError when JSON is valid", () => {
		const onError = vi.fn();
		parseGuildSettings('{"ok":true}', {}, onError);
		expect(onError).not.toHaveBeenCalled();
	});

	it("handles empty object JSON", () => {
		expect(parseGuildSettings("{}", {})).toStrictEqual({});
	});

	it("returns the fallback for non-object JSON (array)", () => {
		const fallback = { fallback: true };
		expect(parseGuildSettings("[1,2,3]", fallback)).toBe(fallback);
	});

	it("returns the fallback for non-object JSON (number)", () => {
		const fallback = { fallback: true };
		expect(parseGuildSettings("42", fallback)).toBe(fallback);
	});
});

describe("selectDashboardRailGuilds", () => {
	const guild = (overrides: Partial<OauthFlattenedGuild>) =>
		createMockOauthFlattenedGuild(overrides);

	it("keeps every guild the viewer manages, with WolfStar or without", () => {
		const rail = selectDashboardRailGuilds([
			guild({ id: "1", name: "Alpha", manageable: true, wolfstarIsIn: true }),
			guild({ id: "2", name: "Beta", manageable: false, wolfstarIsIn: true }),
			guild({ id: "3", name: "Gamma", manageable: true, wolfstarIsIn: false }),
		]);

		expect(rail.map((entry) => entry.id)).toStrictEqual(["1", "3"]);
	});

	it("sorts entries by name so the rail order stays stable", () => {
		const rail = selectDashboardRailGuilds([
			guild({ id: "1", name: "zeta" }),
			guild({ id: "2", name: "Alpha" }),
			guild({ id: "3", name: "mid" }),
		]);

		expect(rail.map((entry) => entry.name)).toStrictEqual(["Alpha", "mid", "zeta"]);
	});

	it("returns an empty rail when nothing qualifies", () => {
		expect(selectDashboardRailGuilds([])).toStrictEqual([]);
		expect(selectDashboardRailGuilds([guild({ manageable: false })])).toStrictEqual([]);
	});
});

describe("resolveLegacyDashboardSection", () => {
	it("sends the pre-V7 filter pages to auto-moderation", () => {
		expect(resolveLegacyDashboardSection("moderation/word")).toBe("automod");
		expect(resolveLegacyDashboardSection("moderation/capitals")).toBe("automod");
	});

	it("sends the removed Events page to moderation, where its toggles moved", () => {
		expect(resolveLegacyDashboardSection("events")).toBe("moderation");
	});

	it("sends the removed Reports page to moderation, which holds its settings now", () => {
		expect(resolveLegacyDashboardSection("reports")).toBe("moderation");
	});

	it("sends the Cases section, which became a tab of the logs, to the logs", () => {
		expect(resolveLegacyDashboardSection("cases")).toBe("logs");
		expect(resolveLegacyLogsTab("cases")).toBe("cases");
	});

	it("sends the Join Guard and the Onboarding to the module that replaced them", () => {
		expect(resolveLegacyDashboardSection("joinguard")).toBe("verification");
		expect(resolveLegacyDashboardSection("onboarding")).toBe("verification");
	});

	it("names no tab of the logs for the other sections", () => {
		for (const slug of ["", "logs", "moderation", "commands"]) {
			expect(resolveLegacyLogsTab(slug)).toBeNull();
		}
	});

	it("leaves the sections that still exist alone", () => {
		for (const slug of ["", "moderation", "channels", "roles", "commands", "logs"]) {
			expect(resolveLegacyDashboardSection(slug)).toBe(slug);
		}
	});
});
