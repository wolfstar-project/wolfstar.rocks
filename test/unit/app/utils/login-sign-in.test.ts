import { describe, expect, it } from "vitest";
import { loginSignInOptions } from "~/utils/login-sign-in";

describe("loginSignInOptions", () => {
	it("starts silent for a redirect from a protected page", () => {
		expect(loginSignInOptions("/app")).toEqual({
			provider: "discord",
			callbackURL: "/oauth/callback?next=%2Fapp",
			errorCallbackURL: "/oauth/login?next=%2Fapp&prompt=consent",
			additionalParams: { prompt: "none" },
		});
	});

	it("sends the refusal of the silent attempt back to the login with the consent prompt", () => {
		const { errorCallbackURL } = loginSignInOptions("/app/appeal/123456789012345678");
		const url = new URL(errorCallbackURL, "https://wolfstar.rocks");

		expect(url.pathname).toBe("/oauth/login");
		expect(url.searchParams.get("next")).toBe("/app/appeal/123456789012345678");
		expect(url.searchParams.get("prompt")).toBe("consent");
	});

	it("asks for consent on the second attempt and reports its errors on the callback page", () => {
		const options = loginSignInOptions("/app", "consent");

		expect(options.additionalParams).toBeUndefined();
		expect(options.errorCallbackURL).toBe("/oauth/callback");
		expect(options.callbackURL).toBe("/oauth/callback?next=%2Fapp");
	});

	it("asks for consent from the start when the login has no destination", () => {
		const options = loginSignInOptions(null);

		expect(options).toEqual({
			provider: "discord",
			callbackURL: "/oauth/callback?next=%2Fapp",
			errorCallbackURL: "/oauth/callback",
		});
		expect(loginSignInOptions(null, "none").additionalParams).toBeUndefined();
	});

	it("treats any other prompt as the silent attempt", () => {
		expect(loginSignInOptions("/app", "none").additionalParams).toEqual({ prompt: "none" });
		expect(loginSignInOptions("/app", null).additionalParams).toEqual({ prompt: "none" });
	});
});
