/**
 * Whether the page runs in headless Chrome, as crawlers and scripted checks
 * do. Cloudflare refuses their requests for the site's chunks and session
 * (403, "Automated traffic is not allowed"), so every error they hit comes
 * from that refusal and nothing in the app can fix it.
 */
export function isHeadlessBrowser(userAgent: string): boolean {
	return userAgent.includes("HeadlessChrome/");
}
