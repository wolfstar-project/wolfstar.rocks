<template>
	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.verification.trust_check.form_aria')"
		@error="onError"
	>
		<section class="console-card" :aria-labelledby="headingId">
			<div class="jg-heading">
				<h2 :id="headingId">{{ ts("guild_settings.verification.trust_check.title") }}</h2>
				<span class="jg-heading-rule" aria-hidden="true"></span>
			</div>

			<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
				{{ ts("guild_settings.verification.trust_check.help") }}
			</p>

			<div class="jg-link">
				<UIcon
					name="ic:round-link"
					class="size-4.5 shrink-0 text-muted"
					aria-hidden="true"
				/>
				<a
					:href="link.href"
					class="min-w-0 flex-[1_1_12.5rem] font-mono text-[0.8125rem] break-all text-toned hover:underline"
					target="_blank"
					rel="noopener"
				>
					{{ link.label }}
				</a>
				<div class="flex flex-wrap gap-2">
					<ManaButton variant="secondary" size="sm" @click="copyLink">
						{{ ts("guild_settings.verification.trust_check.copy_link") }}
					</ManaButton>
				</div>
			</div>
			<div class="mt-4.5">
				<p :id="trustLabelId" class="mb-1.5 text-sm font-medium">
					{{ ts("guild_settings.verification.trust_check.minimum_trust") }}
				</p>
				<ManaRadioGroup
					:model-value="String(state.verificationMinimumTrust)"
					:items="trustItems"
					variant="card"
					orientation="horizontal"
					:aria-labelledby="trustLabelId"
					items-class="grid gap-2.5 @xl:grid-cols-3"
					@update:model-value="setTrust"
				/>
				<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
					{{ ts("guild_settings.verification.trust_check.trust_scale") }}
				</p>
			</div>

			<h3 class="mt-4.5 text-[0.8125rem] font-semibold text-muted">
				{{ ts("guild_settings.verification.trust_check.checks_title") }}
			</h3>
			<div class="mt-1">
				<GuildSettingsToggleRow
					v-model="state.verificationCaptcha"
					name="verificationCaptcha"
					:title="ts('guild_settings.verification.trust_check.captcha')"
					:description="ts('guild_settings.verification.trust_check.captcha_help')"
				/>
				<GuildSettingsToggleRow
					v-model="state.verificationConnections"
					name="verificationConnections"
					:title="ts('guild_settings.verification.trust_check.connections')"
					:description="ts('guild_settings.verification.trust_check.connections_help')"
				/>
				<GuildSettingsToggleRow
					v-model="state.verificationSharedBans"
					name="verificationSharedBans"
					:title="ts('guild_settings.verification.trust_check.shared_bans')"
					:description="ts('guild_settings.verification.trust_check.shared_bans_help')"
				/>
			</div>
			<p class="mt-2.5 flex items-start gap-2 text-[0.8125rem] leading-normal text-muted">
				<UIcon
					name="ic:round-info"
					class="mt-0.5 size-4 shrink-0 text-primary"
					aria-hidden="true"
				/>
				<i18n-t keypath="guild_settings.verification.trust_check.note" tag="span">
					<template #command><code class="font-mono">/verify</code></template>
				</i18n-t>
			</p>
		</section>
	</GuildSettingsForm>
</template>

<script setup lang="ts">
/**
 * What the verification page checks of the members on the `Trust` stage, and
 * the link of the page; staged with the save bar.
 */
const { ts } = useI18n();
const { guildData } = useGuildData();
const { copy } = useClipboard();
const config = useRuntimeConfig();

const headingId = useId();
const trustLabelId = useId();

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	toggles: ["verificationCaptcha", "verificationConnections", "verificationSharedBans"],
	numbers: ["verificationMinimumTrust"],
});

const link = computed(() => {
	const siteUrl = config.public.siteUrl || (import.meta.client ? window.location.origin : "");
	return verificationVerifyLink(siteUrl, guildData.value?.id ?? "");
});

function copyLink() {
	void copy(link.value.href, {
		color: "success",
		description: ts("guild_settings.verification.trust_check.copied_description"),
		icon: "heroicons:check",
		title: ts("guild_settings.verification.trust_check.copied_title"),
	});
}

const trustItems = computed(() =>
	VerificationMinimumTrustLevels.map((level) => ({
		description: ts(VERIFICATION_MINIMUM_TRUST_HELP_KEYS[level]),
		label: ts(VERIFICATION_TRUST_KEYS[level]),
		value: String(level),
	})),
);

function setTrust(next: unknown) {
	const level = Number(next);
	if (level === 1 || level === 2 || level === 3) state.verificationMinimumTrust = level;
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.jg-heading {
	@apply flex items-center gap-3;
}

.jg-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.jg-heading-rule {
	@apply h-px flex-1;
	background-color: var(--console-border);
}

.jg-link {
	@apply mt-3.5 flex flex-wrap items-center gap-2.5 rounded-[10px] px-3 py-2.5;
	background-color: var(--console-rail, var(--ink-800));
	border: 1px solid var(--home-border-subtle);
}
</style>
