import type { FlattenedMember, FlattenedRole, FlattenedTextChannel } from "#shared/types/discord";
import type { GuildStatistics } from "#shared/utils/statistics";
import {
	parseAutoDeleteData,
	parseAutoMessageData,
	parseAutoPurgeData,
} from "#shared/utils/auto-channels";
import { dayKeyInTimeZone, statisticsDayKeys } from "#shared/utils/statistics";
import {
	getDefaultWarnThresholds,
	parseWarnThresholdCount,
	parseWarnThresholdData,
} from "#shared/utils/warn-thresholds";
import { http, HttpResponse } from "msw/http";
import { mockUser } from "./fixtures";

/** A preview's counts: the same made-up pattern for any window, so a story always looks alike. */
function previewStatistics(length: number, timeZone: string): GuildStatistics {
	const days = statisticsDayKeys(dayKeyInTimeZone(new Date(), timeZone), length);
	const cases = days.map((_, index) => [2, 0, 1, 4, 0, 3, 1][index % 7] ?? 0);
	const commands = days.map((_, index) => [12, 8, 15, 22, 9, 18, 30][index % 7] ?? 0);
	const failed = days.map((_, index) => (index % 5 === 0 ? 1 : 0));
	const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
	const caseTotal = sum(cases);
	return {
		cases: {
			daily: cases,
			total: caseTotal,
			types: [
				{ count: Math.ceil(caseTotal / 2), type: "Warning", undo: false },
				{ count: Math.floor(caseTotal / 4), type: "Timeout", undo: false },
				{
					count: caseTotal - Math.ceil(caseTotal / 2) - Math.floor(caseTotal / 4),
					type: "Ban",
					undo: false,
				},
			],
		},
		commands: {
			daily: commands,
			dailyFailed: failed,
			failed: sum(failed),
			latency: { median: 140, p95: 620 },
			top: [
				{ failed: 0, name: "warn", total: Math.round(sum(commands) * 0.4) },
				{ failed: sum(failed), name: "timeout", total: Math.round(sum(commands) * 0.25) },
				{ failed: 0, name: "case", total: Math.round(sum(commands) * 0.2) },
			],
			total: sum(commands),
		},
		days,
		incidents: { total: 0 },
		reports: { total: Math.round(length / 10) },
		timeZone,
	};
}

export const dashboardNotFound = () => new HttpResponse(null, { status: 404 });
export const dashboardInvalid = () =>
	HttpResponse.json({ data: { code: "invalid" } }, { status: 400 });

/** Each server has its own Discord IDs, including the selectors' lookup routes. */
export function createDashboardDirectory(guildId: string, index: number) {
	const id = (offset: number) =>
		String(BigInt("200000000000000000") + BigInt(index * 100 + offset));
	const channels: FlattenedTextChannel[] = ["general", "moderation"].map((name, position) => ({
		id: id(position + 1),
		guildId,
		name,
		type: 0,
		parentId: null,
		rawPosition: position,
		permissionOverwrites: [],
		createdTimestamp: 1704067200000,
		lastPinTimestamp: null,
		nsfw: false,
		topic: null,
	}));
	const roles: FlattenedRole[] = [
		{
			id: guildId,
			guildId,
			name: "@everyone",
			color: 0,
			permissions: "0",
			rawPosition: 0,
			hoist: false,
			managed: false,
			mentionable: false,
			icon: null,
		},
		{
			id: id(10),
			guildId,
			name: "Moderators",
			color: 0,
			permissions: "8",
			rawPosition: 1,
			hoist: true,
			managed: false,
			mentionable: true,
			icon: null,
		},
	];
	const members: FlattenedMember[] = [
		{
			id: mockUser.id,
			guildId,
			user: { ...mockUser, username: "preview", globalName: "Preview Moderator" },
			roles,
			joinedTimestamp: 1704067200000,
			premiumSinceTimestamp: null,
		},
	];
	return { channels, roles, members };
}

export function createDashboardDirectoryHandlers(
	guilds: {
		id: string;
		channels: FlattenedTextChannel[];
		roles: FlattenedRole[];
		members: FlattenedMember[];
	}[],
) {
	const find = (id: unknown) => guilds.find((guild) => guild.id === id);
	return [
		http.get("*/api/guilds/:guildId/channels", ({ params }) => {
			const guild = find(params.guildId);
			return guild ? HttpResponse.json(guild.channels) : dashboardNotFound();
		}),
		http.get("*/api/guilds/:guildId/channels/:channel", ({ params }) => {
			const channel = find(params.guildId)?.channels.find(({ id }) => id === params.channel);
			return channel ? HttpResponse.json(channel) : dashboardNotFound();
		}),
		http.get("*/api/guilds/:guildId/roles/:role", ({ params }) => {
			const role = find(params.guildId)?.roles.find(({ id }) => id === params.role);
			return role ? HttpResponse.json(role) : dashboardNotFound();
		}),
		http.get("*/api/guilds/:guildId/members/search", ({ params, request }) => {
			const guild = find(params.guildId);
			if (!guild) return dashboardNotFound();
			const query = new URL(request.url).searchParams;
			const q = (query.get("query") ?? "").toLowerCase();
			const ids = query.get("ids")?.split(",");
			return HttpResponse.json(
				guild.members.filter(({ id, user }) =>
					ids
						? ids.includes(id)
						: `${id} ${user.username} ${user.globalName}`.toLowerCase().includes(q),
				),
			);
		}),
		http.get("*/api/guilds/:guildId/members/:member", ({ params }) => {
			const member = find(params.guildId)?.members.find(({ id }) => id === params.member);
			return member ? HttpResponse.json(member) : dashboardNotFound();
		}),
		http.get("*/api/guilds/:guildId/experiments", ({ params }) =>
			find(params.guildId) ? HttpResponse.json({ settings: [] }) : dashboardNotFound(),
		),
		http.get("*/api/guilds/:guildId/statistics", ({ params, request }) => {
			if (!find(params.guildId)) return dashboardNotFound();
			const query = new URL(request.url).searchParams;
			const timeZone = query.get("timeZone") ?? "UTC";
			return HttpResponse.json(previewStatistics(Number(query.get("days")) || 30, timeZone));
		}),
		http.get("*/api/guilds/:guildId/logs/commands", ({ params }) =>
			find(params.guildId)
				? HttpResponse.json({ entries: [], total: 0 })
				: dashboardNotFound(),
		),
		http.get("*/api/guilds/:guildId/appeals", ({ params }) =>
			find(params.guildId)
				? HttpResponse.json({
						entries: [],
						total: 0,
						counts: { pending: 0, accepted: 0, denied: 0 },
						canReview: true,
					})
				: dashboardNotFound(),
		),
		http.get("*/api/guilds/:guildId/verification/members", ({ params }) =>
			find(params.guildId)
				? HttpResponse.json({
						entries: [],
						nextCursor: null,
						counts: {
							Waiting: 0,
							Verified: 0,
							Kicked: 0,
							Banned: 0,
							Failed: 0,
							all: 0,
						},
						waiting: 0,
					})
				: dashboardNotFound(),
		),
	];
}

export function createDashboardThresholdHandlers(guildIds: string[]) {
	const thresholds = new Map(guildIds.map((id) => [id, getDefaultWarnThresholds()]));
	const path = "*/api/guilds/:guildId/warn-thresholds";
	return [
		http.get(path, ({ params }) => {
			const rows = thresholds.get(String(params.guildId));
			return rows ? HttpResponse.json(rows) : dashboardNotFound();
		}),
		http.put(`${path}/:count`, async ({ params, request }) => {
			const id = String(params.guildId),
				rows = thresholds.get(id);
			if (!rows) return dashboardNotFound();
			const count = parseWarnThresholdCount(params.count);
			const parsed = parseWarnThresholdData(await request.json());
			if (count === null || parsed.errors) return dashboardInvalid();
			const row = { count, ...parsed.data };
			thresholds.set(
				id,
				[...rows.filter((entry) => entry.count !== count), row].toSorted(
					(a, b) => a.count - b.count,
				),
			);
			return HttpResponse.json(row);
		}),
		http.delete(`${path}/:count`, ({ params }) => {
			const id = String(params.guildId),
				rows = thresholds.get(id);
			if (!rows) return dashboardNotFound();
			thresholds.set(
				id,
				rows.filter((entry) => entry.count !== Number(params.count)),
			);
			return new HttpResponse(null, { status: 204 });
		}),
	];
}

export function createDashboardAutoChannelHandlers(
	guilds: { id: string; channels: FlattenedTextChannel[] }[],
) {
	return [
		{ slug: "autodelete", parse: parseAutoDeleteData },
		{ slug: "autopurge", parse: parseAutoPurgeData },
		{ slug: "automessage", parse: parseAutoMessageData },
	].flatMap(({ slug, parse }) => {
		const state = new Map(
			guilds.map(({ id }) => [id, new Map<string, Record<string, unknown>>()]),
		);
		const path = `*/api/guilds/:guildId/${slug}`;
		return [
			http.get(path, ({ params }) => {
				const rows = state.get(String(params.guildId));
				return rows ? HttpResponse.json([...rows.values()]) : dashboardNotFound();
			}),
			http.put(`${path}/:channel`, async ({ params, request }) => {
				const rows = state.get(String(params.guildId)),
					channelId = String(params.channel);
				const guild = guilds.find(({ id }) => id === params.guildId);
				if (!rows || !guild?.channels.some(({ id }) => id === channelId))
					return dashboardNotFound();
				const parsed = parse(await request.json());
				if (parsed.errors) return dashboardInvalid();
				const row = {
					id: rows.get(channelId)?.id ?? channelId,
					channelId,
					nextRunAt: "2026-01-22T11:00:00.000Z",
					...parsed.data,
				};
				rows.set(channelId, row);
				return HttpResponse.json(row);
			}),
			http.delete(`${path}/:channel`, ({ params }) => {
				const rows = state.get(String(params.guildId));
				if (!rows) return dashboardNotFound();
				rows.delete(String(params.channel));
				return new HttpResponse(null, { status: 204 });
			}),
		];
	});
}
