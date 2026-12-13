<template>
	<SelectChips
		data-sentry-mask
		v-model="picked"
		v-model:query="query"
		v-model:open="open"
		kind="member"
		remote
		:label
		:description
		:options
		:resolved
		:loading="!settled"
		:disabled
		:search-placeholder="ts('guild_member_picker.search_placeholder')"
		:idle-text="ts('guild_member_picker.type_to_search')"
		:list-hint
	/>
</template>

<script setup lang="ts">
import type { FlattenedMember } from "#shared/types/discord";
import type { SelectOption } from "~/components/select/Base.vue";
import { MEMBER_LIST_LIMIT } from "#shared/schemas/member-search";
// Named, not auto-imported: knip only follows auto-imports of the `use*` composables.
import { resolveGuildMembers } from "~/composables/useGuildMemberSearch";

/**
 * The members of a rule, picked the way roles and channels are: chips with an
 * Add button, which opens a dialog. It lists the server's first members as it
 * opens; typing searches them all by name or id, and each result is ticked on
 * or off. A picked member who left
 * the server stays, by id, so it can be removed.
 */
const {
	ids,
	guildId,
	label,
	description,
	disabled = false,
} = defineProps<{
	/** The picked members, by id. */
	ids: readonly string[];
	guildId: string;
	label: string;
	description?: string;
	disabled?: boolean;
}>();

const emit = defineEmits<{ "update:ids": [value: string[]] }>();

const { ts } = useI18n();

const query = ref("");
const open = ref(false);
// What one types is searched without the `@` Discord writes before a name, which each row shows.
const searched = computed(() => query.value.trim().replace(/^@/, "").trim());
const { results, settled } = useGuildMemberSearch(
	() => guildId,
	searched,
	// Nothing is asked for until the dialog opens.
	open,
);

// The members whose names were resolved or found, kept as more come in.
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

// A member a search found keeps their name once ticked.
watch(results, (found) => {
	for (const member of found) known.set(member.id, member);
});

const picked = computed<string[]>({
	get: () => [...ids],
	set: (value) => emit("update:ids", value),
});

const options = computed<SelectOption[]>(() => results.value.map(memberOption));

// A full first page is only a part of the server: say so, so one searches for the rest.
const listHint = computed(() =>
	searched.value.length === 0 && results.value.length >= MEMBER_LIST_LIMIT
		? ts("guild_member_picker.list_partial", { count: MEMBER_LIST_LIMIT })
		: undefined,
);

// How the picked members read: by name, or by id once they left the server.
const resolved = computed<SelectOption[]>(() =>
	ids.map((id) => {
		const member = known.get(id);
		if (member) return memberOption(member);
		return {
			value: id,
			label: id,
			chipNote: resolving.value ? undefined : ts("guild_member_picker.not_in_server"),
		};
	}),
);

function memberOption(member: FlattenedMember): SelectOption {
	const { globalName, username } = member.user;
	return {
		value: member.id,
		// The display name over the username; a member with none shows the username alone.
		label: globalName || username,
		note: globalName ? `@${username}` : undefined,
		avatar: avatarURL(member.user, { size: 64 }),
	};
}
</script>
