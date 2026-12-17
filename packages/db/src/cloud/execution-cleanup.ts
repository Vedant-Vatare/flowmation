import { cloud } from "@nodebase/shared/cloud";
import { and, eq, inArray, lt, lte, ne, notExists, sql } from "drizzle-orm";
import {
	adminstable,
	cloudMonthly,
	cloudRuns,
	workflowExecutionTable,
} from "../db/schema.js";
import { db } from "../index.js";
import type { CloudTransaction } from "./usage-access.js";

async function expireStaleRuns(tx: CloudTransaction) {
	const expiredRuns = tx.$with("expired_runs").as(
		tx
			.update(cloudRuns)
			.set({ state: "done", expires: null })
			.where(
				and(ne(cloudRuns.state, "done"), lte(cloudRuns.expires, sql`now()`)),
			)
			.returning({ id: cloudRuns.id }),
	);
	await tx
		.with(expiredRuns)
		.update(workflowExecutionTable)
		.set({
			status: "failed",
			completedAt: sql`now()`,
			result: "Execution expired or stopped",
		})
		.where(
			and(
				eq(workflowExecutionTable.status, "running"),
				inArray(
					workflowExecutionTable.id,
					tx.select({ id: expiredRuns.id }).from(expiredRuns),
				),
			),
		);
}

async function deleteExpiredHistory(tx: CloudTransaction) {
	const expiredHistory = tx
		.select({ id: cloudRuns.id })
		.from(cloudRuns)
		.where(
			and(
				eq(cloudRuns.state, "done"),
				lt(cloudRuns.created, sql`now() - interval '7 days'`),
				notExists(
					tx
						.select({ id: adminstable.id })
						.from(adminstable)
						.where(eq(adminstable.userId, cloudRuns.owner)),
				),
			),
		);
	await tx
		.delete(workflowExecutionTable)
		.where(
			and(
				ne(workflowExecutionTable.status, "running"),
				inArray(workflowExecutionTable.id, expiredHistory),
			),
		);
}

async function deleteOldUsageRecords(tx: CloudTransaction) {
	await tx
		.delete(cloudRuns)
		.where(
			and(
				eq(cloudRuns.state, "done"),
				lt(cloudRuns.created, sql`now() - interval '40 days'`),
			),
		);
	await tx
		.delete(cloudMonthly)
		.where(
			lt(
				sql`left(${cloudMonthly.key}, 7)`,
				sql`to_char(now() - interval '2 months', 'YYYY-MM')`,
			),
		);
}

export async function sweepCloud() {
	if (!cloud) return;
	await db.transaction(async (tx) => {
		const [sweepLock] = (
			await tx.execute(
				sql`select pg_try_advisory_xact_lock(38921766) as acquired`,
			)
		).rows;
		if (!sweepLock?.acquired) return;
		await expireStaleRuns(tx);
		await deleteExpiredHistory(tx);
		await deleteOldUsageRecords(tx);
	});
}
