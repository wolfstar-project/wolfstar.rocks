<template>
	<UContainer class="pt-20 sm:pt-24">
		<UPageHero title="WolfStar Privacy Policy" :ui="{ container: 'pb-12 sm:pb-16 lg:pb-20' }">
			<template #description>
				Last updated and effective:
				<NuxtTime
					locale="en-US"
					:datetime="buildInfo.privacyPolicyDate"
					date-style="long"
					time-style="medium"
				/>
			</template>
			<template #footer>
				<div class="space-y-2 text-sm text-muted">
					<p>
						<span class="font-semibold">Owner and data controller:</span> WolfStar
						Project
					</p>
					<p>
						<span class="font-semibold">Contact email:</span>
						<ULink to="mailto:contact@wolfstar.rocks" class="ms-1">
							contact@wolfstar.rocks
						</ULink>
					</p>
				</div>
			</template>
		</UPageHero>

		<UPageBody>
			<UContainer>
				<article class="prose prose-lg max-w-none space-y-12">
					<!-- Welcome Section -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Welcome to WolfStar Project
						</h2>
						<p class="leading-relaxed text-base-content">
							WolfStar Project provides a chat bot for the
							<NuxtLink
								to="https://discord.com/privacy"
								target="_blank"
								class="underline hover:opacity-70"
							>
								Discord
							</NuxtLink>
							chat platform, (the "Bot"), a website that serves as a dashboard (the
							"Site") and various related services (collectively, the "Service(s)").
							The Service is operated by WolfStar Project (the "Company", "we" or
							"us") for users of the Service ("you" or the "user(s)"). This privacy
							policy sets forth our policy with respect to information that is
							collected from visitors to the Site and users of the Bot and/or the
							Services. Under applicable law, WolfStar Project is the "data
							controller" of
							<NuxtLink
								to="https://discord.com/privacy"
								target="_blank"
								class="underline hover:opacity-70"
							>
								Discord
							</NuxtLink>
							user data collected through the Services.
						</p>
					</section>

					<!-- Information We Collect -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Information we collect
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							When you interact with us through the Services, we may collect
							information from you, as further described below:
						</p>
						<p class="mb-4 leading-relaxed text-base-content">
							<span class="font-semibold">Information You Provide:</span> We collect
							information from you when you voluntarily provide such information, such
							as when you use any of the Services. Information we collect may include
							but not be limited to usernames, Discord user data, or other content you
							send via the chat feature when interacting with the Bot.
						</p>
					</section>

					<!-- What Are Cookies -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							What are cookies?
						</h2>
						<p class="leading-relaxed text-base-content">
							Cookies are small text files stored on your device when you visit a
							website. Their purpose is to enhance your browsing experience by
							remembering certain preferences and settings.
						</p>
					</section>

					<!-- What Cookies Do We Use -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							What cookies do we use?
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							The Site sets the necessary cookies below to work, and asks before
							turning on anything else. The only optional item today is Sentry session
							replay. The Site does not use advertising cookies. You can change your
							choice at any time from
							<span class="font-semibold">Cookie settings</span>
							in the footer.
						</p>
						<ul class="list-none space-y-3 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold"
										>Sign-in cookies (<code>wolfstar-session.*</code>):</span
									>
									Set only when you sign in with Discord.
									<code>session_token</code> and <code>session_data</code> keep
									you signed in for up to 7 days; <code>account_data</code> holds
									your linked Discord account and the access token the dashboard
									uses to act on your behalf; <code>oauth_state</code> lasts 10
									minutes and ties the sign-in to the browser that started it.
									They are HTTP-only and encrypted, and on HTTPS their names start
									with <code>__Secure-</code>.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold"
										>Version cookie (<code>__nkpv</code>):</span
									>
									Stores the identifier of the version of the site your browser is
									running, for up to 7 days. When the site is updated while a tab
									is open, it lets the server tell that the tab is older and ask
									you to reload, instead of sending data the page cannot read. It
									holds a build identifier only, with nothing about you.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold"
										>Cookie choices (<code>ncc_c</code>,
										<code>ncc_e</code>):</span
									>
									Remember whether you made a choice and which optional items you
									turned on, for 6 months. They are read only by the Site.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold"
										>Sentry session replay (optional):</span
									>
									Only with your consent. Sentry keeps a session identifier in
									your browser's session storage to tie a replay together. It is
									used only for debugging, never for advertising, and the replay
									masks all text and inputs, such as names, cases and logs, and
									blocks images.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold"
										>Hosting provider cookies (Cloudflare):</span
									>
									Our hosting/CDN may set essential operational cookies (caching,
									routing or bot protection). These are infrastructure cookies
									required to deliver the site and are not used for advertising or
									cross‑site tracking.
								</span>
							</li>
						</ul>
					</section>

					<!-- Local Storage -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Local storage
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							In addition to cookies, the Site uses your browser's Local Storage. What
							it keeps there stays on your device, is never sent to us as a cookie,
							and is not used to track you:
						</p>
						<ul class="list-none space-y-3 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Preferences:</span> your theme,
									colors, language and motion settings, and the sections you
									pinned or folded away in the dashboard sidebar.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Dashboard state:</span> the server
									and section you had open, a server setup you have not finished,
									the default values you chose for new auto-moderation rules, the
									emoji you used last, and which direct messages you have read or
									reacted to.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Dashboard cache:</span> the last
									answers the dashboard received for the servers you manage, which
									can include server, channel, role and member names and log
									entries, so a reload shows them at once while they are asked for
									again. An answer older than 24 hours is not shown, and the cache
									is emptied when you sign out or another account signs in on this
									browser.
								</span>
							</li>
						</ul>
					</section>

					<!-- Managing Cookies -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Managing cookies
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							Use <span class="font-semibold">Cookie settings</span> in the footer to
							turn optional items on or off; the change applies at once. You can also
							configure your browser to accept, reject, or delete cookies. Rejecting
							the necessary cookies there prevents signing in and may break other
							parts of the Site.
						</p>
						<p class="mb-3 leading-relaxed text-base-content">
							Below are links with instructions for cookie management in the most
							commonly used browsers:
						</p>
						<ul class="list-none space-y-2 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<NuxtLink
									to="https://support.google.com/chrome/answer/95647?hl=en"
									target="_blank"
									class="underline hover:opacity-70"
								>
									Google Chrome
								</NuxtLink>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<NuxtLink
									to="https://support.mozilla.org/en-US/kb/clear-cookies-and-site-data-firefox"
									target="_blank"
									class="underline hover:opacity-70"
								>
									Mozilla Firefox
								</NuxtLink>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<NuxtLink
									to="https://support.microsoft.com/en-us/windows/manage-cookies-in-microsoft-edge-168dab11-0753-043d-7c16-ede5947fc64d"
									target="_blank"
									class="underline hover:opacity-70"
								>
									Microsoft Edge
								</NuxtLink>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<NuxtLink
									to="https://support.apple.com/guide/safari/manage-cookies-sfri11471/mac"
									target="_blank"
									class="underline hover:opacity-70"
								>
									Safari
								</NuxtLink>
							</li>
						</ul>
					</section>

					<!-- Analytics -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Analytics
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							Cloudflare, our hosting provider, keeps aggregated statistics about
							traffic to the site, which we use to understand how it is used and to
							identify issues. We do not add an analytics script or analytics cookies
							to the site.
						</p>
					</section>

					<!-- Error Tracking -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Error tracking and monitoring
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							We use Sentry for error tracking and application monitoring. This helps
							us identify and fix bugs, improve performance, and ensure a better user
							experience.
						</p>
						<p class="mb-3 leading-relaxed text-base-content">
							Sentry may collect the following information when errors occur:
						</p>
						<ul class="list-none space-y-2 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Error messages and stack traces</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Browser type and version</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Operating system</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>IP address (anonymized)</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Page URL where the error occurred</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span
									>Session replay data (for 10% of sessions and 100% of sessions
									with errors)</span
								>
							</li>
						</ul>
						<p class="mt-4 leading-relaxed text-base-content">
							Session replays capture user interactions (clicks, scrolls, navigation)
							to help us understand how errors occur, and are recorded only on the
							dashboard and only if you turned session replay on in Cookie settings.
							All text and form inputs are masked and images are blocked. Turning it
							off in Cookie settings stops the replay at once. Error reports
							themselves do not depend on that choice. Questions about this processing
							go to
							<NuxtLink to="mailto:contact@wolfstar.rocks"
								>contact@wolfstar.rocks</NuxtLink
							>.
						</p>
					</section>

					<!-- Authenticated Users -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Authenticated users
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							When you connect your Discord account to WolfStar, we store your OAuth
							access token in a secure, HTTP-only, encrypted session cookie. This
							token is used solely to authenticate requests on your behalf and access
							your Discord guilds where WolfStar is installed.
						</p>
						<p class="mb-3 leading-relaxed text-base-content">
							The information we collect from Discord includes:
						</p>
						<ul class="list-none space-y-2 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Discord User ID</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Username and discriminator</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Avatar</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>List of guilds (servers) where you have permissions</span>
							</li>
						</ul>
						<p class="mt-4 leading-relaxed text-base-content">
							We do not store your Discord password or credentials. We only access
							data necessary to provide the features you use. You can disconnect your
							account at any time from your profile page, which will delete your
							session and revoke our access.
						</p>
					</section>

					<!-- Data We Collect Automatically -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Data we collect automatically
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							When you interact with us through the Services, we automatically receive
							and store certain information to provide and improve our services:
						</p>
						<ul class="list-none space-y-3 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">IP Address:</span> Used for
									security, rate limiting, and general location (country/region)
									for analytics. IP addresses are anonymized in analytics and
									error tracking.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Device Information:</span> Browser
									type, operating system, device type, and screen resolution to
									optimize the user experience and identify compatibility issues.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Usage Data:</span> Pages visited,
									time spent on pages, referrer URLs, and interaction patterns to
									understand how users navigate our services and improve
									functionality.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Bot Interactions:</span> When using
									the Discord bot, we may collect message content, command usage,
									and server activity to provide bot functionality and improve
									features. This data is stored securely and used only for service
									provision.
								</span>
							</li>
						</ul>
					</section>

					<!-- Where Information is Processed -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Where information is processed
						</h2>
						<p class="leading-relaxed text-base-content">
							The Company is based in Italy and the Services are hosted in Germany (by
							Hetzner Online GmbH). No matter where you are located you consent to
							processing and transferring of your information in and to Germany,
							Italy, and other countries. The laws of Germany, Italy, and other
							countries governing data collection and use may not be as comprehensive
							or protective as the laws of the country where you live.
						</p>
					</section>

					<!-- Our Use of Your Information -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Our use of your information
						</h2>
						<p class="leading-relaxed text-base-content">
							We use the information you provide in a manner that is consistent with
							this Privacy Policy. If you provide information for a certain reason, we
							may use the information in connection with the reason for which it was
							provided. For instance, if you contact us by email, we will use the
							information you provide to answer your question or resolve your problem.
							Also, if you provide information in order to obtain access to the
							Services, we will use your information to provide you with access to
							such services and to monitor your use of such services. The Company and
							its subsidiaries and affiliates (the “Related Companies”) may also use
							your information collected through the Services to help us improve the
							content and functionality of the Services, to better understand our
							users and to improve the Services. The Company and its affiliates may
							use this information to contact you in the future to tell you about
							services we believe will be of interest to you. If we do so, each
							marketing communication we send you will contain instructions permitting
							you to "opt-out" of receiving future marketing communications. In
							addition, if at any time you wish not to receive any future marketing
							communications or you wish to have your name deleted from our mailing
							lists, please contact us as indicated below.
						</p>
					</section>

					<!-- Legal Bases -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Our legal bases for handling of your personal data
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							The laws in some jurisdictions require companies to tell you about the
							legal ground they rely on to use or disclose your personal data. To the
							extent those laws apply, our legal grounds are as follows:
						</p>
						<ul class="list-none space-y-3 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									Users have given their consent for one or more specific
									purposes. Note: Under some legislations the Owner may be allowed
									to process Personal Data until the User objects to such
									processing ("opt-out"), without having to rely on consent or any
									other of the following legal bases. This, however, does not
									apply, whenever the processing of Personal Data is subject to
									European data protection law.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									Provision of Data is necessary for the performance of an
									agreement with the User and/or for any pre-contractual
									obligations thereof.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									Processing is necessary for compliance with a legal obligation
									to which the Owner is subject.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									Processing is related to a task that is carried out in the
									public interest or in the exercise of official authority vested
									in the Owner.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									Processing is necessary for the purposes of the legitimate
									interests pursued by the Owner or by a third party.
								</span>
							</li>
						</ul>
						<p class="mt-4 leading-relaxed text-base-content">
							In any case, the Owner will gladly help to clarify the specific legal
							basis that applies to the processing, and in particular whether the
							provision of Personal Data is a statutory or contractual requirement, or
							a requirement necessary to enter into a contract.
						</p>
					</section>

					<!-- Our Disclosure of Your Information -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Our disclosure of your information
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							The Company is not in the business of selling your information. We
							consider this information to be a vital part of our relationship with
							you. There are, however, certain circumstances in which we may share
							your information with certain third parties, as set forth below:
						</p>
						<ul class="list-none space-y-3 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold text-base-content">Consent</span>: We
									may transfer your information with your consent.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold text-base-content"
										>Consultants and outside collaborators</span
									>: Like many businesses, we sometimes request the help of other
									companies or individuals to perform certain functions. Examples
									of such functions include accessing, modifying and adding to the
									open-source source code. In order to perform these functions
									they may require samples of any of the data stored by the
									Services. These people will however never have access to the
									full data and any data will always be anonymized where required.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold text-base-content"
										>Legal Requirements</span
									>: We may disclose your information if required to do so by law
									or in the good faith belief that such action is necessary to (i)
									comply with a legal obligation, (ii) protect and defend the
									rights or property of the Company or Related Companies, (iii)
									protect the personal safety of users of the Services or the
									public, or (iv) protect against legal liability.
								</span>
							</li>
						</ul>
					</section>

					<!-- Unsolicited Information -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Unsolicited information
						</h2>
						<p class="leading-relaxed text-base-content">
							You may provide us with ideas for new products or modifications to
							existing products, and other unsolicited submissions (collectively,
							“Unsolicited Information”). All Unsolicited Information shall be deemed
							to be non-confidential and we shall be free to reproduce, use, disclose,
							and distribute such Unsolicited Information to others without limitation
							or attribution.
						</p>
					</section>

					<!-- Children -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Children
						</h2>
						<p class="leading-relaxed text-base-content">
							Our Services are for users age 13 and over and we do not knowingly
							collect personal information from children under the age of 13. If you
							are a parent or guardian of a child under the age of 13 and believe he
							or she has disclosed personal information to us please contact us at
							<NuxtLink to="mailto:contact@wolfstar.rocks">
								contact@wolfstar.rocks </NuxtLink
							>. Note: In some countries, the age of digital consent is older than 13.
							If you are in those countries, you must be at least that age to use the
							Services. For example, for residents of the EEA, where processing of
							personal information is based on consent, WolfStar Project will not
							knowingly engage in that processing for users under the age of consent
							established by applicable data protection law. If we learn that we are
							engaged in that processing with such users, we will halt such processing
							and will take reasonable measures to promptly remove applicable
							information from our records.
						</p>
					</section>

					<!-- Links to Other Websites -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Links to other web sites
						</h2>
						<p class="leading-relaxed text-base-content">
							This Privacy Policy applies only to the Services. The Services may
							contain links to other web sites not operated or controlled by us (the
							“Third Party Sites”). The policies and procedures we described here do
							not apply to the Third Party Sites. The links from the Services do not
							imply that we endorse or have reviewed the Third Party Sites. We suggest
							contacting those sites directly for information on their privacy
							policies.
						</p>
					</section>

					<!-- Data Retention -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Data retention
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							We retain different types of data for different periods, based on the
							purpose of collection and legal requirements:
						</p>
						<ul class="list-none space-y-3 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Sign-in Cookies:</span> Expire 7
									days after you sign in, or as soon as you sign out. The
									<code>oauth_state</code> cookie expires after 10 minutes.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Version Cookie:</span> Expires 7
									days after it was last set.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Cookie Choices:</span> Expire 6
									months after you made your choice; you are then asked again.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Local Storage:</span> Remains on
									your device until you clear your browser data. Cached dashboard
									answers are no longer shown after 24 hours and are removed when
									you sign out or another account signs in.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Analytics Data:</span> Retained in
									aggregate form by Cloudflare and cannot be linked to individual
									users. Retained according to Cloudflare's data retention policy.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Error Tracking Data:</span> Retained
									by Sentry for up to 90 days for debugging purposes, then
									automatically deleted.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">User Account Data:</span> Retained
									while your account is active and for a reasonable period after
									account deletion to comply with legal obligations.
								</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>
									<span class="font-semibold">Backups:</span> Database backups are
									created regularly and automatically deleted after 7 days (168
									hours).
								</span>
							</li>
						</ul>
						<p class="mt-4 leading-relaxed text-base-content">
							We generally retain personal data for so long as it may be relevant to
							the purposes identified herein. To dispose of personal data, we may
							anonymize it, delete it or take other appropriate steps.
						</p>
					</section>

					<!-- Security -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Security
						</h2>
						<p class="leading-relaxed text-base-content">
							We take reasonable steps to protect the information provided via the
							Services from loss, misuse, and unauthorized access, disclosure,
							alteration, or destruction. However, no Internet or email transmission
							is ever fully secure or error free. In particular, email sent to or from
							the Services may not be secure. Therefore, you should take special care
							in deciding what information you send to us via email. Please keep this
							in mind when disclosing any information via the Internet.
						</p>
					</section>

					<!-- Your Data Rights and Choices -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Your data rights and choices
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							We believe that users should be treated equally no matter where they
							are, and so we are making the following options to control your data
							available to all users, regardless of their location.
						</p>
						<p class="mb-4 leading-relaxed text-base-content">You have the right to:</p>
						<ul class="mb-4 list-none space-y-2 pl-0 text-base-content">
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Access information about what data we collect</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Clear your local storage and cookies at any time</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Disconnect your authenticated session</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Request deletion of your personal data</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Request a copy of your data</span>
							</li>
							<li class="flex items-start gap-3 leading-relaxed">
								<span class="shrink-0 text-base-content/50">&mdash;</span>
								<span>Request information about our data practices</span>
							</li>
						</ul>
						<p class="mb-4 leading-relaxed text-base-content">
							Individuals in California, the European Economic Area, Canada, Costa
							Rica and some other jurisdictions have certain legal rights to obtain
							confirmation of whether we hold personal data about them, to access
							personal data we hold about them (including, in some cases, in portable
							form), and to obtain its correction, update, amendment or deletion in
							appropriate circumstances. They may also object to our uses or
							disclosures of personal data, to request a restriction on its
							processing, or withdraw any consent, though such actions typically will
							not have retroactive effect. They also will not affect our ability to
							continue processing data in lawful ways.
						</p>
						<ul class="list-none space-y-3 pl-0 text-base-content">
							<li class="text-base font-semibold text-base-content">
								How can I access the personal data you have about me?
							</li>
						</ul>
						<p class="mb-4 leading-relaxed text-base-content">
							If you would like to submit a data access request, you can do so by
							sending an email to
							<NuxtLink
								to="mailto:contact@wolfstar.rocks"
								class="underline hover:opacity-70"
							>
								contact@wolfstar.rocks </NuxtLink
							>. Upon request we will start the process and provide you a link to
							access the personal data the Services has on you within 30 standard
							working days.
						</p>
						<ul class="list-none space-y-3 pl-0 text-base-content">
							<li class="text-base font-semibold text-base-content">
								How do I correct, update, amend, or delete the personal data you
								have about me?
							</li>
						</ul>
						<p class="mb-4 leading-relaxed text-base-content">
							You can request modifications to your data from us directly. Please
							write us at
							<NuxtLink
								to="mailto:contact@wolfstar.rocks"
								class="underline hover:opacity-70"
							>
								contact@wolfstar.rocks
							</NuxtLink>
							with the words "Personal Data Request" in the subject or body of your
							message, along with an explanation of what data subject right you are
							seeking to exercise. For your protection, we may take steps to verify
							identity before responding to your request.
						</p>
					</section>

					<!-- EEA Representative -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Who is WolfStar Project's EEA representative?
						</h2>
						<p class="leading-relaxed text-base-content">
							As the Company is currently exclusively based within the EEA and the
							Company is of such a small size that we do not have the funds to for a
							registered EEA representative the Company will handle any data
							protection matters, pursuant to Article 27 of the General Data
							Protection Regulation (the "GDPR") of the European Economic Area (the
							"EEA") themselves. You can contact the Company through aforementioned
							means.
						</p>
					</section>

					<!-- California Privacy Rights -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Your California Privacy Rights
						</h2>
						<p class="mb-4 leading-relaxed text-base-content">
							Consumers residing in California are afforded certain additional rights
							with respect to their personal information under the California Consumer
							Privacy Act or (“CCPA”) and the “Shine the Light” Law. If you are a
							California resident, this section applies to you.
						</p>
						<p class="mb-2 text-base font-semibold text-base-content">
							California Consumer Privacy Act
						</p>
						<p class="mb-4 leading-relaxed text-base-content">
							<span class="font-semibold"
								>Our Collection and Use of Personal Information</span
							>: We collect the following categories of personal information: Discord
							User ID and profile information; internet or other network information
							(how you interact with the application, pages visited); location
							information (because your IP address may indicate your general location,
							but only country/region level); device and browser information; and
							other information that identifies or can be reasonably associated with
							you. For examples of the precise data points we collect and the sources
							of such collection, please see the sections above including "INFORMATION
							WE COLLECT", "WHAT COOKIES DO WE USE", "ANALYTICS", and "ERROR TRACKING
							AND MONITORING". We collect personal information for the business and
							commercial purposes described in “OUR USE OF YOUR INFORMATION” above.
						</p>
						<p class="mb-4 leading-relaxed text-base-content">
							<span class="font-semibold">Disclosure of Personal Information</span>:
							may share your personal information with third parties as described in
							the “OUR DISCLOSURE OF YOUR INFORMATION” section above. We disclose the
							categories of personal information mentioned above for business or
							commercial purposes.
						</p>
						<p class="mb-4 leading-relaxed text-base-content">
							<span class="font-semibold">No Sale of Personal Information</span>: The
							CCPA sets forth certain obligations for businesses that sell personal
							information. We do not sell the personal information of our users.
						</p>
						<p>
							<span class="font-bold">Exercising Your Consumer Rights</span>: If you
							are a California resident, you have the right to request (1) more
							information about the categories and specific pieces of personal
							information we have collected and disclosed for a business purpose in
							the last 12 months, (2) deletion of your personal information, and (3)
							to opt out of sales of your personal information, if applicable. Details
							on how to make these requests are in the “YOUR DATA RIGHTS AND CHOICES”
							section above. We will not discriminate against you if you exercise your
							rights under the CCPA.
						</p>
						<p class="mb-2 leading-relaxed text-base-content">
							Requests Received: We received the following number of data requests
							between November 24, 2016 and July 20, 2020:
						</p>
						<p class="text-base-content/80 italic">No requests to date</p>
					</section>

					<!-- Changes to Privacy Policy -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Changes to this Privacy Policy
						</h2>
						<p class="leading-relaxed text-base-content">
							We reserve the right to update or modify this Privacy Policy at any time
							and from time to time without prior notice. Please review this policy
							periodically, and especially before you provide any information. This
							Privacy Policy was last updated on the date indicated above. Your
							continued use of the Services after any changes or revisions to this
							Privacy Policy shall indicate your agreement with the terms of such
							revised Privacy Policy.
						</p>
					</section>

					<!-- Contact -->
					<section>
						<h2 class="mb-4 text-lg tracking-wider text-base-content/60 uppercase">
							Contacting us
						</h2>
						<p class="leading-relaxed text-base-content">
							Please also feel free to contact us if you have any questions about this
							Privacy Policy or the information practices of the Services. You may
							contact us as follows:
							<NuxtLink to="mailto:contact@wolfstar.rocks">
								contact@wolfstar.rocks </NuxtLink
							>.
						</p>
					</section>
				</article>
			</UContainer>
		</UPageBody>
	</UContainer>
</template>

<script setup lang="ts">
useSeoMetadata({
	description: "Learn how we collect, use, and protect your data",
	shouldOgImage: true,
	title: "Privacy Policy",
});

const { buildInfo } = useAppConfig();
</script>
