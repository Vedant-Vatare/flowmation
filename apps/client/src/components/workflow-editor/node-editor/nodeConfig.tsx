import { useQuery } from "@tanstack/react-query";
import { type Control, type UseFormRegister, useWatch } from "react-hook-form";
import api from "@/apis/axios";
import type { WorkflowNodeData } from "@/constants/nodes";
import { useNodeCredentialProvider } from "@/hooks/nodes";
import { AIModelSelector } from "./AIModelSelector";
import { NodeActions, nodesWithActions } from "./NodeActions";
import { NodeCredentials } from "./NodeCredentials";
import { NodeField } from "./NodeEditor";
import { SwitchCasesField } from "./SwitchCasesField";

type NodeConfig = {
	nodeData: WorkflowNodeData;
	register: UseFormRegister<Record<string, unknown>>;
	control: Control<Record<string, unknown>>;
};

const NodeParameters = ({ nodeData, register, control }: NodeConfig) => {
	const callableTriggers = useQuery({
		queryKey: ["callable-workflow-triggers"],
		enabled: nodeData.task === "action.run_workflow",
		queryFn: async () => {
			const { data } = await api.get<{
				targets: { workflowId: string; value: string; label: string }[];
			}>("/workflows/callable-triggers");
			return data.targets;
		},
	});

	return nodeData.parameters.map((param) =>
		nodeData.task === "action.switch" && param.name === "cases" ? (
			<SwitchCasesField
				key={param.name}
				control={control}
				nodeId={nodeData.id}
			/>
		) : (
			<NodeField
				key={param.name}
				InputAction={
					nodeData.task === "action.ai" && param.name === "model"
						? AIModelSelector
						: undefined
				}
				field={
					nodeData.task === "action.run_workflow" && param.name === "target"
						? {
								...param,
								options: callableTriggers.data?.filter(
									(target) => target.workflowId !== nodeData.workflowId,
								),
								placeholder: callableTriggers.isError
									? "Could not load workflows"
									: callableTriggers.isPending
										? "Loading workflows"
										: param.placeholder,
							}
						: param
				}
				register={register}
				control={control}
				currentNodeId={nodeData.id}
			/>
		),
	);
};

const checkNodeConfigs = (
	nodeData: WorkflowNodeData,
	credentialprovider: string | undefined,
): boolean => {
	if (nodeData.parameters.length > 0) return true;

	if (credentialprovider) return true;

	if (
		nodesWithActions.includes(
			nodeData.task as (typeof nodesWithActions)[number],
		)
	)
		return true;

	return false;
};

const SectionDivider = () => <div className="h-px bg-border/20 mx-3" />;

export const NodeConfig = ({ nodeData, register, control }: NodeConfig) => {
	const getCredentialProvider = useNodeCredentialProvider();
	const values = useWatch({ control });
	const credentialprovider = getCredentialProvider(nodeData.task, values);
	const hasConfigs = checkNodeConfigs(nodeData, credentialprovider);
	const showInfo = nodesWithActions.includes(
		nodeData.task as (typeof nodesWithActions)[number],
	);
	const showCredentials = !!credentialprovider;

	if (!hasConfigs) {
		return (
			<p className="px-3 py-4 text-xs text-muted-foreground text-center italic">
				No configurations are required.
			</p>
		);
	}

	return (
		<>
			<NodeActions nodeData={nodeData} />
			{showInfo && showCredentials && <SectionDivider />}
			{showCredentials && (
				<NodeCredentials nodeData={nodeData} control={control} />
			)}
			{showCredentials && nodeData.parameters.length > 0 && <SectionDivider />}
			<NodeParameters
				nodeData={nodeData}
				register={register}
				control={control}
			/>
		</>
	);
};
