import {
	cloudRole,
	db,
	eq,
	finishRun,
	reserveExecution,
	userWorkflowsTable,
	workflowExecutionTable,
	workflowSnapshotsTable,
} from "@nodebase/db";
import { addWorkflowInQueue, type WorkflowTriggerType } from "@nodebase/queue";
import { checkGraph, limits } from "@nodebase/shared/cloud";
import createHttpError from "http-errors";
import { nanoid } from "nanoid";
import { limitRequests } from "./auth-rate-limit.js";

const WORKFLOW_NAME_MAX_LENGTH = 255;

export const createUniqueWorkflowName = (name: string): string => {
	const suffix = nanoid(5);
	const baseName = name.trim() || "Untitled Workflow";
	const truncatedName = Array.from(baseName)
		.slice(0, WORKFLOW_NAME_MAX_LENGTH - suffix.length)
		.join("")
		.trimEnd();

	return `${truncatedName}${suffix}`;
};

type ExecutionData = {
	executionId?: string;
	workflowId: string;
	userId: string;
	triggerNodeId: string;
	triggerType: WorkflowTriggerType;
	triggerData: unknown;
	liveUpdates?: boolean;
};

export const enqueueWorkflow = async (
	executionData: ExecutionData,
	publishedSnapshot?: Pick<
		typeof workflowSnapshotsTable.$inferSelect,
		"nodes" | "connections"
	>,
) => {
	const workflowData = await db.query.userWorkflowsTable.findFirst({
		where: eq(userWorkflowsTable.id, executionData.workflowId),
	});

	if (!workflowData) throw createHttpError.NotFound("Workflow not found");

	if (workflowData.userId !== executionData.userId)
		throw createHttpError.Unauthorized();

	const snapshot =
		publishedSnapshot ??
		(
			await db
				.select()
				.from(workflowSnapshotsTable)
				.where(eq(workflowSnapshotsTable.workflowId, executionData.workflowId))
		)[0];

	if (!snapshot) {
		throw createHttpError.BadRequest(
			"Workflow not published. Please publish the workflow before executing.",
		);
	}

	if (
		snapshot.nodes.some(
			(node) =>
				node.id === executionData.triggerNodeId &&
				node.task === "trigger.called_by_workflow",
		)
	) {
		throw createHttpError.BadRequest("This trigger requires a workflow call");
	}

	const isWebhook = executionData.triggerType === "webhook";
	if (
		isWebhook &&
		!snapshot.nodes.some(
			(node) =>
				node.id === executionData.triggerNodeId &&
				node.type === "trigger" &&
				!node.settings.disabled,
		)
	) {
		throw createHttpError.NotFound("Inactive trigger");
	}
	const isFreeUser = (await cloudRole(executionData.userId)) === "free";
	checkGraph(snapshot.nodes, snapshot.connections, isFreeUser);
	if (isFreeUser && isWebhook) await checkWebhookRateLimits(executionData);

	const executionId = executionData.executionId ?? crypto.randomUUID();
	await reserveExecution({ userId: executionData.userId, executionId });
	let executionCreated = false;
	try {
		const [workflowExecution] = await db
			.insert(workflowExecutionTable)
			.values({
				id: executionId,
				workflowId: executionData.workflowId,
				status: "running",
				userId: executionData.userId,
			})
			.returning({ id: workflowExecutionTable.id });

		if (!workflowExecution)
			throw createHttpError.InternalServerError(
				"Could not create workflow execution",
			);

		executionCreated = true;
		await addWorkflowInQueue({
			nodes: snapshot.nodes,
			connections: snapshot.connections,
			...executionData,
			executionId: workflowExecution.id,
		});
		return workflowExecution.id;
	} catch (error) {
		await finishRun(executionId);
		if (executionCreated)
			await db
				.delete(workflowExecutionTable)
				.where(eq(workflowExecutionTable.id, executionId));
		throw error;
	}
};

async function checkWebhookRateLimits({
	triggerNodeId,
	userId,
}: ExecutionData) {
	await limitRequests(`hook:endpoint:${triggerNodeId}`, limits.endpoint, 60);
	await limitRequests(`hook:user:${userId}`, limits.webhooks, 60);
}
