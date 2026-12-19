import { AsyncLocalStorage } from "node:async_hooks";
import { connection } from "@nodebase/queue";
import { CloudLimit, cloud, limits } from "@nodebase/shared/cloud";

const executionContext = new AsyncLocalStorage<{
	userId: string;
	signal: AbortSignal;
	isFreeUser: boolean;
}>();
const allowedProviderHosts = new Set([
	"api.airtable.com",
	"api.anthropic.com",
	"api.atlassian.com",
	"api.cal.com",
	"api.clickup.com",
	"api.deepseek.com",
	"api.github.com",
	"api.hubapi.com",
	"api.linear.app",
	"api.notion.com",
	"api.openai.com",
	"api.razorpay.com",
	"api.telegram.org",
	"api.todoist.com",
	"api.trello.com",
	"api.twilio.com",
	"app.asana.com",
	"auth.atlassian.com",
	"discord.com",
	"docs.googleapis.com",
	"generativelanguage.googleapis.com",
	"github.com",
	"gmail.googleapis.com",
	"oauth2.googleapis.com",
	"openrouter.ai",
	"sentry.io",
	"sheets.googleapis.com",
	"slack.com",
	"www.googleapis.com",
]);

export function withCloudNetwork<T>(
	userId: string,
	signal: AbortSignal,
	isFreeUser: boolean,
	run: () => Promise<T>,
) {
	return cloud
		? executionContext.run({ userId, signal, isFreeUser }, run)
		: run();
}

const nativeFetch = globalThis.fetch;

function validateDestination(url: URL) {
	const isMailchimpHost = /^us\d+\.api\.mailchimp\.com$/.test(url.hostname);
	if (
		url.protocol !== "https:" ||
		url.port ||
		url.username ||
		url.password ||
		(!allowedProviderHosts.has(url.hostname) && !isMailchimpHost)
	) {
		throw new CloudLimit(
			"destination",
			"Destination unavailable on Cloud.",
			403,
		);
	}
}

async function checkOutboundRateLimit(userId: string) {
	const requestCount = await connection.eval(
		`local count = redis.call('INCR', KEYS[1])
 if count == 1 then redis.call('EXPIRE', KEYS[1], 60) end
 return count`,
		1,
		`cloud:outbound:${userId}`,
	);
	if (Number(requestCount) > limits.outbound)
		throw new CloudLimit("outbound", "Outbound request limit reached.");
}

async function readLimitedResponse(response: Response) {
	if (!response.body) return response;
	const reader = response.body.getReader();
	let responseBytes = 0;
	const chunks: Uint8Array[] = [];
	for (;;) {
		const { value, done } = await reader.read();
		if (done) break;
		responseBytes += value.byteLength;
		if (responseBytes > limits.output) {
			await reader.cancel();
			throw new CloudLimit("response", "Cloud response exceeds 2 MB.");
		}
		chunks.push(value);
	}
	return new Response(Buffer.concat(chunks), {
		headers: response.headers,
		status: response.status,
		statusText: response.statusText,
	});
}

async function fetchForExecution(
	input: Parameters<typeof fetch>[0],
	init?: RequestInit,
) {
	const policy = executionContext.getStore();
	if (!policy) return nativeFetch(input, init);
	const url = new URL(input instanceof Request ? input.url : input);
	validateDestination(url);
	if (policy.isFreeUser) await checkOutboundRateLimit(policy.userId);
	const signal = init?.signal
		? AbortSignal.any([policy.signal, init.signal])
		: policy.signal;
	signal.throwIfAborted();
	const response = await nativeFetch(input instanceof Request ? input : url, {
		...init,
		signal,
		redirect: "error",
	});

	return policy.isFreeUser ? readLimitedResponse(response) : response;
}

if (cloud) globalThis.fetch = Object.assign(fetchForExecution, nativeFetch);
