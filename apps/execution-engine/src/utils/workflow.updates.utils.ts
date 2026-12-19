import { recordNodeOutput } from "@nodebase/db";
import type { NodeJobPayload } from "@nodebase/queue";
import { IS_CLOUD } from "@nodebase/shared/cloud";
import {
	completeNodeExecutionQuery,
	createNodeExecutionQuery,
	createNodeExecutionRecordQuery,
	NodeExecutionFailedQuery,
} from "@/queries/workflow.executions.js";
import { storeNodeOutput } from "@/services/executionStore.js";
import { broadcastExecutionUpdate } from "./sse.utils.js";

export const recordNodeStart = async (jobData: NodeJobPayload) => {
	if (!jobData.nodeExecutionId)
		throw new Error("node execution cannot be undefined");

	const executionId = await createNodeExecutionQuery(
		jobData.workflowId,
		jobData.node.id,
		jobData.nodeExecutionId,
		jobData.executionId,
	);
	broadcastExecutionUpdate(jobData, {
		type: "node:started",
		nodeExecutionId: jobData.nodeExecutionId,
		workflowNodeId: jobData.node.id,
		task: jobData.node.task,
		startedAt: new Date(),
	});

	return executionId;
};

export const recordNodeCompletion = async (
	jobData: NodeJobPayload,
	nodeOutput: unknown,
) => {
	if (!jobData.nodeExecutionId)
		throw new Error("node execution cannot be undefined");

	const nodeDbUpdate = completeNodeExecutionQuery(
		jobData.nodeExecutionId,
		nodeOutput,
	);
	const saveToStore = storeNodeOutput(
		jobData.executionId,
		jobData.node.name,
		nodeOutput,
	);
	broadcastExecutionUpdate(jobData, {
		type: "node:completed",
		nodeExecutionId: jobData.nodeExecutionId,
		workflowNodeId: jobData.node.id,
		task: jobData.node.task,
		output: nodeOutput,
		completedAt: new Date(),
	});

	await Promise.all([nodeDbUpdate, saveToStore]);
};

export const recordNodeExecutionFailed = async (
	jobData: NodeJobPayload,
	error: unknown,
	finalAttempt = true,
	errorOutput?: unknown,
) => {
	let nodeOutput =
		errorOutput ??
		(finalAttempt && jobData.node.settings?.alwaysOutputData
			? jobData.node.settings?.fallbackOutputData
			: error);
	if (!jobData.nodeExecutionId)
		throw new Error("node execution cannot be undefined");

	if (IS_CLOUD && jobData.userId) {
		try {
			await recordNodeOutput(jobData.userId, jobData.executionId, nodeOutput);
		} catch {
			nodeOutput = "Execution stopped or output limit exceeded.";
		}
	}
	const nodeDbUpdate = NodeExecutionFailedQuery(
		jobData.nodeExecutionId,
		nodeOutput,
	);
	if (!finalAttempt) {
		await nodeDbUpdate;
		return;
	}

	const saveToStore = storeNodeOutput(
		jobData.executionId,
		jobData.node.name,
		nodeOutput,
	);

	broadcastExecutionUpdate(jobData, {
		type: "node:failed",
		nodeExecutionId: jobData.nodeExecutionId,
		workflowNodeId: jobData.node.id,
		task: jobData.node.task,
		error,
		completedAt: new Date(),
	});

	await Promise.all([nodeDbUpdate, saveToStore]);
};

// directly marking node as executed without start record.
export const recordNodeExecution = async (
	jobData: NodeJobPayload,
	nodeOutput: unknown,
) => {
	const saveToDB = createNodeExecutionRecordQuery(
		jobData.workflowId,
		jobData.node.id,
		jobData.executionId,
		nodeOutput,
	);
	const saveToStore = storeNodeOutput(
		jobData.executionId,
		jobData.node.name,
		nodeOutput,
	);
	broadcastExecutionUpdate(jobData, {
		type: "node:completed",
		nodeExecutionId: jobData.nodeExecutionId,
		workflowNodeId: jobData.node.id,
		task: jobData.node.task,
		output: nodeOutput,
		completedAt: new Date(),
	});

	await Promise.all([saveToDB, saveToStore]);
};
