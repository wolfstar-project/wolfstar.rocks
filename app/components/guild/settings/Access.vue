<template>
	<DashboardPageHeader
		:title="ts('guild_settings.access.title')"
		:description="ts('guild_settings.access.subtitle')"
	/>

	<UAlert
		color="neutral"
		variant="subtle"
		icon="ic:round-info"
		:title="ts('guild_settings.access.default_title')"
		:description="defaultDescription"
	/>

	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.access.form_aria')"
		@error="onError"
	>
		<div class="flex flex-col gap-5">
			<section class="console-card space-y-5" :aria-labelledby="rolesHeadingId">
				<div>
					<h2 :id="rolesHeadingId" class="text-base font-bold">
						{{ ts("guild_settings.access.roles_title") }}
					</h2>
					<p class="mt-0.5 text-[0.8125rem] text-muted">
						{{ ts("guild_settings.access.roles_order") }}
					</p>
				</div>
				<SelectRoles
					:model-value="roles.allow"
					layout="chips"
					everyone
					:label="ts('guild_settings.access.roles_allowed')"
					:tooltip-title="ts('guild_settings.access.allow_note')"
					:guild="guildData"
					@update:model-value="setRoles('allow', $event)"
				/>
				<SelectRoles
					:model-value="roles.deny"
					layout="chips"
					everyone
					:label="ts('guild_settings.access.roles_denied')"
					:tooltip-title="ts('guild_settings.access.deny_note')"
					:guild="guildData"
					@update:model-value="setRoles('deny', $event)"
				/>
			</section>

			<section class="console-card space-y-5" :aria-labelledby="membersHeadingId">
				<div>
					<h2 :id="membersHeadingId" class="text-base font-bold">
						{{ ts("guild_settings.access.members_title") }}
					</h2>
					<p class="mt-0.5 text-[0.8125rem] text-muted">
						{{ ts("guild_settings.access.members_order") }}
					</p>
				</div>
				<GuildMemberPicker
					v-if="activeGuildId"
					:ids="users.allow"
					:guild-id="activeGuildId"
					:label="ts('guild_settings.access.members_allowed')"
					:description="ts('guild_settings.access.allow_note')"
					@update:ids="setUsers('allow', $event)"
				/>
				<GuildMemberPicker
					v-if="activeGuildId"
					:ids="users.deny"
					:guild-id="activeGuildId"
					:label="ts('guild_settings.access.members_denied')"
					:description="ts('guild_settings.access.deny_note')"
					@update:ids="setUsers('deny', $event)"
				/>
			</section>

			<section
				v-if="legacy.length > 0"
				class="console-card space-y-4"
				:aria-labelledby="legacyHeadingId"
			>
				<div>
					<h2 :id="legacyHeadingId" class="text-base font-bold">
						{{ ts("guild_settings.access.legacy_title") }}
					</h2>
					<p class="mt-0.5 text-[0.8125rem] text-muted">
						{{ ts("guild_settings.access.legacy_subtitle") }}
					</p>
				</div>

				<ul class="divide-y divide-(--home-border-subtle)">
					<li
						v-for="node in legacy"
						:key="`${node.column}:${node.entry.id}`"
						class="flex flex-wrap items-center gap-3 py-3"
						:data-legacy="node.entry.id"
					>
						<div class="min-w-0 flex-1">
							<p :id="legacyNameId(node)" class="text-sm font-semibold">
								{{ node.name }}
							</p>
							<p class="flex flex-wrap gap-x-4 text-xs text-muted">
								<span>
									{{ ts("guild_settings.access.legacy_allow") }}
									<span class="font-mono">{{
										node.entry.allow.join(", ") || "—"
									}}</span>
								</span>
								<span>
									{{ ts("guild_settings.access.legacy_deny") }}
									<span class="font-mono">{{
										node.entry.deny.join(", ") || "—"
									}}</span>
								</span>
							</p>
							<p
								v-if="node.classification.kind === 'importable'"
								class="mt-1 text-[0.8125rem]"
							>
								{{
									ts(
										node.classification.access === "allow"
											? "guild_settings.access.legacy_becomes_allow"
											: "guild_settings.access.legacy_becomes_deny",
									)
								}}
								<template v-if="node.classification.access === 'allow'">
									{{ ts("guild_settings.access.allow_note") }}
								</template>
								<template v-if="node.classification.dropped.length > 0">
									{{
										ts("guild_settings.access.legacy_drops", {
											commands: node.classification.dropped.join(", "),
										})
									}}
								</template>
							</p>
							<p v-else class="mt-1 text-[0.8125rem] text-muted">
								{{ ts("guild_settings.access.legacy_not_convertible") }}
							</p>
						</div>
						<ManaButton
							variant="secondary"
							v-if="node.classification.kind === 'importable'"
							size="sm"
							:data-import="node.entry.id"
							:aria-describedby="legacyNameId(node)"
							@click="importNode(node.column, node.entry.id)"
						>
							{{ ts("guild_settings.access.legacy_import") }}
						</ManaButton>
					</li>
				</ul>

				<div class="flex flex-wrap gap-2">
					<ManaButton
						variant="secondary"
						v-if="hasImportableDeny"
						size="sm"
						data-import-all
						@click="importAll"
						icon="ic:round-done-all"
					>
						{{ ts("guild_settings.access.legacy_import_all") }}
					</ManaButton>
					<ManaButton
						variant="secondary"
						size="sm"
						@click="downloadLegacy"
						icon="ic:round-download"
					>
						{{ ts("guild_settings.access.legacy_download") }}
					</ManaButton>
					<ManaButton
						variant="critical-secondary"
						v-if="isOwner"
						size="sm"
						@click="removeOpen = true"
						icon="ic:round-delete-outline"
					>
						{{ ts("guild_settings.access.legacy_remove") }}
					</ManaButton>
				</div>
			</section>
		</div>
	</GuildSettingsForm>

	<ManaModal
		v-model:open="removeOpen"
		:title="ts('guild_settings.access.legacy_remove_title')"
		:subtitle="ts('guild_settings.access.legacy_remove_description')"
	>
		<template #default>
			<UFormField :label="ts('guild_settings.access.legacy_remove_confirm_label')">
				<ManaTextInput v-model="removeConfirm" autocomplete="off" />
			</UFormField>
		</template>
		<template #footer>
			<div class="flex w-full justify-end gap-2">
				<ManaButton variant="secondary" @click="removeOpen = false">
					{{ ts("guild_settings.access.legacy_remove_cancel") }}
				</ManaButton>
				<ManaButton
					variant="critical-primary"
					:loading="removing"
					:disabled="removeConfirm !== 'REMOVE'"
					@click="removeLegacy"
				>
					{{ ts("guild_settings.access.legacy_remove_submit") }}
				</ManaButton>
			</div>
		</template>
	</ManaModal>
</template>

<script setup lang="ts">
import type { GuildData } from "#server/database";
import type {
	LegacyClassification,
	LegacyPermissionNode,
	PermissionEntry,
} from "#shared/utils/dashboard-access";
import type { FormErrorEvent } from "@nuxt/ui";
import { array, looseObject, object, string } from "valibot";

type Column = "permissionsRoles" | "permissionsUsers";
type FormState = Pick<GuildData, Column>;

const { ts } = useI18n();
const toast = useToast();
const { activeGuildId } = useActiveGuild();
const { guildData } = useGuildData();
const { guildSettings, originalGuildSettings, setGuildSettings } = useGuildSettings();
const { guildSettingsChanges, mergeGuildSettings } = useGuildSettingsChanges();
const { discordUser } = useDiscordAccount();

const rolesHeadingId = useId();
const membersHeadingId = useId();
const legacyHeadingId = useId();
const legacyNameId = (node: { column: string; entry: { id: string } }) =>
	`${legacyHeadingId}-${node.column}-${node.entry.id}`;

const entrySchema = looseObject({ id: string() });
const schema = object({
	permissionsRoles: array(entrySchema),
	permissionsUsers: array(entrySchema),
});

// Plain copies: the form snapshots its state with `structuredClone`, which
// refuses the reactive proxies the settings hand out.
function plain(entries: readonly PermissionEntry[]): FormState[Column] {
	return entries.map((entry) =>
		isAccessEntry(entry)
			? createAccessEntry(entry.id, entry.dashboard)
			: { id: entry.id, allow: [...entry.allow], deny: [...entry.deny] },
	) as FormState[Column];
}

function readState(): FormState {
	return {
		permissionsRoles: plain(guildSettings.value?.permissionsRoles ?? []),
		permissionsUsers: plain(guildSettings.value?.permissionsUsers ?? []),
	};
}

const state = reactive(readState()) as FormState;

// As in `useSettingsForm`: only a column whose value differs is written back,
// synchronously, so the form's baseline and the state never drift apart.
watch(
	guildSettings,
	() => {
		const next = readState();
		for (const column of ["permissionsRoles", "permissionsUsers"] as const) {
			if (!isDeepEqual(state[column], next[column])) state[column] = next[column];
		}
	},
	{ deep: true, flush: "sync" },
);

function mapToGuildData(formState: FormState): Partial<GuildData> {
	return {
		permissionsRoles: formState.permissionsRoles,
		permissionsUsers: formState.permissionsUsers,
	};
}

const roles = computed(() => splitAccess(state.permissionsRoles));
const users = computed(() => splitAccess(state.permissionsUsers));

function setColumn(column: Column, list: "allow" | "deny", ids: string[]) {
	const current = splitAccess(state[column]);
	const other = list === "allow" ? "deny" : "allow";
	// An id moved to this list leaves the other one.
	const next = {
		...current,
		[list]: ids,
		[other]: current[other].filter((id) => !ids.includes(id)),
	};
	state[column] = plain(joinAccess(next.allow, next.deny, state[column]));
}

const setRoles = (list: "allow" | "deny", ids: string[]) =>
	setColumn("permissionsRoles", list, ids);
const setUsers = (list: "allow" | "deny", ids: string[]) =>
	setColumn("permissionsUsers", list, ids);

const defaultDescription = computed(() => {
	const admins = guildSettings.value?.rolesAdmin ?? [];
	if (admins.length === 0) return ts("guild_settings.access.default_permissions");
	const names = admins.map(
		(id) => guildData.value?.roles.find((role) => role.id === id)?.name ?? id,
	);
	return ts("guild_settings.access.default_roles", { roles: names.join(", ") });
});

interface LegacyRow {
	column: Column;
	entry: LegacyPermissionNode;
	name: string;
	classification: LegacyClassification;
}

function legacyName(column: Column, id: string): string {
	if (column === "permissionsRoles") {
		return guildData.value?.roles.find((role) => role.id === id)?.name ?? id;
	}
	return ts("guild_settings.access.legacy_member", { id });
}

const legacy = computed<LegacyRow[]>(() =>
	(["permissionsRoles", "permissionsUsers"] as const).flatMap((column) =>
		(state[column] as readonly PermissionEntry[])
			.filter((entry): entry is LegacyPermissionNode => !isAccessEntry(entry))
			.map((entry) => ({
				column,
				entry,
				name: legacyName(column, entry.id),
				classification: classifyLegacyNode(entry),
			})),
	),
);

// An allow node never let anyone in without Manage Server; imported, it does.
// So only denies are imported in bulk, and each allow takes a click of its own.
const isImportableDeny = (node: LegacyRow) =>
	node.classification.kind === "importable" && node.classification.access === "deny";

const hasImportableDeny = computed(() => legacy.value.some(isImportableDeny));

function importNode(column: Column, id: string) {
	state[column] = plain(importLegacy(state[column], id));
}

function importAll() {
	for (const node of legacy.value) {
		if (isImportableDeny(node)) importNode(node.column, node.entry.id);
	}
}

function downloadLegacy() {
	const nodes = {
		roles: legacy.value
			.filter((node) => node.column === "permissionsRoles")
			.map((node) => node.entry),
		users: legacy.value
			.filter((node) => node.column === "permissionsUsers")
			.map((node) => node.entry),
	};
	const url = URL.createObjectURL(
		new Blob([JSON.stringify(nodes, null, "\t")], { type: "application/json" }),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = `legacy-permission-nodes-${activeGuildId.value}.json`;
	link.click();
	URL.revokeObjectURL(url);
}

const isOwner = computed(
	() => !!discordUser.value?.id && discordUser.value.id === guildData.value?.ownerId,
);

const removeOpen = ref(false);
const removeConfirm = ref("");
const removing = ref(false);

async function removeLegacy() {
	const guildId = activeGuildId.value;
	if (!guildId || removeConfirm.value !== "REMOVE") return;
	removing.value = true;
	// Read before the request: the active server may change while it runs.
	const saved = originalGuildSettings.value;
	const staged = guildSettingsChanges.value;
	try {
		const { removed } = await $fetch<{ removed: number }>(
			`/api/guilds/${guildId}/access/legacy`,
			{ method: "DELETE", body: { confirm: "REMOVE" } },
		);
		toast.add({
			color: "success",
			icon: "ic:round-check-circle",
			title: ts("guild_settings.access.legacy_removed", { count: removed }),
		});
		removeOpen.value = false;
		removeConfirm.value = "";
		// The server kept only the rules; the saved settings follow it, and so
		// does an unsaved edit of the columns, which would write the nodes back.
		if (saved) {
			setGuildSettings(
				{
					...saved,
					permissionsRoles: stripLegacyNodes(saved.permissionsRoles),
					permissionsUsers: stripLegacyNodes(saved.permissionsUsers),
				},
				guildId,
			);
		}
		const cleaned: Partial<GuildData> = {};
		if (staged?.permissionsRoles)
			cleaned.permissionsRoles = stripLegacyNodes(staged.permissionsRoles);
		if (staged?.permissionsUsers)
			cleaned.permissionsUsers = stripLegacyNodes(staged.permissionsUsers);
		if (Object.keys(cleaned).length > 0) mergeGuildSettings(cleaned, guildId);
	} catch {
		toast.add({
			color: "error",
			icon: "heroicons:x-circle",
			title: ts("guild_settings.access.legacy_remove_failed"),
		});
	} finally {
		removing.value = false;
	}
}

function onError(event: FormErrorEvent) {
	toast.add({
		color: "error",
		description: event.errors[0]?.message ?? ts("guild_settings.please_try_again"),
		icon: "heroicons:x-circle",
		title: ts("guild_settings.save_failed"),
	});
}
</script>
