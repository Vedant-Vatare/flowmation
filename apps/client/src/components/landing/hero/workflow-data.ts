import {
	DEFAULT_UI,
	NODE_UI_REGISTRY,
	type NodeUI,
	type WorkflowCanvasNode,
	type WorkflowNodeData,
} from "@/constants/nodes";

export function createMockNode(
	id: string,
	task: string,
	name: string,
	type: "trigger" | "action",
	position: { x: number; y: number },
	inputPorts: { name: string; label: string }[] = [],
	outputPorts: { name: string; label: string }[] = [],
): WorkflowCanvasNode {
	const ui: NodeUI = NODE_UI_REGISTRY[task] ?? DEFAULT_UI;
	return {
		id,
		type: "workflowNode",
		position,
		data: {
			id,
			nodeId: id,
			name,
			task,
			type,
			description: "",
			parameters: [],
			inputPorts,
			outputPorts,
			workflowId: "preview",
			credentialId: null,
			settings: {},
			positionX: position.x,
			positionY: position.y,
			ui,
		} satisfies WorkflowNodeData,
	};
}
