import {
	CloudLimit,
	checkSize,
	IS_CLOUD,
	limits,
} from "@nodebase/shared/cloud";
import { and, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { cloudMonthly, cloudRuns } from "../db/schema.js";
import { db } from "../index.js";
import {
	acquireUsageLock,
	type CloudTransaction,
	cloudRole,
} from "./usage-access.js";
import { getExecutionCounts, period } from "./usage-summary.js";

const QUEUE_RESERVATION_MS = 10 * 60 * 1000;

export type ExecutionRequest = {
	executionId: string;
	userId: string;
	callerWorkflowIds?: string[];
	rootId?: string;
};

type ExecutionCounts = Awaited<ReturnType<typeof getExecutionCounts>>;

async function checkNewExecutionLimits(
	tx: CloudTransaction,
	run: ExecutionRequest,
	usage: ExecutionCounts,
	reservedRunCount: number,
	hasReservation: boolean,
) {
	const currentPeriod = period();
	const monthly = await tx.query.cloudMonthly.findFirst({
		where: eq(cloudMonthly.key, currentPeriod.month + run.userId),
		columns: { attempts: true },
	});
	if (monthly && monthly.attempts >= limits.monthlyAttempts) {
		throw new CloudLimit(
			"monthlyAttempts",
			`Monthly step limit reached. Try again after ${currentPeriod.nextMonth}`,
			429,
			currentPeriod.nextMonth,
		);
	}

	const resetTimes = {
		monthly: currentPeriod.nextMonth,
		daily: currentPeriod.nextDay,
		minute: new Date(Date.now() + 60 * 1000).toISOString(),
	};
	for (const key of ["monthly", "daily", "minute"] as const) {
		if (usage[key] + reservedRunCount >= limits[key]) {
			const resetAt = resetTimes[key];
			throw new CloudLimit(
				key,
				`Cloud ${key} execution limit reached. Try again after ${resetAt}.`,
				429,
				resetAt,
			);
		}
	}

	checkSize("depth", run.callerWorkflowIds?.length ?? 0);
	if (!run.rootId || hasReservation) return;
	const children = await tx.$count(
		cloudRuns,
		and(eq(cloudRuns.root, run.rootId), ne(cloudRuns.id, cloudRuns.root)),
	);
	checkSize("children", children + 1);
}

async function getExistingRun(
	tx: CloudTransaction,
	run: ExecutionRequest,
	isStarting: boolean,
) {
	const { userId: owner, executionId: id } = run;
	const [existingRun] = await tx
		.select()
		.from(cloudRuns)
		.where(eq(cloudRuns.id, id))
		.for("update");
	if (
		existingRun &&
		(existingRun.owner !== owner ||
			existingRun.state === "done" ||
			(existingRun.expires && existingRun.expires <= new Date()))
	)
		throw new CloudLimit("expired", "Execution expired or stopped.");
	if (existingRun && !isStarting)
		throw new CloudLimit("duplicate", "Execution already submitted.", 409);
	if (existingRun?.state === "active")
		throw new CloudLimit("interrupted", "Execution already started.");

	return existingRun;
}

async function checkExecutionCapacity(
	tx: CloudTransaction,
	state: "active" | "queued",
	usage?: ExecutionCounts,
) {
	const isStarting = state === "active";
	const globalCount = await tx.$count(
		cloudRuns,
		and(
			eq(cloudRuns.state, state),
			or(isNull(cloudRuns.expires), gt(cloudRuns.expires, sql`now()`)),
		),
	);
	const globalLimit = isStarting ? limits.globalRunning : limits.globalQueued;
	const userLimitReached =
		usage !== undefined &&
		(isStarting
			? usage.running >= limits.running
			: usage.queued >= limits.queued);
	if (globalCount >= globalLimit || userLimitReached)
		throw new CloudLimit(
			"busy",
			"Execution capacity reached. Try again shortly.",
		);
}

function getRunExpiry(
	now: Date,
	isStarting: boolean,
	isFreeUser: boolean,
	elapsedMs: number,
) {
	if (!isStarting) return new Date(now.getTime() + QUEUE_RESERVATION_MS);
	if (!isFreeUser) return null;
	const remainingRuntime = limits.runtime - elapsedMs;
	if (remainingRuntime <= 0)
		throw new CloudLimit("runtime", "Execution time exceeded.");
	return new Date(now.getTime() + remainingRuntime);
}

export function reserveExecution(run: ExecutionRequest) {
	return admit(run);
}

export function startExecution(run: ExecutionRequest) {
	return admit(run, true);
}

export async function admit(run: ExecutionRequest, isStarting = false) {
	if (!IS_CLOUD) return false;
	if (process.env.FLOWMATION_PAUSE_EXECUTIONS === "true")
		throw new CloudLimit("maintenance", "Cloud execution is paused.", 429);
	const { userId: owner, executionId: id } = run;
	return db.transaction(async (tx) => {
		await acquireUsageLock(tx, "cloud-capacity");
		await acquireUsageLock(tx, owner);
		const isFreeUser = (await cloudRole(owner, tx)) === "free";
		const existingRun = await getExistingRun(tx, run, isStarting);
		const state = isStarting ? "active" : "queued";
		const usage = isFreeUser ? await getExecutionCounts(tx, owner) : undefined;
		await checkExecutionCapacity(tx, state, usage);
		if (usage && !existingRun?.started) {
			const reservedRunCount = isStarting ? 0 : usage.queued;
			await checkNewExecutionLimits(
				tx,
				run,
				usage,
				reservedRunCount,
				Boolean(existingRun),
			);
		}
		const now = new Date();
		const expires = getRunExpiry(
			now,
			isStarting,
			isFreeUser,
			existingRun?.elapsed ?? 0,
		);
		const values = {
			state,
			since: now,
			started: existingRun?.started ?? (isStarting ? now : null),
			expires,
		};
		await tx
			.insert(cloudRuns)
			.values({ ...values, id, owner, root: run.rootId ?? id })
			.onConflictDoUpdate({ target: cloudRuns.id, set: values });
		return isFreeUser;
	});
}
