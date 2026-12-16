import type { UserWorkflow } from "@nodebase/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { getErrorMessage } from "@/utils/error";
import {
	createWorkflowFromTemplate,
	fetchTemplate,
	fetchTemplateCatalog,
	fetchTemplateData,
	type UpdateTemplateInput,
	updateTemplate,
} from "../apis/templates";

export const TEMPLATES_QUERY_KEYS = {
	public: ["templates", "public"] as const,
	detail: (id: string) => ["templates", "detail", id] as const,
	data: (id: string) => ["templates", "data", id] as const,
};

export const useGetTemplateCatalog = () =>
	useQuery({
		queryKey: TEMPLATES_QUERY_KEYS.public,
		queryFn: fetchTemplateCatalog,
		staleTime: Infinity,
	});

export const useGetTemplate = (templateId: string) =>
	useQuery({
		queryKey: TEMPLATES_QUERY_KEYS.detail(templateId),
		queryFn: () => fetchTemplate(templateId),
		enabled: Boolean(templateId),
	});

export const templateDataOptions = (templateId: string) => ({
	queryKey: TEMPLATES_QUERY_KEYS.data(templateId),
	queryFn: () => fetchTemplateData(templateId),
	enabled: Boolean(templateId),
});

export const useGetTemplateData = (templateId: string) =>
	useQuery(templateDataOptions(templateId));

export const useUpdateTemplate = () => {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: ({
			templateId,
			updates,
		}: {
			templateId: string;
			updates: UpdateTemplateInput;
		}) => updateTemplate(templateId, updates),
		onSuccess: (_data, variables) => {
			queryClient.invalidateQueries({ queryKey: TEMPLATES_QUERY_KEYS.public });
			queryClient.invalidateQueries({
				queryKey: TEMPLATES_QUERY_KEYS.detail(variables.templateId),
			});
			queryClient.invalidateQueries({
				queryKey: TEMPLATES_QUERY_KEYS.data(variables.templateId),
			});
		},
	});
};

export const useCreateWorkflowFromTemplate = () => {
	const queryClient = useQueryClient();
	const navigate = useNavigate();

	return useMutation({
		mutationFn: createWorkflowFromTemplate,
		onSuccess: (workflow) => {
			queryClient.invalidateQueries({ queryKey: TEMPLATES_QUERY_KEYS.public });
			queryClient.setQueryData<UserWorkflow[]>(["user-workflows"], (old) =>
				old ? [...old, workflow] : undefined,
			);
			queryClient.invalidateQueries({ queryKey: ["user-workflows"] });
			navigate({
				to: "/workflow/$workflowId",
				params: { workflowId: workflow.id },
			});
		},
		onError: (error) => {
			toast.error(getErrorMessage(error));
		},
	});
};
