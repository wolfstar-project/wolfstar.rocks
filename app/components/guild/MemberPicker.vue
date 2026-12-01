<template>
	<div class="flex min-w-0 flex-col gap-1">
		<label :for="inputId" :class="field ? 'text-sm font-medium' : 'text-[0.9375rem]'">
			{{ label }}
		</label>
		<p v-if="description && !field" :id="descriptionId" class="text-[0.8125rem] text-muted">
			{{ description }}
		</p>
		<ManaComboBox
			:id="inputId"
			v-model="picked"
			v-model:search-term="query"
			:items
			multiple
			ignore-filter
			:loading="pending"
			:disabled
			:max-chips="VISIBLE_CHIPS"
			:placeholder="ts('guild_member_picker.search_placeholder')"
			:empty-text="emptyText"
			:unknown-label="chipName"
			:aria-describedby="description ? descriptionId : undefined"
			:class="field ? 'mt-0.5' : 'mt-1.5'"
		>
			<template #chip-leading="{ item }">
				<img
					v-if="known.get(item.value)"
					:src="avatarOf(known.get(item.value)!)"
					alt=""
					width="16"
					height="16"
					class="size-4 shrink-0 rounded-full object-cover"
				/>
				<template v-else-if="!resolving">
					<UIcon
						name="ic:round-person-off"
						class="size-4 shrink-0"
						:title="ts('guild_member_picker.not_in_server')"
						aria-hidden="true"
					/>
					<span class="sr-only">{{ ts("guild_member_picker.not_in_server") }}</span>
				</template>
			</template>
			<template #item-leading="{ item }">
				<img
					v-if="known.get(item.value)"
					:src="avatarOf(known.get(item.value)!)"
					alt=""
					width="24"
					height="24"
					class="size-6 shrink-0 rounded-full object-cover"
				/>
				<UIcon
					v-else
					name="ic:round-person-off"
					class="size-6 shrink-0 p-0.5 text-muted"
					aria-hidden="true"
				/>
			</template>
		</ManaComboBox>
		<p
			v-if="description && field"
			:id="descriptionId"
			class="mt-0.5 text-[0.8125rem] leading-normal text-muted"
		>
			{{ description }}
		</p>
	</div>
</template>

<script setup lang="ts">
import type { FlattenedMember } from "#shared/types/discord";
// Named, not auto-imported: knip only follows auto-imports of the `use*` composables.
import { resolveGuildMembers } from "~/composables/useGuildMemberSearch";

/**
 * The members of a rule, picked on Mana's combobox: typing searches the server's
 * members by name or id, each option ticks a member on or off, and the field
 * shows the picked ones as chips. With nothing typed the list holds the picked
 * members, so one hidden behind the chips' count can still be taken off. A
 * picked member who left the server stays, by id, so it can be removed.
 */
// The field shows this many chips and counts the rest.
const VISIBLE_CHIPS = 6;

const {
	ids,
	guildId,
	label,
	description,
	disabled = false,
	field = false,
} = defineProps<{
	/** The picked members, by id. */
	ids: readonly string[];
	guildId: string;
	label: string;
	description?: string;
	disabled?: boolean;
	/** Laid out as a select field: a field's label, and the description under it. */
	field?: boolean;
}>();

const emit = defineEmits<{ "update:ids": [value: string[]] }>();

const { ts } = useI18n();

const inputId = useId();
const descriptionId = useId();
const query = ref("");
const { results, pending } = useGuildMemberSearch(() => guildId, query);

// The picked members whose names were resolved, kept as results add more.
const known = reactive(new Map<string, FlattenedMember>());
const resolving = ref(false);

watch(
	() => [guildId, ids.filter((id) => !known.has(id))] as const,
	async ([id, missing]) => {
		if (missing.length === 0) return;
		resolving.value = true;
		try {
			for (const member of await resolveGuildMembers(id, missing))
				known.set(member.id, member);
		} catch {
			// Shown by id, as members who left are.
		} finally {
			resolving.value = false;
		}
	},
	{ immediate: true },
);

// Every member a search found is kept: their option shows their avatar, and
// once ticked their chip keeps their name.
watch(results, (found) => {
	for (const member of found) known.set(member.id, member);
});

const picked = computed<string | string[] | null>({
	get: () => [...ids],
	set: (value) => {
		const next = Array.isArray(value) ? value : [];
		emit("update:ids", next);
	},
});

const items = computed(() => {
	if (query.value.trim().length > 0) return results.value.map(memberItem);
	return ids.map((id) => {
		const member = known.get(id);
		if (member) return memberItem(member);
		return {
			value: id,
			label: id,
			description: resolving.value ? undefined : ts("guild_member_picker.not_in_server"),
		};
	});
});

const emptyText = computed(() =>
	query.value.trim().length === 0
		? ts("guild_member_picker.type_to_search")
		: ts("select.nothing_matches"),
);

function memberItem(member: FlattenedMember) {
	return { value: member.id, label: nameOf(member), description: `@${member.user.username}` };
}

function nameOf(member: FlattenedMember): string {
	return member.user.globalName ?? member.user.username;
}

function avatarOf(member: FlattenedMember): string {
	return avatarURL(member.user, { size: 64 });
}

function chipName(id: string): string {
	const member = known.get(id);
	return member ? nameOf(member) : id;
}
</script>
