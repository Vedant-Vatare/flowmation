import type { WorkflowNode } from "../index.js";
import { parseScheduleParams } from "../utils/schedule.js";
import { CloudLimit, checkSize, IS_CLOUD } from "./plan-limits.js";

const MIN_SCHEDULE_INTERVAL_MINUTES = 15;

export function validSchedule(pattern: string) {
	const fields = pattern.trim().split(/\s+/);
	if (fields.length === 6 && fields[0] === "0") fields.shift();
	const minuteField = fields[0];
	if (fields.length !== 5 || !minuteField) return false;
	const minutes = new Set<number>();
	for (const field of minuteField.split(",")) {
		const match = /^(\*|\d{1,2})(?:-(\d{1,2}))?(?:\/(\d{1,2}))?$/.exec(field);
		if (!match) return false;
		const [, startField, endField, stepField] = match;
		const start = startField === "*" ? 0 : Number(startField);
		const end = Number(
			endField ?? (startField === "*" || stepField ? 59 : start),
		);
		const step = Number(stepField ?? 1);
		if (!step || end > 59 || start > end) return false;
		for (let minute = start; minute <= end; minute += step) minutes.add(minute);
	}
	const sortedMinutes = [...minutes].sort((a, b) => a - b);
	const firstMinute = sortedMinutes[0];
	if (firstMinute === undefined) return false;
	return sortedMinutes.every((minute, index) => {
		const nextMinute = sortedMinutes[index + 1] ?? firstMinute + 60;
		return nextMinute - minute >= MIN_SCHEDULE_INTERVAL_MINUTES;
	});
}

const restrictedDestinationTasks = [
	"action.mongodb",
	"action.postgres",
	"action.redis",
	"action.supabase",
	"action.firebase",
	"action.jira",
];

export function checkNodeRestrictions(node: {
	task: WorkflowNode["task"];
	parameters: readonly { name: string; value?: unknown }[];
}) {
	const operation = node.parameters?.find(
		(parameter) => parameter.name === "operation",
	)?.value;
	const executesJavaScript =
		(node.task === "action.array_transform" &&
			(operation === "map" || operation === "filter")) ||
		(node.task === "action.filter" && operation === "filter_array");
	if (executesJavaScript) {
		throw new CloudLimit(
			"javascript",
			"JavaScript operations are unavailable on Cloud.",
			403,
		);
	}
	if (restrictedDestinationTasks.includes(node.task)) {
		throw new CloudLimit(
			"destination",
			`${node.task} requires a custom destination and is unavailable on Cloud.`,
			403,
		);
	}
}

function checkSchedule(node: WorkflowNode) {
	const repeat = parseScheduleParams(node);
	const valid = repeat?.pattern
		? validSchedule(repeat.pattern)
		: (repeat?.every ?? 0) >= MIN_SCHEDULE_INTERVAL_MINUTES * 60 * 1000;
	if (!valid) {
		throw new CloudLimit(
			"schedule",
			`Schedule runs at least ${MIN_SCHEDULE_INTERVAL_MINUTES} minutes apart.`,
			400,
		);
	}
}

export function checkGraph(
	nodes: WorkflowNode[],
	connections: unknown[],
	isFreeUser: boolean,
) {
	if (!IS_CLOUD) return;
	if (isFreeUser) {
		checkSize("nodes", nodes.length);
		checkSize("connections", connections.length);
	}
	for (const node of nodes) {
		if (node.settings.disabled && node.task !== "trigger.cron") continue;
		checkNodeRestrictions(node);
		if (isFreeUser && node.task === "trigger.cron") checkSchedule(node);
	}
}
