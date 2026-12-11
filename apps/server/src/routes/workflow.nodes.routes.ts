import { NodeIdsWithPositionSchema } from "@nodebase/shared";
import { Router, type Router as RouterType } from "express";
import {
	addNodeInWorkflow,
	deleteNodeInWorkflow,
	getNodesInWorkflow,
	insertNodeOnConnection,
	updateNodeInWorkflow,
	updateNodesPositions,
} from "@/controllers/workflow.nodes.controller.js";
import { asyncHandler, validateRequest } from "@/utils/api.utils.js";
import { workflowEditLimit } from "@/utils/api-rate-limits.js";
import { authenticateUser } from "@/utils/auth.utils.js";
import {
	validateNodeMiddleware,
	validatePartialNodeMiddleware,
} from "@/utils/nodes.utils.js";

const router = Router() as RouterType;

router.use(authenticateUser, workflowEditLimit);

router.post("/", validateNodeMiddleware, asyncHandler(addNodeInWorkflow));
router.post(
	"/insert/:connectionId",
	validateNodeMiddleware,
	asyncHandler(insertNodeOnConnection),
);
router.get("/:workflowId", asyncHandler(getNodesInWorkflow));
router.patch(
	"/:workflowId",
	validatePartialNodeMiddleware,
	asyncHandler(updateNodeInWorkflow),
);
router.patch(
	"/:workflowId/positions",
	validateRequest(NodeIdsWithPositionSchema, "body", {
		key: "nodes",
	}),
	asyncHandler(updateNodesPositions),
);
router.delete("/", asyncHandler(deleteNodeInWorkflow));

export default router;
