import { describe, expect, it } from "vitest";
import { resolveTolgeeApiKey } from "../../../scripts/utils/tolgee-auth";

const apiUrl = "https://app.tolgee.io";
const PROJECT_ID = 33_768;
const authFile = JSON.stringify({
	"app.tolgee.io": {
		user: { token: "tgpat_login" },
		projects: { "33768": { token: "tgpak_project" } },
	},
});

describe("resolveTolgeeApiKey", () => {
	it("prefers TOLGEE_API_KEY", () => {
		expect(
			resolveTolgeeApiKey({ apiUrl, projectId: PROJECT_ID, envKey: "tgpat_env", authFile }),
		).toBe("tgpat_env");
	});

	it("falls back to the token of tolgee login", () => {
		expect(resolveTolgeeApiKey({ apiUrl, projectId: PROJECT_ID, authFile })).toBe(
			"tgpat_login",
		);
	});

	it("uses the project token when the login has no user token", () => {
		const projectOnly = JSON.stringify({
			"app.tolgee.io": { projects: { "33768": { token: "tgpak_project" } } },
		});

		expect(resolveTolgeeApiKey({ apiUrl, projectId: PROJECT_ID, authFile: projectOnly })).toBe(
			"tgpak_project",
		);
	});

	it("reads the entry of a self-hosted host", () => {
		const selfHosted = JSON.stringify({
			"tolgee.example.com": { user: { token: "tgpat_self" } },
		});

		expect(
			resolveTolgeeApiKey({
				apiUrl: "https://tolgee.example.com/",
				projectId: 1,
				authFile: selfHosted,
			}),
		).toBe("tgpat_self");
	});

	it("returns nothing when there is no key and no login", () => {
		expect(resolveTolgeeApiKey({ apiUrl, projectId: PROJECT_ID })).toBeUndefined();
		expect(
			resolveTolgeeApiKey({ apiUrl, projectId: PROJECT_ID, authFile: "not json" }),
		).toBeUndefined();
	});
});
