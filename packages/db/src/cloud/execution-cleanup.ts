import { IS_CLOUD } from "@nodebase/shared/cloud";
import { and, eq, inArray, lt, lte, ne, notExists, sql } from "drizzle-orm";
import {
	adminstable,
	cloudMonthly,
	cloudRuns,
	workflowExecutionTable,
} from "../db/schema.js";
import { db } from "../index.js";
import type { CloudTransaction } from "./usage-access.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function getRetentionCutoff(now: Date, days: number) {
	return new Date(now.getTime() - days * DAY_MS);
}

async function expireStaleRuns(tx: CloudTransaction, now: Date) {
	const expiredRuns = tx.$with("expired_runs").as(
		tx
			.update(cloudRuns)
			.set({ state: "done", expires: null })
			.where(and(ne(cloudRuns.state, "done"), lte(cloudRuns.expires, now)))
			.returning({ id: cloudRuns.id }),
	);
	await tx
		.with(expiredRuns)
		.update(workflowExecutionTable)
		.set({
			status: "failed",
			completedAt: now,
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

async function deleteExpiredHistory(tx: CloudTransaction, historyCutoff: Date) {
	const expiredHistory = tx
		.select({ id: cloudRuns.id })
		.from(cloudRuns)
		.where(
			and(
				eq(cloudRuns.state, "done"),
				lt(cloudRuns.created, historyCutoff),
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

async function deleteOldUsageRecords(
	tx: CloudTransaction,
	now: Date,
	historyDays: number,
) {
	// History cleanup needs the run ID even when retention exceeds the quota window.
	const usageCutoff = getRetentionCutoff(now, Math.max(40, historyDays));
	// Monthly keys start with YYYY-MM followed by the owner ID.
	const oldestMonthToKeep = new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1),
	)
		.toISOString()
		.slice(0, 7);
	await tx
		.delete(cloudRuns)
		.where(
			and(eq(cloudRuns.state, "done"), lt(cloudRuns.created, usageCutoff)),
		);
	await tx.delete(cloudMonthly).where(lt(cloudMonthly.key, oldestMonthToKeep));
}

export async function expireCloudRuns() {
	if (!IS_CLOUD) return;
	await db.transaction((tx) => expireStaleRuns(tx, new Date()));
}

export async function sweepCloud(historyDays = 7) {
	if (!IS_CLOUD) return;
	await db.transaction(async (tx) => {
		const [sweepLock] = (
			await tx.execute(
				sql`select pg_try_advisory_xact_lock(38921766) as acquired`,
			)
		).rows;
		if (!sweepLock?.acquired) return;
		const now = new Date();
		await expireStaleRuns(tx, now);
		await deleteExpiredHistory(tx, getRetentionCutoff(now, historyDays));
		await deleteOldUsageRecords(tx, now, historyDays);
	});
}
