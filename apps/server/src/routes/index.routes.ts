import { cloudUsage } from "@nodebase/db";
import { Router, urlencoded } from "express";
import accountRouter from "@/routes/account.routes.js";
import authRouter from "@/routes/auth.routes.js";
import credentialsRouter from "@/routes/credentials.routes.js";
import nodeRouter from "@/routes/node.routes.js";
import templatesRouter from "@/routes/templates.routes.js";
import webhookRouter from "@/routes/webhook.routes.js";
import workflowConnectionsRouter from "@/routes/workflow.connections.routes.js";
import workflowExecutionsRouter from "@/routes/workflow.executions.routes.js";
import workflowNodesRouter from "@/routes/workflow.nodes.routes.js";
import workflowRouter from "@/routes/workflow.routes.js";
import { authenticateUser } from "@/utils/auth.utils.js";

const router = Router() as Router;

router.get("/usage", authenticateUser, async (_req, res) => {
	res
		.set("Cache-Control", "no-store")
		.json(await cloudUsage(res.locals.userId));
});
router.use("/auth", authRouter);

router.use(urlencoded({ extended: true }));

router.use("/account", accountRouter);
router.use("/credentials", credentialsRouter);
router.use("/nodes", nodeRouter);
router.use("/workflows", workflowRouter);
router.use("/workflow-nodes", workflowNodesRouter);
router.use("/workflow-connections", workflowConnectionsRouter);
router.use("/executions", workflowExecutionsRouter);
router.use("/webhooks", webhookRouter);
router.use("/templates", templatesRouter);

export default router;
