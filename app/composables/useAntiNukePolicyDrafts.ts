/** Track unsaved edits in mounted policy cards for the dashboard's leave dialog. */
export function useAntiNukePolicyDrafts() {
	const dirtyCards = useState<string[]>("app:antinuke:dirty-policy-cards", () => []);
	const hasUnsavedPolicyDrafts = computed(() => dirtyCards.value.length > 0);

	function track(id: string, isDirty: () => boolean) {
		watch(
			isDirty,
			(dirty, _previous, onCleanup) => {
				if (!dirty) return;
				dirtyCards.value.push(id);
				onCleanup(() => {
					dirtyCards.value = dirtyCards.value.filter((card) => card !== id);
				});
			},
			{ flush: "sync", immediate: true },
		);
	}

	return { hasUnsavedPolicyDrafts, track };
}
