import { redis } from "@nodebase/redis";
import { IS_CLOUD, limits } from "@nodebase/shared/cloud";
import { ipKeyGenerator, type Options, rateLimit } from "express-rate-limit";
import { type RedisReply, RedisStore } from "rate-limit-redis";

function apiRateLimit(identifier: string, options: Partial<Options>) {
	return rateLimit({
		windowMs: 60_000,
		identifier,
		standardHeaders: "draft-8",
		legacyHeaders: false,
		message: { message: "Too many requests. Try again shortly." },
		store: new RedisStore({
			prefix: `http:limit:${identifier}:`,
			sendCommand: (command, ...args) =>
				redis.call(command, ...args) as Promise<RedisReply>,
		}),
		...options,
	});
}

const userKey: Options["keyGenerator"] = (req, res) =>
	res.locals.userId ?? ipKeyGenerator(req.ip ?? req.socket.remoteAddress ?? "");

const isCloudAdmin: Options["skip"] = (_req, res) =>
	res.locals.cloudRole === "admin";

export const apiIpLimit = apiRateLimit("api-ip", {
	limit: 900,
	skip: (req) => /^\/(triggers|webhooks)(\/|$)/i.test(req.path),
	passOnStoreError: true,
});

export const webhookIpLimit = apiRateLimit("webhook-ip", {
	limit: 1200,
});

export const authenticatedApiLimit = apiRateLimit("api-user", {
	limit: IS_CLOUD ? limits.api : 480,
	keyGenerator: userKey,
	passOnStoreError: true,
});

export const workflowEditLimit = apiRateLimit("workflow-edit", {
	limit: IS_CLOUD ? limits.edits : 180,
	keyGenerator: userKey,
	skip: (req, res) =>
		isCloudAdmin(req, res) || ["GET", "HEAD", "OPTIONS"].includes(req.method),
});

export const workflowRunLimit = apiRateLimit("workflow-run", {
	limit: IS_CLOUD ? limits.minute : 20,
	skip: isCloudAdmin,
	keyGenerator: userKey,
});

export const workflowImportLimit = apiRateLimit("workflow-import", {
	limit: IS_CLOUD ? limits.imports : 10,
	skip: isCloudAdmin,
	keyGenerator: userKey,
});
