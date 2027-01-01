import type {
	VerificationStageInput,
	VerificationStagesState,
} from "#shared/utils/verification-stages";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	createMockVerificationStage,
	createMockVerificationStagesState,
} from "~~/test/mocks/verification";
import { errorResponse, server } from "~~/test/nuxt/msw";

const GUILD_ID = "666666666666666666";
const BASE = `/api/guilds/${GUILD_ID}/verification`;

// What the server holds: a write with an older revision than this is refused.
let stored: VerificationStagesState = createMockVerificationStagesState();
let bodies: unknown[] = [];

function refuse(statusCode: number, data: Record<string, unknown>): never {
	throw errorResponse({ data, statusCode });
}

/** Refuses an old revision as the routes do, then stores the change at the next one. */
function write(
	revision: unknown,
	change: (current: VerificationStagesState) => Partial<VerificationStagesState>,
) {
	if (revision !== stored.revision) refuse(409, { code: "conflict" });
	stored = { ...stored, ...change(stored), revision: stored.revision + 1 };
	return stored;
}

const stageInput: VerificationStageInput = {
	answers: [],
	audience: "Everyone",
	challenge: "Button",
	enabled: true,
	failureAction: "None",
	failureTimeout: null,
	maxAttempts: 3,
	name: "Quick check",
	question: null,
	roleId: null,
	timeLimit: 600,
	trigger: "Join",
};

server.use(http.get(BASE, () => HttpResponse.json(stored)));

server.use(
	http.post(`${BASE}/stages`, async ({ request }) => {
		const body = (await request.json()) as { revision: number; stage: VerificationStageInput };
		bodies.push(body);
		return HttpResponse.json(
			write(body.revision, (current) => ({
				stages: [
					...current.stages,
					createMockVerificationStage({
						...body.stage,
						id: String(current.stages.length + 1),
						position: current.stages.length,
					}),
				],
			})),
		);
	}),
);

server.use(
	http.put(`${BASE}/stages/order`, async ({ request }) => {
		const body = (await request.json()) as { revision: number; order: string[] };
		bodies.push(body);
		return HttpResponse.json(
			write(body.revision, (current) => ({
				stages: body.order.flatMap((id, position) => {
					const stage = current.stages.find((entry) => entry.id === id);
					return stage ? [{ ...stage, position }] : [];
				}),
			})),
		);
	}),
);

server.use(
	http.patch(`${BASE}/stages/1`, async ({ request }) => {
		const body = (await request.json()) as {
			revision: number;
			stage: Partial<VerificationStageInput>;
		};
		bodies.push(body);
		return HttpResponse.json(
			write(body.revision, (current) => ({
				stages: current.stages.map((stage) =>
					stage.id === "1" ? { ...stage, ...body.stage } : stage,
				),
			})),
		);
	}),
);

server.use(
	http.put(`${BASE}/message`, async ({ request }) => {
		const body = (await request.json()) as { revision: number; channelId: string };
		bodies.push(body);
		if (body.channelId === "999") {
			refuse(422, { code: "messagePermissions", missing: ["SendMessages"] });
		}
		return HttpResponse.json(
			write(body.revision, () => ({ messageChannelId: body.channelId })),
		);
	}),
);

server.use(
	http.delete(`${BASE}/stages/1`, ({ request }) => {
		const revision = Number(new URL(request.url).searchParams.get("revision"));
		bodies.push({ revision });
		return HttpResponse.json(
			write(revision, (current) => ({
				stages: current.stages.filter((stage) => stage.id !== "1"),
			})),
		);
	}),
);

async function openVerification() {
	const stages = useVerificationStages(GUILD_ID);
	await vi.waitFor(() => expect(stages.status.value).toBe("success"));
	return stages;
}

describe("useVerificationStages", () => {
	beforeEach(() => {
		stored = createMockVerificationStagesState({
			revision: 4,
			stages: [
				createMockVerificationStage({ id: "1", name: "Are you human?" }),
				createMockVerificationStage({ id: "2", name: "Server rules", position: 1 }),
			],
		});
		bodies = [];
		clearNuxtData();
	});

	it("reads the verification of the guild", async () => {
		const stages = await openVerification();

		expect(stages.state.value?.revision).toBe(4);
		expect(stages.state.value?.stages.map((stage) => stage.name)).toStrictEqual([
			"Are you human?",
			"Server rules",
		]);
	});

	it("creates a stage with the revision it read, and shows the server's answer", async () => {
		const stages = await openVerification();

		const result = await stages.createStage(stageInput);

		expect(bodies).toStrictEqual([{ revision: 4, stage: stageInput }]);
		expect(result.ok).toBe(true);
		await vi.waitFor(() => expect(stages.state.value?.revision).toBe(5));
		expect(stages.state.value?.stages).toHaveLength(3);
	});

	it("sends each next write with the revision of the answer before", async () => {
		const stages = await openVerification();

		await stages.updateStage("1", { enabled: false });
		await vi.waitFor(() => expect(stages.state.value?.revision).toBe(5));
		await stages.reorderStages(["2", "1"]);
		await vi.waitFor(() => expect(stages.state.value?.revision).toBe(6));
		await stages.deleteStage("1");
		await vi.waitFor(() => expect(stages.state.value?.revision).toBe(7));

		expect(bodies).toStrictEqual([
			{ revision: 4, stage: { enabled: false } },
			{ order: ["2", "1"], revision: 5 },
			{ revision: 6 },
		]);
		expect(stages.state.value?.stages.map((stage) => stage.id)).toStrictEqual(["2"]);
	});

	it("turns the conflict on when someone else wrote first, and keeps what the page showed", async () => {
		const stages = await openVerification();
		// Another administrator saves from the bot's panel.
		stored = { ...stored, messageChannelId: "777", revision: 5 };

		const result = await stages.updateStage("1", { enabled: false });

		expect(result).toStrictEqual({ error: { code: "conflict" }, ok: false });
		expect(stages.conflict.value).toBe(true);
		expect(stages.state.value?.revision).toBe(4);
		expect(stored.stages[0]?.enabled).toBe(true);
	});

	it("sends the revision a draft was opened on, and refuses it once the verification moved on", async () => {
		const stages = await openVerification();
		// The page reads again behind the editor, which was opened at revision 4.
		stored = { ...stored, revision: 5 };
		await stages.refresh();
		await vi.waitFor(() => expect(stages.state.value?.revision).toBe(5));

		const result = await stages.updateStage("1", { name: "Old draft" }, 4);

		expect(bodies).toStrictEqual([{ revision: 4, stage: { name: "Old draft" } }]);
		expect(result).toStrictEqual({ error: { code: "conflict" }, ok: false });
		expect(stages.conflict.value).toBe(true);
	});

	it("ends the conflict by reading the verification again", async () => {
		const stages = await openVerification();
		stored = { ...stored, messageChannelId: "777", revision: 5 };
		await stages.updateStage("1", { enabled: false });

		await stages.reload();

		expect(stages.conflict.value).toBe(false);
		expect(stages.state.value?.revision).toBe(5);
		expect(stages.state.value?.messageChannelId).toBe("777");

		const retried = await stages.updateStage("1", { enabled: false });
		expect(retried.ok).toBe(true);
	});

	it("answers a refused channel with the permissions the bot lacks, and no conflict", async () => {
		const stages = await openVerification();

		const result = await stages.publishMessage("999");

		expect(result).toStrictEqual({
			error: { code: "messagePermissions", missing: ["SendMessages"] },
			ok: false,
		});
		expect(stages.conflict.value).toBe(false);
		expect(stages.state.value?.messageChannelId).toBeNull();
	});

	it("posts the verification message", async () => {
		const stages = await openVerification();

		const result = await stages.publishMessage("300");

		expect(result.ok).toBe(true);
		expect(bodies).toStrictEqual([{ channelId: "300", revision: 4 }]);
		await vi.waitFor(() => expect(stages.state.value?.messageChannelId).toBe("300"));
	});
});
