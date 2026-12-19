import {
	CloudLimit,
	checkSize,
	IS_CLOUD,
	limits,
} from "@nodebase/shared/cloud";
import { and, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { cloudRuns } from "../db/schema.js";
import { db } from "../index.js";
import type { ExecutionRequest } from "./execution-admission.js";
import { acquireUsageLock, cloudRole } from "./usage-access.js";

const WAIT_RESUME_GRACE_MS = 10 * 60 * 1000;

export async function finishRun(id: string) {
	if (IS_CLOUD && id)
		await db
			.update(cloudRuns)
			.set({ state: "done", expires: null })
			.where(eq(cloudRuns.id, id));
}

function getPauseExpiry(
	nowMs: number,
	delayMs: number | undefined,
	isFreeUser: boolean,
) {
	if (delayMs === undefined)
		return isFreeUser ? new Date(nowMs + limits.review) : null;
	const resumeDeadline = new Date(nowMs + delayMs + WAIT_RESUME_GRACE_MS);
	if (
		!Number.isSafeInteger(delayMs) ||
		delayMs <= 0 ||
		!Number.isFinite(resumeDeadline.getTime())
	) {
		throw new CloudLimit("wait", "Invalid wait duration.", 400);
	}
	return resumeDeadline;
}

export async function pauseRun(run: ExecutionRequest, delayMs?: number) {
	if (!IS_CLOUD) return;
	await db.transaction(async (tx) => {
		const owner = run.userId;
		await acquireUsageLock(tx, owner);
		const isFreeUser = (await cloudRole(owner, tx)) === "free";
		if (isFreeUser) {
			const pausedCount = await tx.$count(
				cloudRuns,
				and(
					eq(cloudRuns.owner, owner),
					inArray(cloudRuns.state, ["wait", "review"]),
					or(isNull(cloudRuns.expires), gt(cloudRuns.expires, sql`now()`)),
				),
			);
			checkSize("paused", pausedCount + 1);
		}
		const [execution] = await tx
			.select()
			.from(cloudRuns)
			.where(and(eq(cloudRuns.id, run.executionId), eq(cloudRuns.owner, owner)))
			.for("update");
		const now = Date.now();
		if (
			!execution?.since ||
			execution.state !== "active" ||
			(execution.expires && execution.expires.getTime() <= now)
		)
			throw new CloudLimit("stopped", "Execution stopped.");
		const expires = getPauseExpiry(now, delayMs, isFreeUser);
		const totalWaitMs = execution.waited + (delayMs ?? 0);
		if (isFreeUser) checkSize("wait", totalWaitMs);
		const activeRuntimeMs = execution.elapsed + now - execution.since.getTime();
		await tx
			.update(cloudRuns)
			.set({
				state: delayMs ? "wait" : "review",
				waited: isFreeUser ? totalWaitMs : 0,
				elapsed: isFreeUser ? activeRuntimeMs : 0,
				expires,
			})
			.where(eq(cloudRuns.id, execution.id));
	});
}
