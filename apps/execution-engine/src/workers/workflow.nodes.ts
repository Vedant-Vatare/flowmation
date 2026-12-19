import { recordNodeAttempt, recordNodeOutput } from "@nodebase/db";
import {
	connection,
	NODE_QUEUE_NAME,
	type NodeJobPayload,
	type WorkflowNodesWorker,
} from "@nodebase/queue";
import { getNodeErrorSetting } from "@nodebase/shared";
import { CloudLimit, IS_CLOUD, limits } from "@nodebase/shared/cloud";
import { type Job, UnrecoverableError, Worker } from "bullmq";
import { executeNode } from "@/executer.js";
import { withCloudNetwork } from "@/services/cloud-network.js";
import { storeNodeOutput } from "@/services/executionStore.js";
import type { NodeExecutorOutput } from "@/types/nodes.js";
import { handlePreviousNodeExecution } from "@/utils/node.executor.utils.js";
import { isFinalNodeFailure, nodeFailure } from "@/utils/node-retry.js";
import {
	DEFAULT_NODE_TIMEOUT_MS,
	runWithNodeTimeout,
} from "@/utils/node-timeout.js";
import {
	recordNodeCompletion,
	recordNodeExecutionFailed,
	recordNodeStart,
} from "@/utils/workflow.updates.utils.js";

async function beginNodeAttempt(userId: string, executionId: string) {
	if (!IS_CLOUD) return;
	if (!userId) throw new UnrecoverableError("Execution owner unavailable");
	try {
		return await recordNodeAttempt(userId, executionId);
	} catch (error) {
		throw new UnrecoverableError(
			error instanceof CloudLimit
				? error.message
				: "Could not verify execution budget",
		);
	}
}

function getNodeFailure(error: unknown, executorSucceeded: boolean) {
	if (error instanceof CloudLimit) return new UnrecoverableError(error.message);
	if (executorSucceeded)
		return new UnrecoverableError(
			"Node completed but its result could not be recorded",
		);
	return error instanceof Error ? error : new Error("Failed to execute node");
}

function getNodeTimeoutMs(
	configuredTimeoutMs: number | undefined,
	remainingRuntimeMs: number | undefined,
) {
	if (remainingRuntimeMs === undefined)
		return configuredTimeoutMs ?? DEFAULT_NODE_TIMEOUT_MS;
	return Math.min(
		remainingRuntimeMs,
		limits.nodeTime,
		configuredTimeoutMs || limits.nodeTime,
	);
}

export const workflowNodesWorker = new Worker(
	NODE_QUEUE_NAME,
	async (
		job: Job<NodeJobPayload>,
		_token,
		signal,
	): Promise<WorkflowNodesWorker> => {
		const userId = job.data.userId ?? "";
		const remainingRuntimeMs = await beginNodeAttempt(
			userId,
			job.data.executionId,
		);
		const isFreeUser = remainingRuntimeMs !== undefined;
		if (job.attemptsMade === 0) await handlePreviousNodeExecution(job.data);

		const nodeExecutionId = crypto.randomUUID();
		await job.updateData({ ...job.data, nodeExecutionId });

		await recordNodeStart(job.data);

		let executionResponse: NodeExecutorOutput;
		let executorSucceeded = false;
		try {
			const jobId = job.id;

			if (!jobId) throw new UnrecoverableError("Node job ID is unavailable");

			if (!signal)
				throw new UnrecoverableError("Node cancellation signal is unavailable");

			executionResponse = await runWithNodeTimeout({
				run: (signal) =>
					withCloudNetwork(userId, signal, isFreeUser, () =>
						executeNode(job.data),
					),
				timeoutMs: getNodeTimeoutMs(
					job.data.node.settings.timeout,
					remainingRuntimeMs,
				),
				signal,
				cancel: (reason) => {
					workflowNodesWorker.cancelJob(jobId, reason);
				},
			});

			if (!executionResponse?.success) {
				throw nodeFailure(executionResponse);
			}
			await recordNodeOutput(
				userId,
				job.data.executionId,
				executionResponse.review ?? executionResponse.output,
			);
			executorSucceeded = true;
			if (executionResponse.review) {
				return {
					id: nodeExecutionId,
					status: "waiting",
					allowedNodePorts: [],
					review: executionResponse.review,
				};
			}
			const allowedNodePorts = getNodeOutputPorts(executionResponse);

			if (executionResponse?.status !== "waiting") {
				await recordNodeCompletion(job.data, executionResponse.output);
			} else {
				/* store the node completion in the cache store only so other nodes can view its execution */
				await storeNodeOutput(
					job.data.executionId,
					job.data.node.name,
					executionResponse.output,
				);
			}

			return {
				id: nodeExecutionId,
				output: executionResponse.output,
				allowedNodePorts: allowedNodePorts,
				status: executionResponse.status ?? "completed",
			};
		} catch (error) {
			const failure = getNodeFailure(error, executorSucceeded);
			const finalAttempt = isFinalNodeFailure(
				failure,
				job.attemptsMade,
				job.opts.attempts,
			);
			let errorOutput:
				| {
						error: {
							message: string;
							nodeName: string;
							nodeId: string;
							attempts: number;
						};
				  }
				| undefined;

			if (!executorSucceeded) {
				if (finalAttempt) {
					const errorSetting = getNodeErrorSetting(
						job.data.node.task,
						job.data.node.settings,
					);
					if (errorSetting === "continueErrorOutput") {
						errorOutput = {
							error: {
								message: failure.message,
								nodeName: job.data.node.name,
								nodeId: job.data.node.id,
								attempts: job.attemptsMade + 1,
							},
						};
					}
				}
			}
			try {
				await recordNodeExecutionFailed(
					job.data,
					failure.message,
					finalAttempt,
					errorOutput,
				);
			} catch {
				throw new UnrecoverableError("Failed to record node attempt");
			}
			if (errorOutput) {
				return {
					id: nodeExecutionId,
					status: "failed",
					output: errorOutput,
					allowedNodePorts: ["error"],
				};
			}
			throw failure;
		}
	},
	{ connection, concurrency: 10 },
);

workflowNodesWorker.on(
	"failed",
	async (job: Job<NodeJobPayload> | undefined, err: Error) => {
		if (!job?.data.nodeExecutionId) return;
		console.error(IS_CLOUD ? err.name : err);
	},
);

workflowNodesWorker.on("error", (err) => {
	console.error(IS_CLOUD ? err.name : err);
});

export const getNodeOutputPorts = (
	executionResult: NodeExecutorOutput,
): string[] => {
	const outputPorts = executionResult?.allowedOutputPorts;
	return outputPorts?.length
		? outputPorts.filter((port) => port !== "error")
		: ["default"];
};
