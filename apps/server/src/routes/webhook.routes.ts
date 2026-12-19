import { Router } from "express";
import {
	registerTestWebhook,
	testWebhook,
	webhook,
} from "@/controllers/webhooks.controller.js";
import { asyncHandler } from "@/utils/api.utils.js";
import { authenticateUser } from "@/utils/auth.utils.js";

const router = Router() as Router;

router.post(
	"/test/register/:webhookId",
	authenticateUser,
	asyncHandler(registerTestWebhook),
);

router.post("/test/:webhookId", testWebhook);

router.post("/:webhookId", asyncHandler(webhook));

export default router;
