import type { BuildInfo } from "#shared/types/env";
import { DashboardBuildInfo } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("DashboardBuildInfo", () => {
	let testBuild: BuildInfo;

	beforeEach(() => {
		testBuild = { ...useAppConfig().buildInfo! };
	});

	afterEach(() => {
		Object.assign(useAppConfig().buildInfo!, testBuild);
	});

	function setBuild(changes: Partial<BuildInfo>) {
		Object.assign(useAppConfig().buildInfo!, changes);
	}

	it("shows the version and the short commit, linking the commit on GitHub", async () => {
		const wrapper = await mountSuspended(DashboardBuildInfo);

		// The test build: version 0.0.0 on the dev environment, commit 704987b.
		expect(wrapper.text()).toContain("v0.0.0");
		const commit = wrapper.find('a[href*="/commit/"]');
		expect(commit.text()).toContain("704987b");
		expect(commit.attributes("href")).toBe(
			"https://github.com/wolfstar-project/wolfstar.rocks/commit/704987bba88909f3782d792c224bde989569acb9",
		);
		// Only a release links its version: a dev build has no tag.
		expect(wrapper.find('a[href*="/releases/"]').exists()).toBe(false);
	});

	it("links a release's version to its tag", async () => {
		setBuild({ env: "release", version: "0.19.3" });
		const wrapper = await mountSuspended(DashboardBuildInfo);

		const release = wrapper.find('a[href*="/releases/"]');
		expect(release.text()).toContain("v0.19.3");
		expect(release.attributes("href")).toBe(
			"https://github.com/wolfstar-project/wolfstar.rocks/releases/tag/v0.19.3",
		);
	});

	it("shows only the version when the build has no commit", async () => {
		setBuild({ commit: "unknown", shortCommit: "unknown" });
		const wrapper = await mountSuspended(DashboardBuildInfo);

		expect(wrapper.text()).toContain("v0.0.0");
		expect(wrapper.text()).not.toContain("unknown");
		expect(wrapper.find('a[href*="/commit/"]').exists()).toBe(false);
	});
});
