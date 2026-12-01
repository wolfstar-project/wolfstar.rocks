import type { OnboardingState } from "#shared/utils/onboarding";
import { onboardingStore } from "#server/database/settings/onboarding/store";
import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	checkOnboardingLogChannel,
	fetchOnboardingDiscordFacts,
} from "#server/utils/onboarding/discord";
import { postOnboardingMessage } from "#server/utils/onboarding/message";
import {
	auditOnboardingMessageChange,
	authorizeOnboardingManager,
	parseOnboardingInput,
	readOnboardingState,
	throwOnboardingMessageChannelFailure,
	unwrapOnboardingChange,
} from "#server/utils/onboarding/route";
import { useApi } from "#server/utils/shared";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { OnboardingMessageBodySchema } from "#shared/schemas/onboarding";
import { readBody } from "nuxt/server";

/**
 * `PUT /api/guilds/:guild/onboarding/message`: posts the verification message
 * in a channel, or moves it there, and answers the whole onboarding. A message
 * that stands in that channel already is updated in place. The body carries
 * the revision the page read.
 *
 * 422 `{ code: "messageChannel" }` for a channel that is no text channel of the
 * server and `{ code: "messagePermissions", missing }` for one WolfStar cannot
 * post in, nothing posted either way; 409 `{ code: "conflict" }` when the
 * onboarding changed since that revision, in which case the message that was
 * posted is deleted again.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<OnboardingState> => {
		const { guild } = useManagedGuild(event);
		const body = parseOnboardingInput(OnboardingMessageBodySchema, await readBody(event));

		const facts = await fetchOnboardingDiscordFacts(guild);
		const failure = checkOnboardingLogChannel(facts, body.channelId);
		if (failure !== null) throwOnboardingMessageChannelFailure(failure);

		const posted = unwrapOnboardingChange(
			await postOnboardingMessage({
				api: useApi(),
				channelId: body.channelId,
				guildId: guild.id,
				revision: body.revision,
				store: onboardingStore,
			}),
		);

		// An update in place writes nothing, so there is no change to record. A message
		// posted again in the same channel is one: it is a new message.
		if (!posted.edited) {
			auditOnboardingMessageChange(
				event,
				posted.previousChannelId === null || posted.previousMessageId === null
					? null
					: { channelId: posted.previousChannelId, messageId: posted.previousMessageId },
				{ channelId: body.channelId, messageId: posted.messageId },
			);
		}
		return readOnboardingState(onboardingStore, guild, { facts });
	},
	{
		auth: true,
		authorize: authorizeOnboardingManager,
		onError(log, error) {
			log.error(error);
		},
		// A post is a message in somebody's channel: one every few seconds is plenty.
		rateLimit: { enabled: true, limit: 3, window: seconds(10) },
	},
);
