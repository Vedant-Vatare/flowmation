import { z } from "zod";

const modelSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1),
	type: z.string().nullish(),
	modalities: z.object({
		input: z.array(z.string()),
		output: z.array(z.string()),
	}),
});

// These are aliases for OpenAI's Daybreak access programs.
const daybreakAlias = /^(?:openai\/)?gpt-daybreak-(?:blue|red)(?:-|$)/i;

const providerSchema = z.object({ models: z.record(z.string(), z.unknown()) });

function getChatModels(provider: unknown) {
	const entries = providerSchema.safeParse(provider);
	if (!entries.success) return [];

	const models = [];
	for (const entry of Object.values(entries.data.models)) {
		const result = modelSchema.safeParse(entry);
		if (!result.success) continue;

		const { id, name, type, modalities } = result.data;
		if (type != null && type !== "chat") continue;
		if (daybreakAlias.test(id)) continue;
		if (
			!modalities.input.includes("text") ||
			!modalities.output.includes("text")
		)
			continue;
		models.push({ id, name });
	}
	return models.sort((a, b) => a.name.localeCompare(b.name));
}

type ModelCatalog = Record<string, { id: string; name: string }[]>;

export const getAIModelsApi = async (): Promise<ModelCatalog> => {
	const response = await fetch("https://models.dev/api.json");
	if (!response.ok) throw new Error("Could not load model catalog");
	const catalog = z
		.record(z.string(), z.unknown())
		.parse(await response.json());
	return {
		openai: getChatModels(catalog.openai),
		openrouter: getChatModels(catalog.openrouter),
		deepseek: getChatModels(catalog.deepseek),
		anthropic: getChatModels(catalog.anthropic),
		gemini: getChatModels(catalog.google),
	};
};
