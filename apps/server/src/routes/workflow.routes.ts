import {
	createWorkflowSchema,
	executeWorkflowSchema,
	updateWorkflowSchema,
	workflowFileSchema,
} from "@nodebase/shared";
import { Router, type Router as RouterType } from "express";
import { executeWorkflow } from "@/controllers/worflow.executions.js";
import {
	createWorkflow,
	deleteWorkflow,
	exportWorkflow,
	getAllUserWorkflow,
	getCallableWorkflowTriggers,
	getDashboardWorkflows,
	getPublishStatus,
	getUserWorkflow,
	importWorkflow,
	publishWorkflow,
	unpublishWorkflow,
	updateUserWorkflow,
} from "@/controllers/workflow.controller.js";
import { asyncHandler, validateRequest } from "@/utils/api.utils.js";
import {
	workflowEditLimit,
	workflowImportLimit,
	workflowRunLimit,
} from "@/utils/api-rate-limits.js";
import { authenticateUser } from "@/utils/auth.utils.js";

const router = Router() as RouterType;

router.use(authenticateUser);

router.post(
	"/new",
	workflowEditLimit,
	validateRequest(createWorkflowSchema, "body"),
	asyncHandler(createWorkflow),
);
router.post(
	"/run/:id",
	workflowRunLimit,
	validateRequest(executeWorkflowSchema, "body"),
	asyncHandler(executeWorkflow),
);
router.patch(
	"/:id",
	workflowEditLimit,
	validateRequest(
		updateWorkflowSchema.pick({ name: true, description: true }),
		"body",
	),
	asyncHandler(updateUserWorkflow),
);
router.get("/all", asyncHandler(getAllUserWorkflow));
router.get("/callable-triggers", asyncHandler(getCallableWorkflowTriggers));
router.get("/dashboard", asyncHandler(getDashboardWorkflows));
router.post(
	"/import",
	workflowImportLimit,
	validateRequest(workflowFileSchema, "body"),
	asyncHandler(importWorkflow),
);
router.get("/:id/export", asyncHandler(exportWorkflow));
router.delete("/:id", workflowEditLimit, asyncHandler(deleteWorkflow));
router.get("/:id", asyncHandler(getUserWorkflow));
router.post("/:id/publish", workflowEditLimit, asyncHandler(publishWorkflow));
router.post(
	"/:id/unpublish",
	workflowEditLimit,
	asyncHandler(unpublishWorkflow),
);
router.get("/:id/publish-status", asyncHandler(getPublishStatus));

export default router;
