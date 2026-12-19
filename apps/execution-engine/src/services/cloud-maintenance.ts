import { expireCloudRuns, getCloudCapacity, sweepCloud } from "@nodebase/db";
import { IS_CLOUD, rejectionCounts } from "@nodebase/shared/cloud";

async function logCloudCapacity() {
	try {
		const capacity = await getCloudCapacity();
		console.info(
			JSON.stringify({
				event: "cloud.capacity",
				...capacity,
				rejections: rejectionCounts(),
				rss: process.memoryUsage().rss,
				cpu: process.cpuUsage(),
			}),
		);
	} catch {
		console.error("Cloud metrics unavailable");
	}
}

const FIVE_MINUTES_MS = 5 * 60_000;

function readPositiveInteger(name: string, fallback: number, maximum: number) {
	const raw = process.env[name];
	if (raw === undefined) return fallback;
	const value = Number(raw);
	if (!Number.isInteger(value) || value < 1 || value > maximum) {
		throw new Error(`${name} must be an integer between 1 and ${maximum}`);
	}
	return value;
}

function scheduleCleanup() {
	const enabled = process.env.FLOWMATION_CLEANUP_ENABLED ?? "true";
	if (enabled === "false") return;
	if (enabled !== "true")
		throw new Error("FLOWMATION_CLEANUP_ENABLED must be true or false");

	// Node and Bun timers use signed 32-bit millisecond delays.
	const maxIntervalMinutes = Math.floor(2_147_483_647 / 60_000);
	const intervalMinutes = readPositiveInteger(
		"FLOWMATION_CLEANUP_INTERVAL_MINUTES",
		360,
		maxIntervalMinutes,
	);
	const historyDays = readPositiveInteger(
		"FLOWMATION_HISTORY_RETENTION_DAYS",
		7,
		36500,
	);
	setInterval(() => {
		sweepCloud(historyDays).catch(() =>
			console.error("Cloud retention sweep failed"),
		);
	}, intervalMinutes * 60_000).unref();
}

function markExpiredRuns() {
	expireCloudRuns().catch(() =>
		console.error("Could not expire stale cloud runs"),
	);
}

export function startCloudMaintenance() {
	if (!IS_CLOUD) return;
	scheduleCleanup();
	markExpiredRuns();
	setInterval(markExpiredRuns, FIVE_MINUTES_MS).unref();
	setInterval(logCloudCapacity, FIVE_MINUTES_MS).unref();
}
