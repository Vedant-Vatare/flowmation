import { useQuery } from "@tanstack/react-query";
import { getAIModelsApi } from "@/apis/aiModels";
import { getAllNodesApi } from "@/apis/nodes";

export const useAllNodesQuery = () =>
	useQuery({
		staleTime: Infinity,
		refetchOnWindowFocus: false,
		queryKey: ["all-nodes"],
		queryFn: getAllNodesApi,
	});

export const useAIModelsQuery = (provider: unknown) =>
	useQuery({
		queryKey: ["ai-model-catalog"],
		queryFn: getAIModelsApi,
		staleTime: Infinity,
		retry: false,
		select: (catalog) =>
			typeof provider === "string" && Object.hasOwn(catalog, provider)
				? catalog[provider]
				: [],
	});
