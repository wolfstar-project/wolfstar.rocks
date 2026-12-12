export interface PushStagingFile {
	source: string;
	path: string;
	/** Tolgee language tag the file is pushed under. */
	language: string;
}

/**
 * Keep the files of the requested Tolgee languages. No language means every file,
 * which is what a manual `pnpm tolgee:push` stages. An unknown tag throws: it would
 * otherwise stage nothing and let `tolgee push` upload an empty mirror.
 */
export function selectPushFiles<T extends PushStagingFile>(
	files: ReadonlyArray<T>,
	languages: ReadonlyArray<string>,
): Array<T> {
	if (languages.length === 0) {
		return [...files];
	}
	const known = new Set(files.map((file) => file.language));
	const unknown = languages.filter((language) => !known.has(language));
	if (unknown.length > 0) {
		throw new Error(`No push files for language(s): ${unknown.join(", ")}`);
	}
	return files.filter((file) => languages.includes(file.language));
}
