import { checkSize, IS_CLOUD } from "@nodebase/shared/cloud";
import { eq } from "drizzle-orm";
import {
	credentialsTable,
	userWorkflowsTable,
	workflowConnectionsTable,
	workflowNodesTable,
} from "../db/schema.js";
import { db } from "../index.js";
import {
	acquireUsageLock,
	type CloudTransaction,
	cloudRole,
} from "./usage-access.js";

type Resource = "workflows" | "credentials" | "nodes" | "connections";

async function countResource(
	tx: CloudTransaction,
	owner: string,
	resource: Resource,
	workflowId?: string,
) {
	if (resource === "workflows") {
		return tx.$count(userWorkflowsTable, eq(userWorkflowsTable.userId, owner));
	}
	if (resource === "credentials") {
		return tx.$count(credentialsTable, eq(credentialsTable.userId, owner));
	}
	if (!workflowId) throw new Error("Workflow ID is required.");
	if (resource === "nodes") {
		return tx.$count(
			workflowNodesTable,
			eq(workflowNodesTable.workflowId, workflowId),
		);
	}
	return tx.$count(
		workflowConnectionsTable,
		eq(workflowConnectionsTable.workflowId, workflowId),
	);
}

export async function checkResource(
	tx: CloudTransaction,
	owner: string,
	resource: Resource,
	workflowId?: string,
) {
	if (!IS_CLOUD) return;
	await acquireUsageLock(tx, owner);
	if ((await cloudRole(owner, tx)) !== "free") return;
	const currentCount = await countResource(tx, owner, resource, workflowId);
	checkSize(resource, currentCount + 1);
}
export function guardedInsert<T>(
	owner: string,
	resource: Resource,
	workflowId: string | undefined,
	insert: (tx: CloudTransaction | typeof db) => Promise<T>,
) {
	if (!IS_CLOUD) return insert(db);
	return db.transaction(async (tx) => {
		await checkResource(tx, owner, resource, workflowId);
		return insert(tx);
	});
}
