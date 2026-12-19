import {
	and,
	db,
	eq,
	userWorkflowsTable,
	workflowNodesTable,
} from "@nodebase/db";
import type { Request, Response } from "express";
import createHttpError from "http-errors";
import { getTestWebhook, storeTestWebhook } from "@/services/redis.js";
import { webhookExecution } from "@/services/webhook.js";

async function ownsWebhook(webhookId: string, userId: string) {
	const [webhook] = await db
		.select({ id: workflowNodesTable.id })
		.from(workflowNodesTable)
		.innerJoin(
			userWorkflowsTable,
			eq(userWorkflowsTable.id, workflowNodesTable.workflowId),
		)
		.where(
			and(
				eq(workflowNodesTable.id, webhookId),
				eq(userWorkflowsTable.userId, userId),
				eq(workflowNodesTable.task, "trigger.webhook"),
			),
		);
	return Boolean(webhook);
}

export const registerTestWebhook = async (req: Request, res: Response) => {
	const webhookId = req.params.webhookId as string;
	if (!webhookId) throw createHttpError.BadRequest("webhookId was invalid");

	if (!(await ownsWebhook(webhookId, res.locals.userId)))
		throw createHttpError.NotFound("Webhook not found");
	const executionId = crypto.randomUUID();

	await storeTestWebhook(webhookId, executionId);
	return res
		.status(201)
		.json({ message: "test webhook was registered", executionId });
};

export const testWebhook = async (req: Request, res: Response) => {
	const webhookId = req.params.webhookId as string;
	if (!webhookId) throw createHttpError.BadRequest("webhookId was invalid");

	const executionId = await getTestWebhook(webhookId);
	if (!executionId) throw createHttpError.NotFound("invalid webhookId");
	await webhookExecution({
		executionId,
		webhookId,
		webhookData: req.body,
		liveUpdates: true,
	});

	return res.status(200).json({ message: "test webhook registered" });
};

export const webhook = async (req: Request, res: Response) => {
	const webhookId = req.params.webhookId as string;

	if (!webhookId) throw createHttpError.BadRequest("webhookId was invalid");

	await webhookExecution({
		webhookId,
		webhookData: req.body,
		executionId: crypto.randomUUID(),
	});
	return res.status(201).json({
		message: "workflow execution started successfully",
	});
};
