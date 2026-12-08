import type { GuildData } from "#server/database";
import { CommandPermissionsPutSchema } from "#shared/schemas/command-permissions";
import { CommandRulePutSchema } from "#shared/schemas/command-rules";
import { getDefaultAppealForm } from "#shared/utils/appeal-forms";
import {
	getDefaultAutoModerationRule,
	isAutoModerationRuleType,
} from "#shared/utils/automod-rules";
import { snapshotOf, type Overwrite } from "#shared/utils/command-permissions";
import { readCommandRuleState, writeCommandRule } from "#shared/utils/command-rules";
import { http, HttpResponse } from "msw/http";
import { array, record, safeParse, string, unknown } from "valibot";
import { dashboardInvalid, dashboardNotFound } from "./dashboard-resources";
import { mockCommands } from "./fixtures";

type Row = Record<string, unknown> & { id: string; guildId: string };
const BodySchema = record(string(), unknown());
export function readDashboardBody(body: unknown): Record<string, unknown> | null {
	const parsed = safeParse(BodySchema, body);
	return parsed.success ? parsed.output : null;
}

/** A factory owns its rows: reads after writes, server switches and story resets behave like the API. */
function collection(
	guildIds: string[],
	slug: string,
	defaults: (body: Record<string, unknown>) => Record<string, unknown>,
) {
	const state = new Map(guildIds.map((id) => [id, [] as Row[]]));
	let nextId = 1;
	const path = `*/api/guilds/:guildId/${slug}`;
	return [
		http.get(path, ({ params }) => {
			const rows = state.get(String(params.guildId));
			return rows
				? HttpResponse.json(slug === "joinguard/rules" ? { rules: rows } : rows)
				: dashboardNotFound();
		}),
		http.post(path, async ({ params, request }) => {
			const guildId = String(params.guildId),
				rows = state.get(guildId);
			if (!rows) return dashboardNotFound();
			const body = readDashboardBody(await request.json());
			if (!body || typeof body.name !== "string") return dashboardInvalid();
			const row: Row = {
				...defaults(body),
				...body,
				id: String(nextId++),
				guildId,
				position: rows.length,
				createdAt: 1769076427000,
			};
			rows.push(row);
			return HttpResponse.json(row);
		}),
		http.patch(`${path}/:row`, async ({ params, request }) => {
			const row = state.get(String(params.guildId))?.find(({ id }) => id === params.row);
			if (!row) return dashboardNotFound();
			const body = readDashboardBody(await request.json());
			if (!body) return dashboardInvalid();
			Object.assign(row, body, { id: row.id, guildId: row.guildId });
			return HttpResponse.json(row);
		}),
		http.delete(`${path}/:row`, ({ params }) => {
			const guildId = String(params.guildId),
				rows = state.get(guildId);
			if (!rows) return dashboardNotFound();
			state.set(
				guildId,
				rows.filter(({ id }) => id !== params.row),
			);
			return new HttpResponse(null, { status: 204 });
		}),
		http.put(`${path}/order`, async ({ params, request }) => {
			const guildId = String(params.guildId),
				rows = state.get(guildId);
			if (!rows) return dashboardNotFound();
			const body = readDashboardBody(await request.json());
			const parsed = safeParse(array(string()), body?.ids);
			if (!parsed.success || new Set(parsed.output).size !== rows.length)
				return dashboardInvalid();
			const ordered = parsed.output.flatMap((id, position) => {
				const row = rows.find((entry) => entry.id === id);
				return row ? [{ ...row, position }] : [];
			});
			if (ordered.length !== rows.length) return dashboardInvalid();
			state.set(guildId, ordered);
			return HttpResponse.json(ordered);
		}),
	];
}

export function createDashboardRuleHandlers(guildIds: string[]) {
	return [
		...collection(guildIds, "automod/rules", (body) => ({
			...getDefaultAutoModerationRule(
				isAutoModerationRuleType(body.type) ? body.type : "MessageSpam",
			),
		})),
		...collection(guildIds, "appeals/forms", () => ({ ...getDefaultAppealForm() })),
		...collection(guildIds, "joinguard/rules", () => ({
			enabled: true,
			accountAgeMax: null,
			defaultAvatar: false,
			generatedName: false,
			nameContains: null,
			unverifiedBot: false,
			sendToCheckpoint: false,
			roleId: null,
			directMessage: false,
			alertChannelId: null,
			hardAction: null,
		})),
	];
}

export function createDashboardCommandHandlers(settings: Map<string, GuildData>) {
	const applicationId = "854714837388755004";
	const commands = mockCommands.map((command, index) => ({
		id: String(BigInt(applicationId) + BigInt(index + 1)),
		name: command.name,
		command: command.name,
		category: command.category,
		description: command.description,
	}));
	const permissions = new Map(
		Array.from(settings.keys(), (id) => [id, {} as Record<string, Overwrite[]>]),
	);
	return [
		http.get("*/api/guilds/:guildId/command-rules/:command", ({ params }) => {
			const data = settings.get(String(params.guildId));
			return data
				? HttpResponse.json(readCommandRuleState(data, String(params.command), data.id))
				: dashboardNotFound();
		}),
		http.put("*/api/guilds/:guildId/command-rules/:command", async ({ params, request }) => {
			const data = settings.get(String(params.guildId));
			if (!data) return dashboardNotFound();
			const body = safeParse(CommandRulePutSchema, await request.json());
			if (!body.success) return dashboardInvalid();
			const command = String(params.command),
				current = readCommandRuleState(data, command, data.id);
			if (body.output.revision !== current.revision)
				return HttpResponse.json({ data: { code: "conflict" } }, { status: 409 });
			const saved = writeCommandRule(data, command, body.output, data.id);
			const next = { ...data, ...saved };
			settings.set(data.id, next);
			return HttpResponse.json({ ...readCommandRuleState(next, command, data.id), ...saved });
		}),
		http.get("*/api/guilds/:guildId/command-permissions", ({ params }) => {
			const sets = permissions.get(String(params.guildId));
			return sets
				? HttpResponse.json({
						applicationId,
						commands,
						permissions: sets,
						snapshot: snapshotOf(sets),
						authorization: { scopeGranted: true, manageGuild: true, manageRoles: true },
					})
				: dashboardNotFound();
		}),
		http.put(
			"*/api/guilds/:guildId/command-permissions/:command",
			async ({ params, request }) => {
				const sets = permissions.get(String(params.guildId));
				if (!sets) return dashboardNotFound();
				const parsed = safeParse(CommandPermissionsPutSchema, await request.json());
				if (!parsed.success) return dashboardInvalid();
				const command = String(params.command);
				if (parsed.output.snapshot !== snapshotOf({ [command]: sets[command] ?? [] }))
					return HttpResponse.json({ data: { code: "conflict" } }, { status: 409 });
				sets[command] = parsed.output.permissions;
				return HttpResponse.json({ permissions: sets[command] });
			},
		),
	];
}
