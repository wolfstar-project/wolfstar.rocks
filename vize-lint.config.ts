import type { VueOptions } from "vize";

export default {
	vue: {
		linter: {
			preset: "incremental",
			rules: {
				"vue/no-dupe-v-else-if": "error",
				"vue/no-duplicate-attributes": "error",
				"vue/no-use-v-if-with-v-for": "error",
				"vue/valid-v-slot": "error",
			},
		},
	},
} satisfies { vue: VueOptions };
