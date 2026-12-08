import {
	SocialEditBodySchema,
	SocialSubscriptionBodySchema,
	SocialSwitchBodySchema,
	SocialTwitchBodySchema,
	type SocialState,
} from "#shared/utils/social";
import { http, HttpResponse } from "msw/http";
import { safeParse } from "valibot";
import { dashboardInvalid, dashboardNotFound } from "./dashboard-resources";

export function createDashboardSocialHandlers(guildIds: string[]) {
	const states = new Map(
		guildIds.map((id): [string, SocialState] => [
			id,
			{
				installed: true,
				enabled: true,
				limits: {
					subscriptions: 30,
					twitchLive: 10,
					xAccounts: 0,
					messageLength: 2000,
					targetLength: 500,
				},
				providers: ["Rss", "YouTube"].map((name) => ({
					name: name as "Rss" | "YouTube",
					configured: true,
					manageable: true,
					maximum: 10,
				})),
				twitchLiveConfigured: true,
				subscriptions: [],
				twitch: [],
			},
		]),
	);
	let nextId = 1;
	const path = "*/api/guilds/:guildId/social";
	return [
		http.get(path, ({ params }) => {
			const state = states.get(String(params.guildId));
			return state ? HttpResponse.json(state) : dashboardNotFound();
		}),
		http.patch(path, async ({ params, request }) => {
			const state = states.get(String(params.guildId));
			if (!state) return dashboardNotFound();
			const parsed = safeParse(SocialSwitchBodySchema, await request.json());
			if (!parsed.success) return dashboardInvalid();
			state.enabled = parsed.output.enabled;
			return HttpResponse.json({ enabled: state.enabled });
		}),
		http.get(`${path}/targets`, ({ params, request }) => {
			if (!states.has(String(params.guildId))) return dashboardNotFound();
			const query = new URL(request.url).searchParams.get("query") ?? "";
			return HttpResponse.json({
				suggestions: query.length < 2 ? [] : [{ name: query, value: query }],
			});
		}),
		http.post(`${path}/subscriptions`, async ({ params, request }) => {
			const state = states.get(String(params.guildId));
			if (!state) return dashboardNotFound();
			const parsed = safeParse(SocialSubscriptionBodySchema, await request.json());
			if (!parsed.success) return dashboardInvalid();
			const { provider, target, channelId, message } = parsed.output;
			state.subscriptions.push({
				provider,
				target,
				channelId,
				message,
				sourceId: String(nextId++),
				displayName: target,
				filters: [],
				health: "active",
				deliveryError: null,
				manageable: true,
				createdAt: "2026-01-22T10:07:07.000Z",
				lastCheckedAt: null,
			});
			return HttpResponse.json({ subscriptions: state.subscriptions });
		}),
		http.patch(`${path}/subscriptions/:channel/:source`, async ({ params, request }) => {
			const state = states.get(String(params.guildId));
			const row = state?.subscriptions.find(
				(entry) => entry.channelId === params.channel && entry.sourceId === params.source,
			);
			if (!state || !row) return dashboardNotFound();
			const parsed = safeParse(SocialEditBodySchema, await request.json());
			if (!parsed.success) return dashboardInvalid();
			Object.assign(row, parsed.output);
			return HttpResponse.json({ subscriptions: state.subscriptions });
		}),
		http.delete(`${path}/subscriptions/:channel/:source`, ({ params }) => {
			const state = states.get(String(params.guildId));
			if (!state) return dashboardNotFound();
			state.subscriptions = state.subscriptions.filter(
				(entry) => entry.channelId !== params.channel || entry.sourceId !== params.source,
			);
			return HttpResponse.json({ subscriptions: state.subscriptions });
		}),
		http.post(`${path}/twitch`, async ({ params, request }) => {
			const state = states.get(String(params.guildId));
			if (!state) return dashboardNotFound();
			const parsed = safeParse(SocialTwitchBodySchema, await request.json());
			if (!parsed.success) return dashboardInvalid();
			const { streamer, ...body } = parsed.output;
			state.twitch.push({
				...body,
				subscriptionId: String(nextId++),
				streamerId: String(nextId++),
				streamerName: streamer,
				revoked: false,
			});
			return HttpResponse.json({ twitch: state.twitch });
		}),
		http.patch(`${path}/twitch/:channel/:subscription`, async ({ params, request }) => {
			const state = states.get(String(params.guildId));
			const row = state?.twitch.find(
				(entry) =>
					entry.channelId === params.channel &&
					entry.subscriptionId === params.subscription,
			);
			if (!state || !row) return dashboardNotFound();
			const parsed = safeParse(SocialEditBodySchema, await request.json());
			if (!parsed.success) return dashboardInvalid();
			Object.assign(row, parsed.output);
			return HttpResponse.json({ twitch: state.twitch });
		}),
		http.delete(`${path}/twitch/:channel/:subscription`, ({ params }) => {
			const state = states.get(String(params.guildId));
			if (!state) return dashboardNotFound();
			state.twitch = state.twitch.filter(
				(entry) =>
					entry.channelId !== params.channel ||
					entry.subscriptionId !== params.subscription,
			);
			return HttpResponse.json({ twitch: state.twitch });
		}),
	];
}
