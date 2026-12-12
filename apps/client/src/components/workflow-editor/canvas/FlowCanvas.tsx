import "@xyflow/react/dist/style.css";
import {
	Background,
	type Connection,
	ConnectionMode,
	type Edge,
	type EdgeTypes,
	MarkerType,
	MiniMap,
	type NodeTypes,
	type OnBeforeDelete,
	ReactFlow,
} from "@xyflow/react";
import type { CSSProperties, ReactNode } from "react";
import type { WorkflowCanvasNode, WorkflowNodeData } from "@/constants/nodes";
import { getNodeColorByTask } from "@/utils/nodes/nodes.utils";
import { WorkflowEdge } from "./WorkflowEdge";
import { WorkflowNode } from "./WorkflowNodes";

const nodeTypes: NodeTypes = {
	workflowNode: WorkflowNode,
};

const edgeTypes: EdgeTypes = {
	workflow: WorkflowEdge,
};

const defaultEdgeOptions = {
	markerEnd: { type: MarkerType.ArrowClosed },
	style: {
		strokeWidth: 2,
		stroke: "var(--muted-foreground)",
	},
};

const fitViewOptions = {
	duration: 250,
	padding: 0.75,
	minZoom: 1,
	maxZoom: 1,
};

export type FlowCanvasProps = {
	nodes: WorkflowCanvasNode[];
	edges: Edge[];
	editable?: boolean;
	embeddedPreview?: boolean;
	previewSelectable?: boolean;
	fitView?: boolean;
	fitViewOptions?: typeof fitViewOptions;
	showMiniMap?: boolean;
	showBackground?: boolean;
	onNodeClick?: (event: React.MouseEvent, node: WorkflowCanvasNode) => void;
	onNodeContextMenu?: (
		event: React.MouseEvent,
		node: WorkflowCanvasNode,
	) => void;
	onEdgeContextMenu?: (event: React.MouseEvent, edge: Edge) => void;
	onPaneContextMenu?: (event: React.MouseEvent | MouseEvent) => void;
	onPaneClick?: (event: React.MouseEvent) => void;
	onNodeDragStart?: (event: React.MouseEvent, node: WorkflowCanvasNode) => void;
	onNodeDragStop?: (event: React.MouseEvent, node: WorkflowCanvasNode) => void;
	onBeforeDelete?: OnBeforeDelete<WorkflowCanvasNode, Edge>;
	onConnect?: (connection: Connection) => void;
	onReconnect?: (oldEdge: Edge, newConnection: Connection) => void;
	children?: ReactNode;
	className?: string;
	style?: CSSProperties;
};

export const FlowCanvas = ({
	nodes,
	edges,
	editable = true,
	embeddedPreview = false,
	previewSelectable = false,
	fitView = false,
	fitViewOptions: fitViewOptionsProp,
	showMiniMap = true,
	showBackground = true,
	onNodeClick,
	onPaneClick,
	onNodeContextMenu,
	onPaneContextMenu,
	onEdgeContextMenu,
	onNodeDragStart,
	onNodeDragStop,
	onBeforeDelete,
	onConnect,
	onReconnect,
	children,
	className,
	style,
}: FlowCanvasProps) => {
	const isReadOnly = !editable;

	const readOnlyBase = {
		panOnDrag: true,
		selectionOnDrag: false,
		nodesDraggable: false,
		nodesConnectable: false,
		edgesFocusable: false,
		edgesReconnectable: false,
		connectOnClick: false,
	} as const;

	let interactionOptions: Record<string, unknown>;
	if (editable) {
		interactionOptions = {
			panOnDrag: [1] as number[],
			selectionOnDrag: true,
		};
	} else if (previewSelectable) {
		interactionOptions = {
			...readOnlyBase,
			elementsSelectable: true,
		};
	} else {
		interactionOptions = {
			...readOnlyBase,
			elementsSelectable: false,
		};
	}

	return (
		<ReactFlow
			{...(embeddedPreview
				? {
						nodes,
						edges,
						zoomOnScroll: false,
						preventScrolling: false,
						zoomOnDoubleClick: false,
						zoomOnPinch: false,
					}
				: { defaultNodes: nodes, defaultEdges: edges })}
			nodeTypes={nodeTypes}
			edgeTypes={edgeTypes}
			proOptions={{ hideAttribution: true }}
			fitView={fitView}
			fitViewOptions={fitViewOptionsProp ?? fitViewOptions}
			maxZoom={2}
			minZoom={0.5}
			onNodeClick={onNodeClick}
			onPaneClick={onPaneClick}
			onNodeContextMenu={isReadOnly ? undefined : onNodeContextMenu}
			onEdgeContextMenu={isReadOnly ? undefined : onEdgeContextMenu}
			onPaneContextMenu={isReadOnly ? undefined : onPaneContextMenu}
			onNodeDragStart={isReadOnly ? undefined : onNodeDragStart}
			onBeforeDelete={isReadOnly ? undefined : onBeforeDelete}
			onNodeDragStop={isReadOnly ? undefined : onNodeDragStop}
			onConnect={isReadOnly ? undefined : onConnect}
			onReconnect={isReadOnly ? undefined : onReconnect}
			connectionRadius={20}
			connectionMode={ConnectionMode.Strict}
			deleteKeyCode={isReadOnly ? null : "Delete"}
			defaultEdgeOptions={defaultEdgeOptions}
			{...interactionOptions}
			className={className}
			style={{ background: "var(--background)", ...style }}
		>
			{showMiniMap ? (
				<MiniMap
					style={{
						background: "var(--card)",
						border: "1px solid var(--border)",
						borderRadius: "12px",
						bottom: "1rem",
						right: "0.75rem",
					}}
					maskColor="color-mix(in oklch, var(--background) 60%, transparent)"
					nodeColor={(n) =>
						getNodeColorByTask((n.data as WorkflowNodeData).task)
					}
				/>
			) : null}
			{showBackground ? <Background /> : null}
			{children}
		</ReactFlow>
	);
};
