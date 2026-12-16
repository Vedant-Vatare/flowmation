import type {
	Template,
	TemplateData,
	UserWorkflow,
	updateTemplateSchema,
} from "@nodebase/shared";
import type { z } from "zod";
import api from "./axios";

export type PublicTemplate = Omit<Template, "createdAt" | "updatedAt"> & {
	id: string;
	nodeCount: number | null;
	triggerType: string | null;
	integrationsUsed: string[];
	difficulty: string | null;
	createdAt: string;
	updatedAt: string;
};

export type UpdateTemplateInput = z.infer<typeof updateTemplateSchema>;

export type CatalogTemplate = Pick<
	PublicTemplate,
	| "id"
	| "title"
	| "description"
	| "category"
	| "nodeCount"
	| "integrationsUsed"
	| "difficulty"
	| "createdAt"
	| "useCount"
	| "tags"
>;

export const fetchTemplateCatalog = async () => {
	const response = await api.get<{ templates: CatalogTemplate[] }>(
		"/templates/catalog",
	);
	return response.data.templates;
};

export const fetchTemplate = async (
	templateId: string,
): Promise<PublicTemplate> => {
	const response = await api.get<{ template: PublicTemplate }>(
		`/templates/${templateId}`,
	);
	return response.data.template;
};

export const fetchTemplateData = async (
	templateId: string,
): Promise<TemplateData> => {
	const response = await api.get<{ data: TemplateData }>(
		`/templates/${templateId}/data`,
	);
	return response.data.data;
};

export const updateTemplate = async (
	templateId: string,
	updates: UpdateTemplateInput,
): Promise<Template> => {
	const response = await api.patch<{ template: Template }>(
		`/templates/${templateId}`,
		updates,
	);
	return response.data.template;
};

export const createWorkflowFromTemplate = async (
	templateId: string,
): Promise<UserWorkflow> => {
	const response = await api.post<{ workflow: UserWorkflow }>(
		`/templates/${templateId}/use`,
	);
	return response.data.workflow;
};
