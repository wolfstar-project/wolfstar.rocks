import { http, HttpResponse } from "msw/http";
import { mockCommands, mockGuild, mockGuildList, mockUser } from "./fixtures";

// Keep dictionaries lazy so a preview loads only the languages it uses.
const localeBundles = import.meta.glob<Record<string, unknown>>(
	"../../../i18n/.locales-build/*.json",
	{
		import: "default",
	},
);

export const handlers = [
	// Standalone Storybook has no Nitro locale route. All WolfStar messages are
	// global, so serve the generated dictionary for any story route and language.
	http.get("*/_locales/:page/:locale/data.json", async ({ params }) => {
		const load = localeBundles[`../../../i18n/.locales-build/${params.locale}.json`];
		if (!load) return new HttpResponse(null, { status: 404 });
		return HttpResponse.json(await load());
	}),

	// Chromatic and standalone Storybook serve the original files, but run no Nitro
	// image proxy. Serve any `/_ipx/<modifiers>/<path>` from `/<path>` instead.
	http.get(/\/_ipx\/[^/]+\/(?!https?(?::|%3A))(.+)$/, ({ request }) => {
		const target = new URL(request.url);
		// Set the pathname on the request's own URL so a path that starts with `/`
		// can never turn into another host.
		target.pathname = `/${target.pathname.replace(/^\/_ipx\/[^/]+\/+/, "")}`;
		target.search = "";
		return fetch(target);
	}),

	// Better Auth fetches its own session on startup. A null result keeps the
	// preview anonymous; dashboard stories seed their own guild state.
	http.get(/\/api\/auth\/get-session$/, () => HttpResponse.json(null)),

	http.get("/api/auth/session", () =>
		HttpResponse.json({
			user: mockUser,
		}),
	),

	http.get("/api/users", () =>
		HttpResponse.json({
			user: mockUser,
			guilds: mockGuildList,
			transformedGuilds: mockGuildList,
		}),
	),

	http.get("/api/guilds", () => HttpResponse.json(mockGuildList)),

	// The dashboard layout fetches the single guild to hydrate guild state.
	http.get("/api/guilds/:guildId", () => HttpResponse.json(mockGuild)),

	// The dashboard activity feed (General.vue) requests the guild audit log.
	http.get("/api/guilds/:guildId/logs", () => HttpResponse.json({ entries: [], total: 0 })),

	http.get("/api/guilds/:guildId/settings", () =>
		HttpResponse.json({
			id: "123456789012345678",
			language: "en-US",
		}),
	),

	// External WolfStar bot API — proxied through createApiComposable("/commands")
	http.get(/\/commands$/, () => HttpResponse.json(mockCommands)),

	// External WolfStar bot API, proxied through createApiComposable("/languages").
	// The dashboard manage page requests this on mount for the default section.
	http.get(/\/languages$/, () => HttpResponse.json(["en-US", "es-ES", "fr-FR"])),
];
