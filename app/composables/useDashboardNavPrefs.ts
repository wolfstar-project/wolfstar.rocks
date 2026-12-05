const DASHBOARD_NAV_STORAGE_KEY = "wolfstar-dashboard-nav";

const MAX_RECENT = 3;

/** The sidebar shortcuts of one server. */
interface ServerNavPrefs {
	/** Sections the admin pinned to the top of the sidebar. */
	pinned: string[];
	/** The sections opened last, most recent first. */
	recent: string[];
}

interface DashboardNavPrefs {
	/** Sidebar groups the admin folded away, on every server. */
	closedGroups: string[];
	/** Pins and recent sections, keyed by server id. Parsed on read: storage is untrusted. */
	servers: Record<string, unknown>;
}

const NO_SERVER_PREFS: ServerNavPrefs = { pinned: [], recent: [] };

function stringList(value: unknown): string[] {
	return Array.isArray(value)
		? value.filter((entry): entry is string => typeof entry === "string")
		: [];
}

function serverMap(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}

/** Reads one server's entry from storage, which any older build may have written. */
function parseServerPrefs(value: unknown): ServerNavPrefs {
	if (typeof value !== "object" || value === null) {
		return NO_SERVER_PREFS;
	}
	const entry = value as Partial<Record<keyof ServerNavPrefs, unknown>>;
	return { pinned: stringList(entry.pinned), recent: stringList(entry.recent) };
}

/**
 * Browser-local sidebar preferences. Pins and the sections opened last belong
 * to the open server; folded groups apply to every server. Nothing here is
 * guild data, so it never leaves the browser.
 */
export function useDashboardNavPrefs() {
	const { activeGuildId } = useActiveGuild();
	const prefs = useLocalStorage<DashboardNavPrefs>(
		DASHBOARD_NAV_STORAGE_KEY,
		{ closedGroups: [], servers: {} },
		{ mergeDefaults: true },
	);

	const serverPrefs = computed(() => {
		const id = activeGuildId.value;
		return id === null ? NO_SERVER_PREFS : parseServerPrefs(serverMap(prefs.value.servers)[id]);
	});
	const pinned = computed(() => serverPrefs.value.pinned);
	const recent = computed(() => serverPrefs.value.recent);

	function updateServer(change: (current: ServerNavPrefs) => ServerNavPrefs) {
		const id = activeGuildId.value;
		if (id === null) {
			return;
		}
		prefs.value = {
			closedGroups: stringList(prefs.value.closedGroups),
			servers: { ...serverMap(prefs.value.servers), [id]: change(serverPrefs.value) },
		};
	}

	function isPinned(slug: string) {
		return pinned.value.includes(slug);
	}

	function togglePin(slug: string) {
		updateServer((current) => ({
			...current,
			pinned: current.pinned.includes(slug)
				? current.pinned.filter((entry) => entry !== slug)
				: [...current.pinned, slug],
		}));
	}

	function recordVisit(slug: string) {
		if (slug === "" || recent.value[0] === slug) {
			return;
		}
		updateServer((current) => ({
			...current,
			recent: [slug, ...current.recent.filter((entry) => entry !== slug)].slice(
				0,
				MAX_RECENT + 1,
			),
		}));
	}

	function isGroupOpen(group: string) {
		return !stringList(prefs.value.closedGroups).includes(group);
	}

	function toggleGroup(group: string) {
		const closed = stringList(prefs.value.closedGroups);
		prefs.value = {
			servers: serverMap(prefs.value.servers),
			closedGroups: closed.includes(group)
				? closed.filter((entry) => entry !== group)
				: [...closed, group],
		};
	}

	return { isGroupOpen, isPinned, pinned, recent, recordVisit, toggleGroup, togglePin };
}
