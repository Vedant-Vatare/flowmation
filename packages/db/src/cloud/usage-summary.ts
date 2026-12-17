import { limits } from "@nodebase/shared/cloud";
import {
	and,
	eq,
	gt,
	gte,
	inArray,
	isNull,
	ne,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import {
	cloudMonthly,
	cloudRuns,
	credentialsTable,
	userWorkflowsTable,
} from "../db/schema.js";
import { db } from "../index.js";
import { type CloudTransaction, cloudRole } from "./usage-access.js";

export function period(now = new Date()) {
	const day = now.toISOString().slice(0, 10);
	const month = day.slice(0, 7);
	return {
		month,
		day,
		nextMonth: new Date(
			Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
		).toISOString(),
		nextDay: new Date(Date.parse(day) + 24 * 60 * 60 * 1000).toISOString(),
	};
}

const countRunsWhere = (condition: SQL | undefined) =>
	sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

export async function getCloudCapacity() {
	const [capacity] = await db
		.select({
			running: countRunsWhere(eq(cloudRuns.state, "active")),
			queued: countRunsWhere(eq(cloudRuns.state, "queued")),
			paused: countRunsWhere(inArray(cloudRuns.state, ["wait", "review"])),
			database_bytes: sql<string>`pg_database_size(current_database())`,
		})
		.from(cloudRuns)
		.where(ne(cloudRuns.state, "done"));
	return capacity;
}

export async function getExecutionCounts(
	tx: CloudTransaction | typeof db,
	owner: string,
) {
	const currentPeriod = period();
	const unexpired = or(
		isNull(cloudRuns.expires),
		gt(cloudRuns.expires, sql`now()`),
	);
	const [usage] = await tx
		.select({
			monthly: countRunsWhere(
				gte(cloudRuns.started, new Date(`${currentPeriod.month}-01T00:00:00Z`)),
			),
			daily: countRunsWhere(
				gte(cloudRuns.started, new Date(`${currentPeriod.day}T00:00:00Z`)),
			),
			minute: countRunsWhere(
				gt(cloudRuns.started, sql`now() - interval '1 minute'`),
			),
			queued: countRunsWhere(
				and(eq(cloudRuns.state, "queued"), gt(cloudRuns.expires, sql`now()`)),
			),
			running: countRunsWhere(and(eq(cloudRuns.state, "active"), unexpired)),
			paused: countRunsWhere(
				and(inArray(cloudRuns.state, ["wait", "review"]), unexpired),
			),
		})
		.from(cloudRuns)
		.where(eq(cloudRuns.owner, owner));
	if (!usage) throw new Error("Could not count execution usage.");
	return usage;
}

export async function cloudUsage(owner: string) {
	const role = await cloudRole(owner);
	if (role !== "free") return { role };
	const currentPeriod = period();
	const [workflows, credentials, monthly, executionCounts] = await Promise.all([
		db.$count(userWorkflowsTable, eq(userWorkflowsTable.userId, owner)),
		db.$count(credentialsTable, eq(credentialsTable.userId, owner)),
		db.query.cloudMonthly.findFirst({
			where: eq(cloudMonthly.key, currentPeriod.month + owner),
			columns: { attempts: true },
		}),
		getExecutionCounts(db, owner),
	]);
	return {
		role,
		limits,
		used: {
			workflows,
			credentials,
			monthlyAttempts: monthly?.attempts ?? 0,
			...executionCounts,
		},
		resetAt: currentPeriod.nextMonth,
		dailyResetAt: currentPeriod.nextDay,
	};
}
