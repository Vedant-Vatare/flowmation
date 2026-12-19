import type { ExecutionEventType, ExecutionUpdate } from "@nodebase/shared";
import { eventBuffers, sseClients } from "@/services/sseServer.js";

const BUFFER_TTL_MS = 2 * 60_000;
const MAX_BUFFERED_UPDATES = 200;

function bufferExecutionUpdate(executionId: string, update: string) {
	const pendingUpdates = eventBuffers.get(executionId) ?? [];
	if (!pendingUpdates.length)
		setTimeout(() => {
			if (eventBuffers.get(executionId) === pendingUpdates)
				eventBuffers.delete(executionId);
		}, BUFFER_TTL_MS).unref();
	pendingUpdates.push(update);
	if (pendingUpdates.length > MAX_BUFFERED_UPDATES) pendingUpdates.shift();
	eventBuffers.set(executionId, pendingUpdates);
}

export const broadcastExecutionUpdate = (
	jobData: {
		liveUpdates?: boolean;
		executionId: string;
	},
	executionUpdate: ExecutionUpdate,
) => {
	if (!jobData.liveUpdates) return null;

	const eventType: ExecutionEventType = executionUpdate.type.startsWith(
		"workflow:",
	)
		? "workflow-update"
		: "node-update";

	const update =
		`event: ${eventType}\n` + `data: ${JSON.stringify(executionUpdate)}\n\n`;

	const controller = sseClients.get(jobData.executionId)?.controller;

	if (!controller) {
		bufferExecutionUpdate(jobData.executionId, update);
		return;
	}

	try {
		controller.enqueue(update);
		if (
			executionUpdate.type === "workflow:completed" ||
			executionUpdate.type === "workflow:cancelled" ||
			executionUpdate.type === "workflow:failed"
		) {
			controller.close();
			sseClients.delete(jobData.executionId);
		}
	} catch {
		sseClients.delete(jobData.executionId);
	}
};
