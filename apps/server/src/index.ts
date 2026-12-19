import { IS_CLOUD, rejectionCounts } from "@nodebase/shared/cloud";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import APIRouterV1 from "@/routes/index.routes.js";
import triggerRouter from "@/routes/trigger.routes.js";
import { apiIpLimit, webhookIpLimit } from "@/utils/api-rate-limits.js";
import { errorHandler, RequestTimeOutHandler } from "./utils/api.utils.js";

const app = express();
function logCloudApiUsage() {
	console.info(
		JSON.stringify({
			event: "cloud.api",
			rejections: rejectionCounts(),
			rss: process.memoryUsage().rss,
		}),
	);
}

if (IS_CLOUD) setInterval(logCloudApiUsage, 5 * 60_000).unref();

app.set("trust proxy", process.env.TRUSTED_PROXY_ADDRESSES || "loopback");
const isProduction = process.env.NODE_ENV === "production";

app.use(
	helmet({
		contentSecurityPolicy: {
			directives: {
				"upgrade-insecure-requests": isProduction ? [] : null,
			},
		},
		strictTransportSecurity: isProduction ? undefined : false,
	}),
);

app.use(
	cors({
		origin: process.env.CLIENT_URL,
		credentials: true,
		exposedHeaders: ["RateLimit", "RateLimit-Policy", "Retry-After"],
	}),
);

app.use(cookieParser());
app.use(RequestTimeOutHandler);

app.use("/api/v1", apiIpLimit);
app.use(["/api/v1/triggers", "/api/v1/webhooks"], webhookIpLimit);
app.use("/api/v1/triggers", triggerRouter);

if (IS_CLOUD)
	app.use("/api/v1/webhooks", express.json({ limit: "1mb", inflate: false }));
app.use(express.json({ limit: "10mb" }));

app.use("/api/v1", APIRouterV1);

app.get("/ping", (_req, res) => {
	res.status(200).type("text/plain").send("pong");
});

app.use(errorHandler);

app.listen(process.env.SERVER_PORT, () => {
	console.log(`server started on ${process.env.SERVER_PORT}`);
});
