import type {
	AntiNukeCategory,
	AntiNukePolicyData,
	AntiNukePolicyView,
} from "#shared/utils/anti-nuke";
import type { MaybeRefOrGetter } from "vue";
import { antiNukeErrors } from "#shared/errors";

/** What a write the server refused says, as a word the page has copy for. */
export type AntiNukePolicyErrorCode =
	| "notTrusted"
	| "ownerOnly"
	| "unknown"
	| "invalid"
	| "generic";

export type AntiNukePolicyResult<Value = void> =
	| { ok: true; value: Value }
	| { ok: false; code: AntiNukePolicyErrorCode };

function readErrorCode(error: unknown): AntiNukePolicyErrorCode {
	// An evlog error puts its code in the body, h3's own in its `data`.
	const body = (error as { data?: { code?: unknown; data?: { code?: unknown } } } | null)?.data;
	switch (body?.code ?? body?.data?.code) {
		case antiNukeErrors.NOT_TRUSTED.code:
			return "notTrusted";
		case antiNukeErrors.OWNER_ONLY.code:
			return "ownerOnly";
		case antiNukeErrors.UNKNOWN_POLICY.code:
			return "unknown";
		case "invalid":
			return "invalid";
		default:
			return "generic";
	}
}

/**
 * The policy of every category of the open server's Anti-Nuke, and the calls
 * that change one. Like the auto-moderation rules they are rows of their own,
 * not keys of `GuildData`: each call writes at once, reports whether it went
 * through, and patches the list with what the server answered.
 */
export function useAntiNukePolicies(guildId: MaybeRefOrGetter<string | null | undefined>) {
	const id = computed(() => toValue(guildId) ?? null);
	const base = computed(() => `/api/guilds/${id.value}/antinuke/policies`);

	const asyncData = usePersistedAsyncData(
		() => `guild:${id.value ?? "none"}:antinuke:policies`,
		() =>
			id.value
				? $fetch<AntiNukePolicyView[]>(base.value)
				: Promise.resolve<AntiNukePolicyView[]>([]),
		{
			default: (): AntiNukePolicyView[] => [],
			watch: [id],
		},
	);

	const policies = computed<AntiNukePolicyView[]>(() => asyncData.data.value ?? []);

	async function run<Value>(request: () => Promise<Value>): Promise<AntiNukePolicyResult<Value>> {
		try {
			return { ok: true, value: await request() };
		} catch (error) {
			return { code: readErrorCode(error), ok: false };
		}
	}

	/** Patches the list, unless the admin opened another server meanwhile. */
	function patch(requestGuildId: string | null, next: AntiNukePolicyView) {
		if (id.value !== requestGuildId) return;
		void rereadAfterWrite(
			asyncData,
			policies.value.map((policy) => (policy.category === next.category ? next : policy)),
			() => id.value === requestGuildId,
		);
	}

	/** Sets the policy of a category. */
	async function save(
		category: AntiNukeCategory,
		body: AntiNukePolicyData,
	): Promise<AntiNukePolicyResult<AntiNukePolicyView>> {
		const requestGuildId = id.value;
		const result = await run(() =>
			$fetch<AntiNukePolicyView>(`${base.value}/${category}`, { body, method: "PUT" }),
		);
		if (result.ok) patch(requestGuildId, result.value);
		return result;
	}

	/** Puts the default of the bot back for a category. */
	async function restore(
		category: AntiNukeCategory,
	): Promise<AntiNukePolicyResult<AntiNukePolicyView>> {
		const requestGuildId = id.value;
		const result = await run(() =>
			$fetch<AntiNukePolicyView>(`${base.value}/${category}`, { method: "DELETE" }),
		);
		// A category that already has the default is as restored.
		if (result.ok) patch(requestGuildId, result.value);
		else if (result.code === "unknown") void asyncData.refresh();
		return result;
	}

	return {
		error: asyncData.error,
		policies,
		refresh: asyncData.refresh,
		restore,
		save,
		status: asyncData.status,
	};
}
