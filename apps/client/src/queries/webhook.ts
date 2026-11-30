import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { registerTestWebhookApi } from "@/apis/webhook";
import { initiateSSEConnection } from "@/services/sse";
import { useWebhookStore } from "@/store/workflow/useWorkflowStore";
import { getErrorMessage } from "@/utils/error";

const testWebhookLifetimeMs = 2 * 60 * 1000;

export const useRegisterTestWebhook = () => {
	const setTestWebhook = useWebhookStore((s) => s.setTestWebhook);
	const clearTestWebhook = useWebhookStore((s) => s.clearTestWebhook);

	const onExecutionStart = () => {
		toast.success("Workflow execution started");
		clearTestWebhook();
	};

	return useMutation({
		mutationFn: ({ webhookId }: { webhookId: string; workflowId: string }) =>
			registerTestWebhookApi(webhookId),
		onSuccess: (executionId, { webhookId, workflowId }) => {
			setTestWebhook({
				isActive: true,
				webhookId,
				workflowId,
				expiresAt: Date.now() + testWebhookLifetimeMs,
			});
			initiateSSEConnection(
				executionId,
				testWebhookLifetimeMs,
				onExecutionStart,
			);
		},
		onError: (error) => {
			toast.error(getErrorMessage(error));
		},
	});
};
