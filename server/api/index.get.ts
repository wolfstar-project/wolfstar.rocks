import { defineRouteMeta } from "nitro";
import { defineEventHandler } from "nitro/h3";
import { getQuery } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "get",
		$global: {
			components: {
				securitySchemes: {
					secureSession: {
						type: "apiKey",
						in: "cookie",
						name: "__Secure-wolfstar-session.session_token",
						description:
							"Better Auth session cookie using the default configured prefix.",
					},
					localSession: {
						type: "apiKey",
						in: "cookie",
						name: "wolfstar-session.session_token",
						description:
							"Better Auth session cookie using the default configured prefix.",
					},
				},
			},
		},
		parameters: [{ name: "test", in: "query", required: false, schema: {} }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: { message: { type: "string" } },
							required: ["message"],
						},
					},
				},
			},
		},
	},
});
export default defineEventHandler((event) => {
	const query = getQuery(event);
	if (!query.test) {
		return { message: "hello world" };
	}
	return { message: `GET: hello world with query test=${query.test}` };
});
