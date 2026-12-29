import { createDatabase } from "#server/database/prisma";
import { afterAll, describe, expect, it } from "vitest";

describe("createDatabase", () => {
	// Nothing listens there: a write that is let through fails to connect, with another error.
	const db = createDatabase("postgres://localhost:1/none");
	const forms = db.sql.public.AppealForm;

	afterAll(() => db.close());

	it("refuses a DELETE or an UPDATE of the SQL builder without a WHERE", async () => {
		await expect(db.execute(forms.delete().build())).rejects.toThrow("DELETE without a WHERE");
		await expect(db.execute(forms.update({ name: "form" }).build())).rejects.toThrow(
			"UPDATE without a WHERE",
		);
	});

	it("sends one with a WHERE", async () => {
		const plan = forms
			.delete()
			.where((form, fns) => fns.eq(form.id, 1n))
			.build();
		await expect(db.execute(plan)).rejects.not.toThrow("without a WHERE");
	});
});
