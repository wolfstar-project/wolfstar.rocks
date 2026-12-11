import type { AuthSession, AuthUser } from "#nuxt-better-auth";
import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { beforeEach, vi } from "vitest";

// `mockNuxtImport()` is hoisted above this module's code, so its factory reads
// the signed-in account from this hoisted holder, which `mockAuth()` fills.
const signedIn = vi.hoisted(() => ({
	session: null as AuthSession | null,
	user: null as AuthUser | null,
}));

mockNuxtImport("useUserSession", () => () => ({
	user: ref(signedIn.user),
	session: ref(signedIn.session),
	loggedIn: computed(() => !!signedIn.user),
	ready: computed(() => true),
	signOut: vi.fn(),
	waitForSession: vi.fn().mockResolvedValue(undefined),
	fetchSession: vi.fn().mockResolvedValue(undefined),
	updateUser: vi.fn().mockResolvedValue(undefined),
}));

/**
 * Mock authentication for Nuxt tests.
 * @see https://better-auth.nuxt.dev/guides/testing
 */
export function mockAuth(user: Partial<AuthUser> | null = null) {
	const resolvedUser: AuthUser | null = user
		? {
				id: "test-user",
				email: "test@example.com",
				emailVerified: true,
				name: "Test",
				createdAt: new Date(0),
				updatedAt: new Date(0),
				...user,
			}
		: null;

	signedIn.user = resolvedUser;
	signedIn.session = resolvedUser
		? {
				id: "test-session",
				createdAt: new Date(0),
				updatedAt: new Date(0),
				userId: resolvedUser.id,
				expiresAt: new Date(Date.now() + 60_000),
				token: "test-token",
			}
		: null;

	beforeEach(() => {
		// The authorization-resolver plugin may have run before the mock, with
		// the real (empty) session: override the method on the provided object;
		// otherwise provide the mock ourselves.
		const app = useNuxtApp();
		if (app.$authorization) {
			app.$authorization.resolveClientUser = () => resolvedUser;
		} else {
			app.provide("authorization", {
				resolveClientUser: () => resolvedUser,
			});
		}
	});
}
