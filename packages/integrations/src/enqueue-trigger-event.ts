import { createHash, randomUUID } from "node:crypto";
import { finishRun, reserveExecution } from "@nodebase/db";
import { addWorkflowInQueue, type WorkflowJobPayload } from "@nodebase/queue";
import { CloudLimit } from "@nodebase/shared/cloud";
import {
	acceptTriggerEvent,
	claimTriggerEvent,
	releaseTriggerEvent,
} from "./webhook-utils.js";

type TriggerEvent = Pick<
	WorkflowJobPayload,
	| "workflowId"
	| "triggerNodeId"
	| "userId"
	| "triggerData"
	| "nodes"
	| "connections"
>;

async function queueClaimedEvent(sourceId: string, event: TriggerEvent) {
	const executionId = randomUUID();
	try {
		await reserveExecution({ executionId, userId: event.userId });
	} catch (error) {
		// A quota rejection consumes this event so provider retries cannot replay it later.
		if (!(error instanceof CloudLimit)) throw error;
		if (error.code === "busy" || error.code === "maintenance") throw error;
		return;
	}
	const jobId = createHash("sha256")
		.update(JSON.stringify([event.workflowId, event.triggerNodeId, sourceId]))
		.digest("hex");
	try {
		await addWorkflowInQueue(
			{ ...event, executionId, triggerType: "webhook" },
			jobId,
		);
	} catch (error) {
		await finishRun(executionId);
		throw error;
	}
}

export async function enqueueTriggerEvent(
	sourceId: string,
	event: TriggerEvent,
) {
	const claim = await claimTriggerEvent(
		event.workflowId,
		event.triggerNodeId,
		sourceId,
	);
	if (!claim) return;
	try {
		await queueClaimedEvent(sourceId, event);
		await acceptTriggerEvent(claim);
	} catch (error) {
		await releaseTriggerEvent(claim);
		throw error;
	}
}
