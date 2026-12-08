import type { OnboardingState } from "#shared/utils/onboarding";
import {
	OnboardingStageCreateBodySchema,
	OnboardingStagePatchBodySchema,
	OnboardingStageOrderBodySchema,
	OnboardingSettingsBodySchema,
	OnboardingMessageBodySchema,
	OnboardingRevisionQuerySchema,
} from "#shared/schemas/onboarding";
import { http, HttpResponse } from "msw/http";
import { safeParse } from "valibot";
import { dashboardInvalid, dashboardNotFound } from "./dashboard-resources";
import { readDashboardBody } from "./dashboard-rules";

export function createDashboardOnboardingHandlers(guildIds: string[]) {
	const states = new Map(
		guildIds.map((id): [string, OnboardingState] => [
			id,
			{
				revision: 0,
				enabled: false,
				logChannelId: null,
				messageChannelId: null,
				stages: [],
				week: { passed: 0, failed: 0, waiting: 0 },
				weekByStage: {},
				blockers: [],
				captchaAvailable: false,
			},
		]),
	);
	let nextId = 1;
	const path = "*/api/guilds/:guildId/onboarding";
	return [
		http.get(path, ({ params }) => {
			const state = states.get(String(params.guildId));
			return state ? HttpResponse.json(state) : dashboardNotFound();
		}),
		...[
			{ method: http.post, suffix: "/stages" },
			{ method: http.patch, suffix: "/stages/:stage" },
			{ method: http.delete, suffix: "/stages/:stage" },
			{ method: http.put, suffix: "/stages/order" },
			{ method: http.patch, suffix: "" },
			{ method: http.put, suffix: "/message" },
		].map(({ method, suffix }) =>
			method(`${path}${suffix}`, async ({ params, request }) => {
				const state = states.get(String(params.guildId));
				if (!state) return dashboardNotFound();
				const query =
					request.method === "DELETE"
						? safeParse(OnboardingRevisionQuerySchema, {
								revision: new URL(request.url).searchParams.get("revision"),
							})
						: null;
				if (query && !query.success) return dashboardInvalid();
				const body = query?.success
					? query.output
					: readDashboardBody(await request.json());
				if (!body) return dashboardInvalid();
				if (body.revision !== state.revision)
					return HttpResponse.json({ data: { code: "conflict" } }, { status: 409 });
				if (request.method === "DELETE") {
					state.stages = state.stages.filter(({ id }) => id !== params.stage);
				} else if (suffix === "/stages") {
					const parsed = safeParse(OnboardingStageCreateBodySchema, body);
					if (!parsed.success) return dashboardInvalid();
					state.stages.push({
						...parsed.output.stage,
						id: String(nextId++),
						position: state.stages.length,
						createdAt: 1769076427000,
					});
				} else if (suffix === "/stages/:stage") {
					const parsed = safeParse(OnboardingStagePatchBodySchema, body);
					const stage = state.stages.find(({ id }) => id === params.stage);
					if (!stage) return dashboardNotFound();
					if (!parsed.success) return dashboardInvalid();
					Object.assign(stage, parsed.output.stage);
				} else if (suffix === "/stages/order") {
					const parsed = safeParse(OnboardingStageOrderBodySchema, body);
					if (!parsed.success) return dashboardInvalid();
					const stages = parsed.output.order.flatMap((id, position) => {
						const stage = state.stages.find((entry) => entry.id === id);
						return stage ? [{ ...stage, position }] : [];
					});
					if (stages.length !== state.stages.length) return dashboardInvalid();
					state.stages = stages;
				} else if (suffix === "/message") {
					const parsed = safeParse(OnboardingMessageBodySchema, body);
					if (!parsed.success) return dashboardInvalid();
					state.messageChannelId = parsed.output.channelId;
				} else {
					const parsed = safeParse(OnboardingSettingsBodySchema, body);
					if (!parsed.success) return dashboardInvalid();
					state.logChannelId = parsed.output.logChannelId;
				}
				state.revision++;
				return HttpResponse.json(state);
			}),
		),
	];
}
