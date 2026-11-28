<template>
	<div
		class="mana-spinner"
		:data-type="effectiveType"
		:data-static="animated ? undefined : ''"
		role="img"
		:aria-label="label ?? ts('components.mana.loading')"
	>
		<div
			v-if="effectiveType === 'spinningCircle' || effectiveType === 'spinningCircleSimple'"
			class="mana-spinner-inner"
		>
			<svg class="mana-spinner-circular" viewBox="25 25 50 50">
				<template v-if="effectiveType === 'spinningCircle'">
					<circle class="mana-spinner-path mana-spinner-path-3" cx="50" cy="50" r="20" />
					<circle class="mana-spinner-path mana-spinner-path-2" cx="50" cy="50" r="20" />
				</template>
				<circle class="mana-spinner-path" cx="50" cy="50" r="20" />
			</svg>
		</div>
		<span v-else class="mana-spinner-inner">
			<span class="mana-spinner-item"></span>
			<span class="mana-spinner-item"></span>
			<span
				v-if="effectiveType === 'pulsingEllipsis' || effectiveType === 'lowMotion'"
				class="mana-spinner-item"
			></span>
		</span>
	</div>
</template>

<script setup lang="ts">
export type ManaSpinnerType =
	| "wanderingCubes"
	| "chasingDots"
	| "pulsingEllipsis"
	| "spinningCircle"
	| "spinningCircleSimple"
	| "lowMotion";

/** Mana's `Spinner`. The moving types fall back to `lowMotion` under reduced motion. */
const {
	type = "wanderingCubes",
	animated = true,
	label,
} = defineProps<{
	type?: ManaSpinnerType;
	animated?: boolean;
	/** What is loading, for assistive technology. */
	label?: string;
}>();

const { ts } = useI18n();
const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

const effectiveType = computed<ManaSpinnerType>(() =>
	reducedMotion.value && (type === "wanderingCubes" || type === "chasingDots")
		? "lowMotion"
		: type,
);
</script>
