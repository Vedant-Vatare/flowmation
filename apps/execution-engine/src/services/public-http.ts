import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { CloudLimit } from "@nodebase/shared/cloud";
import ipaddr from "ipaddr.js";
// Bun's built-in "undici" shim ignores custom dispatchers.
import { Agent, buildConnector, fetch as sendRequest } from "undici/index.js";

function blockedDestination() {
	return new CloudLimit(
		"destination",
		"Local and private network access is unavailable on Cloud.",
		403,
	);
}

async function resolvePublicAddress(hostname: string) {
	const addresses = isIP(hostname)
		? [{ address: hostname }]
		: await lookup(hostname, { all: true });
	const localAddresses = new Set(
		Object.values(networkInterfaces()).flatMap(
			(entries) =>
				entries?.map((entry) => ipaddr.process(entry.address).toString()) ?? [],
		),
	);
	for (const { address } of addresses) {
		const ip = ipaddr.process(address);
		if (
			ip.range() !== "unicast" ||
			localAddresses.has(ip.toString()) ||
			ip.toString() === "168.63.129.16"
		)
			throw blockedDestination();
		if (ip instanceof ipaddr.IPv6 && !ip.match(ipaddr.IPv6.parse("2000::"), 3))
			throw blockedDestination();
	}
	const first = addresses[0];
	if (!first) throw blockedDestination();
	return first.address;
}

const connect = buildConnector({});
const publicDispatcher = new Agent({
	connect(options, callback) {
		// Pin the checked IP to the socket while keeping the original hostname for TLS.
		resolvePublicAddress(options.hostname)
			.then((address) => {
				connect(
					{
						...options,
						hostname: address,
						servername: isIP(options.hostname) ? undefined : options.hostname,
					},
					callback,
				);
			})
			.catch((error) => callback(error, null));
	},
});

export async function fetchPublicUrl(request: Request, signal: AbortSignal) {
	const url = new URL(request.url);
	if (url.protocol !== "https:" && url.protocol !== "http:")
		throw blockedDestination();
	const headers = new Headers(request.headers);
	headers.delete("host");
	try {
		const response = await sendRequest(url, {
			dispatcher: publicDispatcher,
			method: request.method,
			headers: Array.from(headers.entries()),
			body: request.body ?? undefined,
			duplex: "half",
			signal,
			redirect: "error",
		});
		return new Response(response.body as ReadableStream<Uint8Array> | null, {
			status: response.status,
			statusText: response.statusText,
			headers: Array.from(response.headers.entries()),
		});
	} catch (error) {
		if (error instanceof Error && error.cause instanceof CloudLimit)
			throw error.cause;
		throw error;
	}
}
