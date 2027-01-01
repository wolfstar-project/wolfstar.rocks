<template>
	<Section
		id="dashboard"
		labelled-by="home-dashboard-heading"
		scroll-margin
		spacing="none"
		class="py-28"
	>
		<div
			class="grid grid-cols-1 items-start gap-14 lg:grid-cols-[minmax(0,0.8fr)_minmax(28rem,1.2fr)] lg:gap-20"
		>
			<div class="lg:sticky lg:top-28">
				<h2
					id="home-dashboard-heading"
					class="text-4xl leading-[1.05] font-bold tracking-(--home-ls-tight) text-base-content md:text-5xl"
				>
					{{ ts("marketing.wolfstar.dashboard.title") }}
				</h2>
				<p class="mt-5 max-w-135 text-base leading-relaxed text-base-content/65">
					{{ ts("marketing.wolfstar.dashboard.subtitle") }}
				</p>
				<div class="mt-7 flex flex-col gap-3 sm:flex-row">
					<UButton
						to="/oauth/login"
						color="primary"
						size="lg"
						class="justify-center"
						icon="ic:round-discord"
					>
						{{ ts("marketing.wolfstar.dashboard.sign_in") }}
					</UButton>
					<UButton
						to="/commands"
						color="neutral"
						variant="outline"
						size="lg"
						class="justify-center"
					>
						{{ ts("marketing.wolfstar.dashboard.browse_commands") }}
					</UButton>
				</div>
			</div>

			<!--
				Every row starts open, and a closed one stays in the page for search engines.
				Reka UI directly: `UAccordion` renders its headers as `div`, so the rows would
				not be headings for a screen reader.
			-->
			<AccordionRoot
				type="multiple"
				:default-value="views.map((view) => view.value)"
				:unmount-on-hide="false"
				role="group"
				:aria-label="ts('marketing.wolfstar.dashboard.index_label')"
				class="border-t border-(--home-border-subtle)"
			>
				<AccordionItem
					v-for="view in views"
					:key="view.value"
					:value="view.value"
					class="border-b border-(--home-border-subtle)"
				>
					<AccordionHeader as="h3" class="flex">
						<AccordionTrigger
							class="group flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-4 rounded-md py-6 text-start text-lg font-semibold text-base-content outline-primary/25 transition-[padding] duration-200 ease-out focus-visible:outline-3 data-[state=open]:pb-1.5"
						>
							{{ view.label }}
							<UIcon
								name="lucide:chevron-down"
								class="size-5 shrink-0 text-muted transition-transform duration-200 ease-out group-data-[state=open]:rotate-180"
								aria-hidden="true"
							/>
						</AccordionTrigger>
					</AccordionHeader>
					<AccordionContent
						class="overflow-hidden text-base leading-relaxed text-base-content/60 data-[state=closed]:animate-(--animate-accordion-up) data-[state=open]:animate-(--animate-accordion-down)"
					>
						<p class="pb-6">{{ view.content }}</p>
					</AccordionContent>
				</AccordionItem>
			</AccordionRoot>
		</div>
	</Section>
</template>

<script setup lang="ts">
import {
	AccordionContent,
	AccordionHeader,
	AccordionItem,
	AccordionRoot,
	AccordionTrigger,
} from "reka-ui";

const { ts } = useI18n();

const views = computed(() => [
	{
		value: "settings",
		label: ts("marketing.wolfstar.dashboard.row_1_title"),
		content: ts("marketing.wolfstar.dashboard.row_1_body"),
	},
	{
		value: "moderation",
		label: ts("marketing.wolfstar.dashboard.row_2_title"),
		content: ts("marketing.wolfstar.dashboard.row_2_body"),
	},
	{
		value: "commands",
		label: ts("marketing.wolfstar.dashboard.row_3_title"),
		content: ts("marketing.wolfstar.dashboard.row_3_body"),
	},
	{
		value: "activity",
		label: ts("marketing.wolfstar.dashboard.row_4_title"),
		content: ts("marketing.wolfstar.dashboard.row_4_body"),
	},
]);
</script>
