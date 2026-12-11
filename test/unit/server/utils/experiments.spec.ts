import { GATED_SETTING_EXPERIMENTS } from "#shared/utils/experiments";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { runtimeConfig } = vi.hoisted(() => ({
	runtimeConfig: { ringApiToken: "", ringApiUrl: "" },
}));

vi.mock("nuxt/server", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	useRuntimeConfig: () => runtimeConfig,
}));

// The snapshot is kept by the module, so each test loads a fresh one.
async function load() {
	return import("#server/utils/experiments");
}

const GUILD = "123456789012345678";
const KEY = GATED_SETTING_EXPERIMENTS.logsComponentsLayout;

function snapshot(overrides: { rollout?: number; enabled?: boolean } = {}) {
	return {
		version: 1,
		generatedAt: "2026-12-03T10:00:00.000Z",
		experiments: [
			{
				id: KEY,
				botId: "wolfstar",
				enabled: overrides.enabled ?? true,
				entityType: "GUILD",
				rollout: overrides.rollout ?? 10_000,
				startDate: null,
				endDate: null,
				overrides: [],
			},
		],
	};
}

function answer(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		headers: { "content-type": "application/json", "etag": '"a"' },
		status,
	});
}

const fetchMock = vi.fn<typeof fetch>();

describe("experiments", () => {
	beforeEach(() => {
		vi.resetModules();
		fetchMock.mockReset();
		vi.stubGlobal("fetch", fetchMock);
		runtimeConfig.ringApiUrl = "https://ring.test";
		runtimeConfig.ringApiToken = "a-token";
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("offers nothing, and asks nobody, without Ring set up", async () => {
		runtimeConfig.ringApiUrl = "";
		const { eligibleSettings } = await load();

		expect(await eligibleSettings(GUILD)).toStrictEqual([]);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("reads the snapshot of the bot with its token and offers the settings the server is in", async () => {
		fetchMock.mockResolvedValue(answer(snapshot()));
		const { eligibleSettings } = await load();

		expect(await eligibleSettings(GUILD)).toStrictEqual(["logsComponentsLayout"]);

		const [url, init] = fetchMock.mock.calls[0] ?? [];
		expect(String(url)).toBe("https://ring.test/experiments/snapshot?botId=wolfstar");
		expect(init?.headers).toMatchObject({ authorization: "a-token" });
	});

	it("offers nothing when the experiment is off for the server", async () => {
		fetchMock.mockResolvedValue(answer(snapshot({ rollout: 0 })));
		const { eligibleSettings } = await load();

		expect(await eligibleSettings(GUILD)).toStrictEqual([]);
	});

	it("offers nothing while Ring has never answered", async () => {
		fetchMock.mockRejectedValue(new Error("down"));
		const { eligibleSettings } = await load();

		expect(await eligibleSettings(GUILD)).toStrictEqual([]);
	});

	it("keeps the snapshot for a minute, then reads it again", async () => {
		vi.useFakeTimers();
		try {
			fetchMock.mockImplementation(async () => answer(snapshot()));
			const { eligibleSettings } = await load();

			await eligibleSettings(GUILD);
			await eligibleSettings(GUILD);
			expect(fetchMock).toHaveBeenCalledTimes(1);

			vi.advanceTimersByTime(61_000);
			await eligibleSettings(GUILD);
			expect(fetchMock).toHaveBeenCalledTimes(2);
		} finally {
			vi.useRealTimers();
		}
	});

	it("does not ask Ring on every request while it is down", async () => {
		vi.useFakeTimers();
		try {
			fetchMock.mockRejectedValue(new Error("down"));
			const { eligibleSettings } = await load();

			await eligibleSettings(GUILD);
			await eligibleSettings(GUILD);
			expect(fetchMock).toHaveBeenCalledTimes(1);

			vi.advanceTimersByTime(11_000);
			await eligibleSettings(GUILD);
			expect(fetchMock).toHaveBeenCalledTimes(2);
		} finally {
			vi.useRealTimers();
		}
	});

	it("reads again, with the new address and token, when the runtime config changes", async () => {
		fetchMock.mockImplementation(async () => answer(snapshot()));
		const { eligibleSettings } = await load();

		await eligibleSettings(GUILD);
		runtimeConfig.ringApiUrl = "https://other-ring.test";
		runtimeConfig.ringApiToken = "other-token";
		await eligibleSettings(GUILD);

		expect(fetchMock).toHaveBeenCalledTimes(2);
		const [url, init] = fetchMock.mock.calls[1] ?? [];
		expect(String(url)).toBe("https://other-ring.test/experiments/snapshot?botId=wolfstar");
		expect(init?.headers).toMatchObject({ authorization: "other-token" });
	});

	it("offers nothing without a token either", async () => {
		runtimeConfig.ringApiToken = "";
		const { eligibleSettings } = await load();

		expect(await eligibleSettings(GUILD)).toStrictEqual([]);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("is back in the experiment once Ring answers again after an outage", async () => {
		vi.useFakeTimers();
		try {
			fetchMock.mockResolvedValueOnce(answer(snapshot()));
			fetchMock.mockRejectedValueOnce(new Error("down"));
			fetchMock.mockImplementation(async () => answer(snapshot()));
			const { eligibleSettings } = await load();

			await eligibleSettings(GUILD);
			vi.advanceTimersByTime(11 * 60_000);
			expect(await eligibleSettings(GUILD)).toStrictEqual([]);

			vi.advanceTimersByTime(11_000);
			expect(await eligibleSettings(GUILD)).toStrictEqual(["logsComponentsLayout"]);
		} finally {
			vi.useRealTimers();
		}
	});

	it("keeps the snapshot while Ring keeps answering that it has not changed", async () => {
		vi.useFakeTimers();
		try {
			fetchMock.mockResolvedValueOnce(answer(snapshot()));
			fetchMock.mockImplementation(async () => new Response(null, { status: 304 }));
			const { eligibleSettings } = await load();

			expect(await eligibleSettings(GUILD)).toStrictEqual(["logsComponentsLayout"]);

			for (let minute = 0; minute < 12; minute++) {
				vi.advanceTimersByTime(61_000);
				expect(await eligibleSettings(GUILD)).toStrictEqual(["logsComponentsLayout"]);
			}
			expect(fetchMock).toHaveBeenCalledTimes(13);
		} finally {
			vi.useRealTimers();
		}
	});

	it("keeps the last snapshot through a short outage, and drops it after ten minutes", async () => {
		vi.useFakeTimers();
		try {
			fetchMock.mockResolvedValueOnce(answer(snapshot()));
			fetchMock.mockRejectedValue(new Error("down"));
			const { eligibleSettings } = await load();

			expect(await eligibleSettings(GUILD)).toStrictEqual(["logsComponentsLayout"]);

			vi.advanceTimersByTime(5 * 60_000);
			expect(await eligibleSettings(GUILD)).toStrictEqual(["logsComponentsLayout"]);

			vi.advanceTimersByTime(6 * 60_000);
			expect(await eligibleSettings(GUILD)).toStrictEqual([]);
		} finally {
			vi.useRealTimers();
		}
	});

	describe("gatedSettingsTurnedOn", () => {
		it("lists the gated settings a change turns on, not the ones it turns off or resets", async () => {
			const { gatedSettingsTurnedOn } = await load();
			expect(
				gatedSettingsTurnedOn({ logsComponentsLayout: true, modulesLogs: true }),
			).toStrictEqual(["logsComponentsLayout"]);
			expect(gatedSettingsTurnedOn({ logsComponentsLayout: false })).toStrictEqual([]);
			expect(gatedSettingsTurnedOn({ logsComponentsLayout: null })).toStrictEqual([]);
		});
	});

	describe("assertExperimentsEligible", () => {
		it("lets a change that touches no gated setting through, without asking Ring", async () => {
			const { assertExperimentsEligible } = await load();
			await expect(
				assertExperimentsEligible(GUILD, { modulesLogs: true }),
			).resolves.toBeUndefined();
			expect(fetchMock).not.toHaveBeenCalled();
		});

		it("refuses to turn on a setting of an experiment the server is not in", async () => {
			fetchMock.mockResolvedValue(answer(snapshot({ rollout: 0 })));
			const { assertExperimentsEligible } = await load();

			await expect(
				assertExperimentsEligible(GUILD, { logsComponentsLayout: true }),
			).rejects.toMatchObject({ status: 403 });
		});

		it("turns off a setting of an experiment the server is not in, without asking Ring", async () => {
			const { assertExperimentsEligible } = await load();
			await expect(
				assertExperimentsEligible(GUILD, { logsComponentsLayout: false }),
			).resolves.toBeUndefined();
			expect(fetchMock).not.toHaveBeenCalled();
		});

		it("lets a server in the experiment turn the setting on", async () => {
			fetchMock.mockResolvedValue(answer(snapshot()));
			const { assertExperimentsEligible } = await load();

			await expect(
				assertExperimentsEligible(GUILD, { logsComponentsLayout: true }),
			).resolves.toBeUndefined();
		});
	});
});
