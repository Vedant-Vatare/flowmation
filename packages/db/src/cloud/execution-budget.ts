import {
	CloudLimit,
	checkSize,
	IS_CLOUD,
	limits,
} from "@nodebase/shared/cloud";
import { and, eq, sql } from "drizzle-orm";
import { cloudMonthly, cloudRuns } from "../db/schema.js";
import { db } from "../index.js";
import { type CloudTransaction, cloudRole } from "./usage-access.js";
import { period } from "./usage-summary.js";

async function recordMonthlyAttempt(tx: CloudTransaction, owner: string) {
	const [monthly] = await tx
		.insert(cloudMonthly)
		.values({ key: period().month + owner, attempts: 1 })
		.onConflictDoUpdate({
			target: cloudMonthly.key,
			set: { attempts: sql`${cloudMonthly.attempts} + 1` },
		})
		.returning({ attempts: cloudMonthly.attempts });
	if (!monthly) throw new Error("Could not update monthly execution usage.");
	checkSize("monthlyAttempts", monthly.attempts);
}

export function recordNodeAttempt(userId: string, executionId: string) {
	return budget(userId, executionId, true);
}

export function recordNodeOutput(
	userId: string,
	executionId: string,
	output: unknown,
) {
	return budget(userId, executionId, false, output);
}

export function getRemainingRuntimeMs(userId: string, executionId: string) {
	return budget(userId, executionId);
}

export async function budget(
	owner: string,
	id: string,
	countAttempt = false,
	output?: unknown,
) {
	if (!IS_CLOUD) return;
	return db.transaction(async (tx) => {
		const isFreeUser = (await cloudRole(owner, tx)) === "free";
		const [execution] = await tx
			.select()
			.from(cloudRuns)
			.where(and(eq(cloudRuns.id, id), eq(cloudRuns.owner, owner)))
			.for("update");
		if (
			!execution ||
			execution.state !== "active" ||
			(execution.expires && execution.expires.getTime() <= Date.now())
		)
			throw new CloudLimit("stopped", "Execution stopped or timed out.");
		if (!isFreeUser) return;
		if (!execution.since)
			throw new CloudLimit("stopped", "Execution start time is missing.");
		const deadline =
			execution.expires?.getTime() ??
			execution.since.getTime() + limits.runtime;
		if (deadline <= Date.now())
			throw new CloudLimit("runtime", "Execution timed out.");
		const outputBytes = Buffer.byteLength(JSON.stringify(output) ?? "");
		const totalOutputBytes = execution.bytes + outputBytes;
		checkSize("output", outputBytes);
		checkSize("runBytes", totalOutputBytes);
		const attempts = execution.attempts + Number(countAttempt);
		if (countAttempt) {
			checkSize("attempts", attempts);
			await recordMonthlyAttempt(tx, owner);
		}
		if (countAttempt || outputBytes > 0)
			await tx
				.update(cloudRuns)
				.set({ attempts, bytes: totalOutputBytes })
				.where(eq(cloudRuns.id, id));
		return Math.max(1, deadline - Date.now());
	});
}
