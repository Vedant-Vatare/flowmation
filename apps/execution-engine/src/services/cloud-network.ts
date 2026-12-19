import { AsyncLocalStorage } from "node:async_hooks";
import { connection } from "@nodebase/queue";
import { CloudLimit, IS_CLOUD, limits } from "@nodebase/shared/cloud";
import { fetchPublicUrl } from "./public-http.js";

const executionContext = new AsyncLocalStorage<{
	userId: string;
	signal: AbortSignal;
	isFreeUser: boolean;
}>();
export function withCloudNetwork<T>(
	userId: string,
	signal: AbortSignal,
	isFreeUser: boolean,
	run: () => Promise<T>,
) {
	return IS_CLOUD
		? executionContext.run({ userId, signal, isFreeUser }, run)
		: run();
}

const nativeFetch = globalThis.fetch;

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
	const request =
		input instanceof Request
			? new Request(input, init)
			: new Request(input.toString(), init);
	if (policy.isFreeUser) await checkOutboundRateLimit(policy.userId);
	const signal = AbortSignal.any([policy.signal, request.signal]);
	signal.throwIfAborted();
	const response = await fetchPublicUrl(request, signal);

	return policy.isFreeUser ? readLimitedResponse(response) : response;
}

if (IS_CLOUD) globalThis.fetch = Object.assign(fetchForExecution, nativeFetch);
