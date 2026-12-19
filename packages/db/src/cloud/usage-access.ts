import { IS_CLOUD } from "@nodebase/shared/cloud";
import { eq, sql } from "drizzle-orm";
import { adminstable } from "../db/schema.js";
import { db } from "../index.js";

export type CloudTransaction = Parameters<
	Parameters<typeof db.transaction>[0]
>[0];
export async function cloudRole(
	owner: string,
	tx: CloudTransaction | typeof db = db,
) {
	if (!IS_CLOUD) return "local";
	const admin = await tx.query.adminstable.findFirst({
		where: eq(adminstable.userId, owner),
		columns: { id: true },
	});
	return admin ? "admin" : "free";
}

export async function acquireUsageLock(tx: CloudTransaction, key: string) {
	await tx.execute(
		sql`select pg_advisory_xact_lock(hashtextextended(${key},0))`,
	);
}
