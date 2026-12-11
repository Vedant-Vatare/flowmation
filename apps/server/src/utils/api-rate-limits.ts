import { redis } from "@nodebase/redis";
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

export const apiIpLimit = apiRateLimit("api-ip", {
	limit: 900,
	skip: (req) => /^\/(triggers|webhooks)(\/|$)/i.test(req.path),
	passOnStoreError: true,
});

export const webhookIpLimit = apiRateLimit("webhook-ip", {
	limit: 1200,
});

export const authenticatedApiLimit = apiRateLimit("api-user", {
	limit: 480,
	keyGenerator: userKey,
	passOnStoreError: true,
});

export const workflowEditLimit = apiRateLimit("workflow-edit", {
	limit: 180,
	keyGenerator: userKey,
	skip: (req) => ["GET", "HEAD", "OPTIONS"].includes(req.method),
});

export const workflowRunLimit = apiRateLimit("workflow-run", {
	limit: 20,
	keyGenerator: userKey,
});

export const workflowImportLimit = apiRateLimit("workflow-import", {
	limit: 10,
	keyGenerator: userKey,
});
