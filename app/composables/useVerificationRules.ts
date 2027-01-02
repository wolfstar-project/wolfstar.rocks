import type { MaybeRefOrGetter } from "vue";

/** What the rule routes answer with when they refuse a request. */
export type VerificationRuleErrorCode =
	| VerificationRuleProblem
	| "limit"
	| "nameTaken"
	| "unknown"
	| "invalid"
	| "generic";

export type VerificationRuleResult<Value = void> =
	| { ok: true; value: Value }
	| { ok: false; code: VerificationRuleErrorCode };

const KNOWN_ERROR_CODES = new Set<string>([
	"limit",
	"nameTaken",
	"unknown",
	"invalid",
	"name",
	"conditions",
	"accountAge",
	"nameContains",
	"actions",
	"hardActionConflict",
	"noFlaggedStage",
]);

function readErrorCode(error: unknown): VerificationRuleErrorCode {
	const code = readVerificationRouteCode(error);
	return code !== null && KNOWN_ERROR_CODES.has(code)
		? (code as VerificationRuleErrorCode)
		: "generic";
}

/**
 * The verification rules of a guild, and the calls that change them.
 *
 * Rules are rows of their own rather than keys of `GuildData`, so they do not
 * go through the staged-changes bar: each call writes at once and reports
 * whether it went through, and the list is patched with what the server
 * answered instead of being fetched again, as the auto-moderation rules are.
 */
export function useVerificationRules(guildId: MaybeRefOrGetter<string | null | undefined>) {
	const id = computed(() => toValue(guildId) ?? null);
	const base = computed(() => `/api/guilds/${id.value}/verification/rules`);

	const asyncData = usePersistedAsyncData(
		() => `guild:${id.value ?? "none"}:verification:rules`,
		async (): Promise<VerificationRule[]> => {
			if (!id.value) return [];
			const response = await $fetch<VerificationRulesResponse>(base.value);
			return response.rules;
		},
		{
			default: (): VerificationRule[] => [],
			watch: [id],
		},
	);

	const rules = computed(() => asyncData.data.value ?? []);

	async function run<Value>(
		request: () => Promise<Value>,
	): Promise<VerificationRuleResult<Value>> {
		try {
			return { ok: true, value: await request() };
		} catch (error) {
			return { ok: false, code: readErrorCode(error) };
		}
	}

	/**
	 * Patches the list with a write's answer, unless another guild was opened
	 * while the request was in flight: the answer would land in its list.
	 */
	function patchRules(
		requestGuildId: string | null,
		patch: (current: VerificationRule[]) => VerificationRule[],
	) {
		if (id.value === requestGuildId) {
			void rereadAfterWrite(asyncData, patch(rules.value), () => id.value === requestGuildId);
		}
	}

	async function createRule(body: VerificationRuleInput) {
		const requestGuildId = id.value;
		const result = await run(() =>
			$fetch<VerificationRule>(base.value, { body, method: "POST" }),
		);
		if (result.ok) {
			patchRules(requestGuildId, (current) => [...current, result.value]);
		}
		return result;
	}

	async function updateRule(ruleId: string, body: Partial<VerificationRuleInput>) {
		const requestGuildId = id.value;
		const result = await run(() =>
			$fetch<VerificationRule>(`${base.value}/${ruleId}`, { body, method: "PATCH" }),
		);
		if (result.ok) {
			patchRules(requestGuildId, (current) =>
				current.map((rule) => (rule.id === ruleId ? result.value : rule)),
			);
		}
		return result;
	}

	async function deleteRule(ruleId: string): Promise<VerificationRuleResult> {
		const requestGuildId = id.value;
		const result = await run(() =>
			$fetch<null>(`${base.value}/${ruleId}`, { method: "DELETE" }),
		);
		// A rule that is already gone is as deleted as one this call removed.
		if (result.ok || result.code === "unknown") {
			patchRules(requestGuildId, (current) => current.filter((rule) => rule.id !== ruleId));
			return { ok: true, value: undefined };
		}
		return result;
	}

	return {
		createRule,
		deleteRule,
		error: asyncData.error,
		refresh: asyncData.refresh,
		rules,
		status: asyncData.status,
		updateRule,
	};
}
