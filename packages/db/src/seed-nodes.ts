import { readFile } from "node:fs/promises";
import { baseNodeSchema } from "@nodebase/shared";
import { db, nodesTable } from "./index.js";

const catalogSchema = baseNodeSchema.omit({ id: true }).array().min(1);

export async function seedNodes() {
	const catalogFile = new URL("../seeds/nodes.json", import.meta.url);
	const catalog = catalogSchema.parse(
		JSON.parse(await readFile(catalogFile, "utf8")),
	);

	// Workflow nodes reference catalog IDs. Reuse existing definitions by task.
	const inserted = await db
		.insert(nodesTable)
		.values(catalog)
		.onConflictDoNothing({ target: nodesTable.task })
		.returning({ id: nodesTable.id });

	console.log(
		`Node catalog ready. Added ${inserted.length} of ${catalog.length} bundled nodes.`,
	);
}
