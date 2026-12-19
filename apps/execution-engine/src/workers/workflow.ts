import {
	cloudRole,
	finishRun,
	getRemainingRuntimeMs,
	pauseRun,
	recordNodeAttempt,
	recordNodeOutput,
	startExecution,
	validateWorkflowExecution,
} from "@nodebase/db";
import {
	addNodeInQueue,
	connection,
	type LoopState,
	NODE_QUEUE_NAME,
	type NodeExecutionConfig,
	type PreviousExecution,
	WORKFLOW_QUEUE_NAME,
	type WorkflowJobPayload,
	type WorkflowNodesWorker,
} from "@nodebase/queue";
import type { WorkflowConnection, WorkflowNode } from "@nodebase/shared";
import {
	getNodeErrorSetting,
	validateErrorConnections,
} from "@nodebase/shared";
import {
	CloudLimit,
	checkGraph,
	IS_CLOUD,
	limits,
} from "@nodebase/shared/cloud";
import {
	DelayedError,
	type Job,
	QueueEvents,
	UnrecoverableError,
	Worker,
} from "bullmq";
import { executeTriggerNode } from "@/executer.js";
import { getLoopItems } from "@/nodes/actions/loop.node.js";
import {
	createWorflowExecutionQuery,
	deleteWorkflowExecutionQuery,
	updateWorkflowStatusQuery,
} from "@/queries/workflow.executions.js";
import {
	getNodeOutput,
	retainExecutionOutputsForWait,
	storeNodeOutput,
} from "@/services/executionStore.js";
import type { TriggerNodeExecutorOutput } from "@/types/nodes.js";
import {
	getResolvedParams,
	handlePreviousNodeExecution,
	nodeExecutionConfig,
} from "@/utils/node.executor.utils.js";
import { nodeRetryOptions } from "@/utils/node-retry.js";
import { broadcastExecutionUpdate } from "@/utils/sse.utils.js";
import {
	recordNodeCompletion,
	recordNodeExecution,
	recordNodeStart,
} from "@/utils/workflow.updates.utils.js";
import { pauseForReview, resumeWorkflowReview } from "./workflow.review.js";

const nodeQueueEvents = new QueueEvents(NODE_QUEUE_NAME, { connection });
await nodeQueueEvents.waitUntilReady();

type WorkflowResult = {
	removeRecord?: boolean;
	success?: boolean;
	nodeFailed?: boolean;
	cancelled?: boolean;
	error?: string;
};

export type WorkflowReviewHandlers = {
	getNextNode: typeof getNextNode;
	executeNodes: typeof handleSequentialNodeExecution;
	finishWorkflow: typeof finishWorkflow;
};

async function startRun(job: Job<WorkflowJobPayload>, token?: string) {
	try {
		const isFreeUser = (await cloudRole(job.data.userId)) === "free";
		checkGraph(job.data.nodes, job.data.connections, isFreeUser);
		await startExecution(job.data);
	} catch (error) {
		if (
			error instanceof CloudLimit &&
			error.code === "busy" &&
			(job.data.triggerType !== "schedule" || job.data.waitCheckpoint)
		) {
			await job.moveToDelayed(Date.now() + 3000, token);
			throw new DelayedError();
		}
		throw error;
	}
}

async function resumeAfterWait(
	job: Job<WorkflowJobPayload>,
	token: string | undefined,
	checkpoint: NonNullable<WorkflowJobPayload["waitCheckpoint"]>,
) {
	await startRun(job, token);
	const { previous, next, pending, ports, failed, error } = checkpoint;
	if (!previous)
		throw new UnrecoverableError(
			"Missing previous execution in wait checkpoint",
		);
	const nodesById = new Map(job.data.nodes.map((node) => [node.id, node]));
	const pendingNodes = pending.map((nodeId) => {
		const node = nodesById.get(nodeId);
		if (!node)
			throw new UnrecoverableError("Missing pending node in wait checkpoint");
		return node;
	});
	await job.updateData({ ...job.data, waitCheckpoint: undefined });
	await handlePreviousNodeExecution({
		...job.data,
		node: previous.node,
		previousNodeExecution: previous,
	});
	const result = await handleSequentialNodeExecution(
		job,
		token,
		next ? nodesById.get(next) : undefined,
		pendingNodes,
		{
			selectedPorts: new Map(ports),
			nodeFailed: failed,
			lastError: error,
		},
	);
	return finishWorkflow(job, result);
}

export const workflowWorker = new Worker(
	WORKFLOW_QUEUE_NAME,
	async (job: Job<WorkflowJobPayload>, token) => {
		if (job.data.triggerType === "schedule" && !job.data.executionId)
			await job.updateData({ ...job.data, executionId: crypto.randomUUID() });

		if (job.data.waitCheckpoint)
			return resumeAfterWait(job, token, job.data.waitCheckpoint);
		const review = await resumeWorkflowReview(job, token, {
			getNextNode,
			executeNodes: handleSequentialNodeExecution,
			finishWorkflow,
		});

		if (review) return review.result;
		await startRun(job, token);
		await recordNodeAttempt(job.data.userId, job.data.executionId);

		console.log(
			`loading workflow: ${job.data.workflowId} via ${job.data.triggerType ?? "unknown"}`,
		);
		await createWorflowExecutionQuery(
			job.data.executionId,
			job.data.userId,
			job.data.workflowId,
		);
		await validateWorkflowExecution(
			job.data.workflowId,
			job.data.userId,
			job.data.nodes,
			job.data.triggerNodeId,
		);
		const globalPendingBranches: WorkflowNode[] = [];
		validateErrorConnections(job.data.nodes, job.data.connections);
		const triggerResult = await handleWorkflowTrigger(job);

		if (!triggerResult?.node || triggerResult?.skipCurrentExecution) {
			return finishWorkflow(job, { removeRecord: true });
		}

		const startNode = getNextNode(
			job.data.connections,
			triggerResult.node,
			job.data.nodes,
			triggerResult.allowedOutputPorts ?? ["default"],
			globalPendingBranches,
		);

		if (!startNode) {
			throw new UnrecoverableError("does not have any action node");
		}

		const nodeExecutionResult = await handleSequentialNodeExecution(
			job,
			token,
			startNode,
			globalPendingBranches,
		);
		return finishWorkflow(job, nodeExecutionResult);
	},
	{ connection, concurrency: 50 },
);

async function finishWorkflow(
	job: Job<WorkflowJobPayload>,
	result: WorkflowResult,
) {
	await finishRun(job.data.executionId);
	if (result?.removeRecord) {
		await deleteWorkflowExecutionQuery(job.data.executionId);
		console.log("workflow was recorded!", job.data.executionId);
		return;
	}

	const status = result.cancelled
		? "cancelled"
		: result.nodeFailed
			? "failed"
			: "success";
	console.log(
		"workflow execution complete for workflow:",
		job.data.workflowId,
		job.data.executionId,
		"status:",
		status,
	);
	await updateWorkflowStatusQuery(
		job.data.executionId,
		status,
		result.cancelled ? "Stopped by human review" : result.error,
	);
	broadcastExecutionUpdate(
		job.data,
		result.nodeFailed
			? {
					type: "workflow:failed",
					error: result.error || "A workflow node failed",
				}
			: {
					type: result.cancelled ? "workflow:cancelled" : "workflow:completed",
					completedAt: new Date(),
				},
	);
	return result;
}

workflowWorker.on(
	"failed",
	async (job: Job<WorkflowJobPayload> | undefined, err: Error) => {
		if (!job?.data.executionId) return;
		await finishRun(job.data.executionId);
		console.error(IS_CLOUD ? err.name : err);

		await updateWorkflowStatusQuery(
			job.data.executionId,
			"failed",
			err.message,
		);
		broadcastExecutionUpdate(job.data, {
			type: "workflow:failed",
			error: err.message,
		});
	},
);

workflowWorker.on("error", (err) => {
	console.error(IS_CLOUD ? err.name : err);
});

type WorkflowTrigger = {
	node?: WorkflowNode;
	skipCurrentExecution?: boolean;
};

const handleWorkflowTrigger = async (
	job: Job<WorkflowJobPayload>,
): Promise<WorkflowTrigger & TriggerNodeExecutorOutput> => {
	const { nodes, triggerNodeId, triggerType } = job.data;
	const nodeExecutionId = crypto.randomUUID();
	if (!triggerType) {
		throw new UnrecoverableError(
			"triggerType is required for workflow execution",
		);
	}

	if (!triggerNodeId) {
		throw new UnrecoverableError("triggerNodeId is required");
	}

	const triggerNode = nodes.find((n) => n.id === triggerNodeId);

	if (!triggerNode) {
		throw new UnrecoverableError(
			`trigger node ${triggerNodeId} not found in workflow nodes`,
		);
	}

	if (triggerType === "schedule") {
		await recordNodeExecution(
			{
				node: triggerNode,
				workflowId: job.data.workflowId,
				executionId: job.data.executionId,
				nodeExecutionId,
				liveUpdates: job.data.liveUpdates,
			},
			null,
		);
		return { node: triggerNode };
	}

	await recordNodeStart({
		node: triggerNode,
		workflowId: job.data.workflowId,
		executionId: job.data.executionId,
		nodeExecutionId,
		liveUpdates: job.data.liveUpdates,
	});

	if (!nodeExecutionId) {
		throw new UnrecoverableError("could not start trigger node execution");
	}

	/* runs the trigger node and also determines if trigger node and workflow should continue executing */

	const nodeExecution = await executeTriggerNode(triggerNode, job);
	if (!nodeExecution?.success) {
		throw new UnrecoverableError("failed to execute trigger node");
	}

	await recordNodeOutput(
		job.data.userId,
		job.data.executionId,
		nodeExecution.output,
	);
	await recordNodeCompletion(
		{
			node: triggerNode,
			workflowId: job.data.workflowId,
			executionId: job.data.executionId,
			nodeExecutionId,
			liveUpdates: job.data.liveUpdates,
		},
		nodeExecution.output,
	);

	return {
		node: triggerNode,
		skipCurrentExecution: nodeExecution.skipCurrentExecution,
		...nodeExecution,
	};
};

const handleSequentialNodeExecution = async (
	job: Job<WorkflowJobPayload>,
	token: string | undefined,
	startNode: WorkflowNode | undefined,
	globalPendingBranches: WorkflowNode[],
	state?: {
		selectedPorts: Map<string, string[]>;
		nodeFailed: boolean;
		lastError?: string;
	},
): Promise<WorkflowResult> => {
	const { nodes, connections, executionId, workflowId, userId } = job.data;

	let currentNode: WorkflowNode | undefined = startNode;
	let previousExecution: PreviousExecution = null;

	/* nodeconfigs is populated when current node is executed and its configs can be passed for the next node execution which is used by worker job configs. */
	let nodeConfigs: NodeExecutionConfig = {};
	let nodeFailed = state?.nodeFailed ?? false;
	let lastError = state?.lastError;
	const selectedPorts =
		state?.selectedPorts ??
		new Map<string, string[]>([[job.data.triggerNodeId, ["default"]]]);

	const isFreeUser = (await cloudRole(userId)) === "free";
	let traversals = 0;
	while (currentNode) {
		if (isFreeUser && ++traversals > limits.attempts * limits.nodes)
			throw new UnrecoverableError("Workflow traversal limit exceeded");
		const node = currentNode;

		const preExecutionResult = await currentNodePreExecution({
			jobData: job.data,
			node: currentNode,
			globalPendingBranches,
			selectedPorts,
		});

		if (preExecutionResult?.skipCurrent) {
			currentNode = preExecutionResult.nextNode;
			continue;
		}

		const remainingRuntimeMs = isFreeUser
			? await getRemainingRuntimeMs(userId, executionId)
			: undefined;
		const nodeJob = await addNodeInQueue(
			{
				node,
				userId,
				executionId,
				workflowId,
				liveUpdates: job.data.liveUpdates,
				nodeData: preExecutionResult?.data,
				previousNodeExecution: previousExecution,
				callerWorkflowIds: job.data.callerWorkflowIds,
				rootId: job.data.rootId ?? executionId,
				childExecutionId:
					node.task === "action.run_workflow" ? crypto.randomUUID() : undefined,
			},
			{
				...nodeConfigs,
				...nodeRetryOptions(
					isFreeUser
						? Math.min(node.settings.retryCount ?? 0, limits.retries)
						: node.settings.retryCount,
				),
			},
		);

		let nodeExecution: WorkflowNodesWorker;
		try {
			nodeExecution = (await nodeJob.waitUntilFinished(
				nodeQueueEvents,
				remainingRuntimeMs,
			)) as WorkflowNodesWorker;
		} catch (error) {
			lastError =
				error instanceof Error ? error.message : "Failed to execute node";
			if (
				getNodeErrorSetting(node.task, node.settings) ===
				"continueRegularOutput"
			) {
				selectedPorts.set(node.id, ["default"]);
				nodeFailed = true;
				currentNode =
					getNextNode(
						connections,
						node,
						nodes,
						["default"],
						globalPendingBranches,
					) ?? globalPendingBranches.pop();
				nodeConfigs = {};
				previousExecution = null;
				continue;
			}
			return { success: false, nodeFailed: true, error: lastError };
		}

		if (nodeExecution.review) {
			await pauseRun(job.data);
			return pauseForReview({
				job,
				token,
				node,
				id: nodeExecution.id,
				request: nodeExecution.review,
				checkpoint: {
					pendingNodeIds: globalPendingBranches.map(({ id }) => id),
					selectedPorts: [...selectedPorts],
					nodeFailed,
					lastError,
				},
			});
		}

		if (nodeExecution.status === "failed") {
			nodeFailed = true;
			lastError = (nodeExecution.output as { error: { message: string } }).error
				.message;
		}
		selectedPorts.set(node.id, nodeExecution.allowedNodePorts);
		nodeConfigs =
			nodeExecution.status === "failed"
				? {}
				: nodeExecutionConfig(node, nodeExecution.output);
		previousExecution = {
			id: nodeExecution.id,
			node: node,
			status: nodeExecution.status,
			output: nodeExecution.output,
		};

		currentNode = getNextNode(
			connections,
			node,
			nodes,
			nodeExecution.allowedNodePorts ?? [],
			globalPendingBranches,
		);

		if (IS_CLOUD && nodeConfigs.delay) {
			const delay = nodeConfigs.delay;
			await pauseRun(job.data, delay);
			await retainExecutionOutputsForWait(executionId, delay);
			const next = currentNode ?? globalPendingBranches.pop();
			await job.updateData({
				...job.data,
				waitCheckpoint: {
					next: next?.id,
					pending: globalPendingBranches.map((n) => n.id),
					ports: [...selectedPorts],
					failed: nodeFailed,
					error: lastError,
					previous: previousExecution,
				},
			});
			await job.moveToDelayed(Date.now() + delay, token);
			throw new DelayedError();
		}
		if (!currentNode) {
			if (globalPendingBranches.length > 0) {
				currentNode = globalPendingBranches.pop();
				nodeConfigs = {};
				previousExecution = null;
			} else {
				if (previousExecution?.status === "waiting") {
					await handlePreviousNodeExecution({
						workflowId,
						executionId,
						node: previousExecution.node,
						liveUpdates: job.data.liveUpdates,
						previousNodeExecution: previousExecution,
					});
				}
			}
		}
	}

	return { success: !nodeFailed, nodeFailed, error: lastError };
};

const getNextNode = (
	connections: WorkflowConnection[],
	currentNode: WorkflowNode,
	allNodes: WorkflowNode[],
	allowedPorts: string[],
	pendingBranches: WorkflowNode[],
): WorkflowNode | undefined => {
	const outgoing = connections.filter(
		(c) =>
			c.sourceId === currentNode.id &&
			(allowedPorts.length === 0 || allowedPorts.includes(c.sourcePort)),
	);

	if (outgoing.length === 0) return undefined;

	const nextNodes = outgoing
		.map((c) => allNodes.find((n) => n.id === c.targetId))
		.filter((n): n is WorkflowNode => n !== undefined);

	if (nextNodes.length === 0) return undefined;

	nextNodes.sort((a, b) => b.positionY - a.positionY);

	pendingBranches.push(...nextNodes.slice(0, -1));

	return nextNodes.pop();
};

type CurrentNodePreExecution = {
	selectedPorts: Map<string, string[]>;
	jobData: WorkflowJobPayload;
	node: WorkflowNode | undefined;
	globalPendingBranches: WorkflowNode[];
	previousExecution?: PreviousExecution;
};

type CurrentNodePreExecutionResult = {
	skipCurrent: boolean;
	nextNode?: WorkflowNode;
	data?: {
		inputNodeNames?: string[];
		loopState?: LoopState;
	};
};

const currentNodePreExecution = async ({
	jobData,
	node,
	globalPendingBranches,
	selectedPorts,
}: CurrentNodePreExecution): Promise<
	CurrentNodePreExecutionResult | undefined
> => {
	if (!node) return undefined;

	if (node.task === "action.merge") {
		const reachable = (id: string, visited = new Set<string>()): boolean => {
			if (id === jobData.triggerNodeId) return true;
			if (visited.has(id)) return false;
			const nextVisited = new Set(visited).add(id);
			return jobData.connections.some(
				(edge) =>
					edge.targetId === id &&
					(!selectedPorts.has(edge.sourceId) ||
						selectedPorts.get(edge.sourceId)?.includes(edge.sourcePort)) &&
					reachable(edge.sourceId, nextVisited),
			);
		};
		const incomingConnections = jobData.connections.filter(
			(c) =>
				c.targetId === node.id &&
				reachable(c.sourceId) &&
				(!selectedPorts.has(c.sourceId) ||
					selectedPorts.get(c.sourceId)?.includes(c.sourcePort)),
		);

		const inputNodes = jobData.nodes.filter((n) =>
			incomingConnections.some((c) => c.sourceId === n.id),
		);

		const inputNodeNames = inputNodes.map((n) => n.name);

		const allInputsExist =
			inputNodes.length > 0 &&
			inputNodes.every((input) => selectedPorts.has(input.id));

		if (!allInputsExist) {
			return {
				skipCurrent: true,
				nextNode: globalPendingBranches.pop(),
			};
		}

		return {
			skipCurrent: false,
			data: { inputNodeNames },
		};
	}

	if (node.task === "action.loop") {
		const existingState = (await getNodeOutput(
			jobData.executionId,
			node.name,
		)) as LoopState | null;

		if (existingState?.done) {
			return {
				skipCurrent: false,
				data: { loopState: existingState },
			};
		}

		if (existingState?._items) {
			const nextIndex = existingState._index + 1;
			const done = nextIndex >= existingState._items.length;
			const updatedState: LoopState = {
				_index: nextIndex,
				_items: existingState._items,
				done,
			};
			await storeNodeOutput(jobData.executionId, node.name, updatedState);
			return {
				skipCurrent: false,
				data: { loopState: updatedState },
			};
		}

		const params = await getResolvedParams(node, jobData.executionId);
		const rawValue = params.field?.value;

		const items = getLoopItems(rawValue);
		if (
			items.length > limits.loop &&
			(await cloudRole(jobData.userId)) === "free"
		)
			throw new UnrecoverableError("Cloud loop limit exceeded");

		if (!items || items.length === 0) {
			const emptyState: LoopState = {
				_index: 0,
				_items: [],
				done: true,
			};
			await storeNodeOutput(jobData.executionId, node.name, emptyState);
			return {
				skipCurrent: false,
				data: { loopState: emptyState },
			};
		}

		const initialState: LoopState = {
			_index: 0,
			_items: items,
			done: false,
		};
		await storeNodeOutput(jobData.executionId, node.name, initialState);
		return {
			skipCurrent: false,
			data: { loopState: initialState },
		};
	}

	return { skipCurrent: false };
};
