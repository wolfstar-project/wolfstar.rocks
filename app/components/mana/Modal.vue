<template>
	<DialogRoot v-model:open="open">
		<slot name="trigger"></slot>
		<DialogPortal>
			<DialogOverlay class="mana-modal-backdrop" :data-state="phase">
				<div class="mana-modal-outer">
					<DialogContent
						:role="role"
						data-dialog="modal"
						data-mana-component="modal"
						:data-size="size"
						:data-full-screen-on-mobile="fullScreenOnMobile ? 'true' : undefined"
						data-padding-size="sm"
						data-animation-variant="default"
						:data-state="phase"
						v-bind="subtitle ? {} : { 'aria-describedby': undefined }"
						@escape-key-down="preventUnlessDismissable"
						@interact-outside="preventUnlessDismissable"
						@open-auto-focus="emit('openAutoFocus', $event)"
						@close-auto-focus="emit('closeAutoFocus', $event)"
						@animationend="onAnimationEnd"
					>
						<header class="mana-modal-section mana-modal-header">
							<div class="mana-modal-header-layout">
								<div class="mana-modal-header-main">
									<DialogTitle as-child>
										<ManaText
											as="h2"
											variant="heading-lg/semibold"
											color="text-strong"
											class="mana-modal-header-title"
										>
											<slot name="title">{{ title }}</slot>
										</ManaText>
									</DialogTitle>
								</div>
								<div v-if="dismissable" class="mana-modal-header-trailing">
									<DialogClose as-child>
										<ManaButton
											variant="icon-only"
											size="sm"
											icon="ph:x-bold"
											:aria-label="ts('components.mana.close')"
										/>
									</DialogClose>
								</div>
							</div>
							<DialogDescription v-if="subtitle" as-child>
								<ManaText variant="body-md/normal" color="text-subtle">
									{{ subtitle }}
								</ManaText>
							</DialogDescription>
						</header>
						<template v-if="$slots.default">
							<div class="mana-modal-body-spacer-top"></div>
							<div class="mana-modal-body">
								<div class="mana-modal-body-inner"><slot></slot></div>
							</div>
							<div class="mana-modal-body-spacer-bottom"></div>
						</template>
						<footer
							v-if="$slots.footer"
							class="mana-modal-section mana-modal-action-bar"
						>
							<div class="mana-modal-action-bar-trailing">
								<slot name="footer"></slot>
							</div>
						</footer>
					</DialogContent>
				</div>
			</DialogOverlay>
		</DialogPortal>
	</DialogRoot>
</template>

<script setup lang="ts">
import {
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogOverlay,
	DialogPortal,
	DialogRoot,
	DialogTitle,
} from "reka-ui";

/**
 * Mana's `Modal`, with Reka's dialog underneath for the focus trap, the
 * scroll lock and the return of the focus. Mana animates on
 * `data-state="enter" | "exit"`, which replaces Reka's `open | closed`;
 * Reka waits for the exit animation before it unmounts.
 */
const open = defineModel<boolean>("open", { default: false });

const {
	title,
	subtitle,
	size = "md",
	dismissable = true,
	fullScreenOnMobile = false,
	role = "dialog",
} = defineProps<{
	/** The heading; the `title` slot replaces it. */
	title?: string;
	/** A line under the title, which describes the dialog to a screen reader. */
	subtitle?: string;
	size?: "sm" | "md" | "lg" | "xl" | "xxl" | "dynamic";
	/** Off, neither Escape nor a click outside closes it, and it has no close button. */
	dismissable?: boolean;
	/** Fills a phone's screen, as Mana's `fullScreenOnMobile`. */
	fullScreenOnMobile?: boolean;
	role?: "dialog" | "alertdialog";
}>();

const emit = defineEmits<{
	/** Reka's: prevent it to move the focus elsewhere when the dialog opens. */
	openAutoFocus: [event: Event];
	/** Reka's: prevent it to return the focus elsewhere when the dialog closes. */
	closeAutoFocus: [event: Event];
	/** Once the exit animation has ended, so content can be cleared unseen. */
	afterLeave: [];
}>();

const { ts } = useI18n();
const phase = computed(() => (open.value ? "enter" : "exit"));

function onAnimationEnd(event: AnimationEvent) {
	if (event.target === event.currentTarget && phase.value === "exit") emit("afterLeave");
}

function preventUnlessDismissable(event: Event) {
	if (!dismissable) event.preventDefault();
}
</script>
