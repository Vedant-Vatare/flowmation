import type { PublicTemplate } from "@/apis/templates";
import { NODE_UI_REGISTRY, type NodeUI } from "@/constants/nodes";

export function getIntegrationUi(task: string): NodeUI | null {
	return NODE_UI_REGISTRY[task] ?? null;
}

export type InferredApp = {
	key: string;
	label: string;
	task: string;
	ui: NodeUI;
};

export function getTemplateIntegrations(
	template: Pick<PublicTemplate, "integrationsUsed">,
): InferredApp[] {
	const seen = new Map<string, InferredApp>();
	for (const task of template.integrationsUsed ?? []) {
		const ui = NODE_UI_REGISTRY[task];
		if (!ui || seen.has(task)) continue;
		if (!ui.branded && task !== "action.ai" && task !== "action.http") continue;
		seen.set(task, { key: task, label: ui.name, task, ui });
	}
	return Array.from(seen.values());
}

export function getTriggerLabel(tasks: string[]) {
	const trigger = tasks.find((task) => task.startsWith("trigger."));
	return trigger ? getIntegrationUi(trigger)?.name : undefined;
}
