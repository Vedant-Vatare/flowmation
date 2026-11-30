import { CopyCheck, CopyIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import {
	type ActiveTestWebhook,
	useWebhookStore,
} from "@/store/workflow/useWorkflowStore";
import { resolveApiEndpointUrl } from "@/utils/api-endpoint-url";
import { Button } from "../ui/button";

export const TestWebhook = ({ workflowId }: { workflowId: string }) => {
	const isChangingPage = useRouterState({
		select: ({ location, resolvedLocation, matches }) =>
			location.pathname !== (resolvedLocation ?? matches.at(-1))?.pathname,
	});
	const testWebhook = useWebhookStore((state) =>
		state.testWebhook.isActive && state.testWebhook.workflowId === workflowId
			? state.testWebhook
			: null,
	);

	if (isChangingPage) return null;

	return (
		<AnimatePresence>
			{testWebhook && (
				<TestWebhookPill
					key={`${testWebhook.webhookId}-${testWebhook.expiresAt}`}
					testWebhook={testWebhook}
				/>
			)}
		</AnimatePresence>
	);
};

const TestWebhookPill = ({
	testWebhook,
}: {
	testWebhook: ActiveTestWebhook;
}) => {
	const [timeRemain, setTimeRemain] = useState(
		() => testWebhook.expiresAt - Date.now(),
	);
	const [copied, setCopied] = useState(false);
	const url = resolveApiEndpointUrl(
		import.meta.env.VITE_API_URL,
		`webhooks/test/${testWebhook.webhookId}`,
	);

	useEffect(() => {
		const updateCountdown = () => {
			const remaining = testWebhook.expiresAt - Date.now();
			setTimeRemain(remaining);
			const state = useWebhookStore.getState();
			if (remaining <= 0 && state.testWebhook === testWebhook)
				state.clearTestWebhook();
		};
		updateCountdown();
		const interval = setInterval(updateCountdown, 1000);
		return () => clearInterval(interval);
	}, [testWebhook]);

	const handleCopy = () => {
		navigator.clipboard.writeText(url);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	if (timeRemain <= 0) return null;

	const totalSeconds = Math.ceil(timeRemain / 1000);
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;

	const formattedTime = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

	return (
		<motion.div
			initial={{ y: -50, opacity: 0 }}
			animate={{ y: 0, opacity: 1 }}
			exit={{ y: -50, opacity: 0 }}
			transition={{ type: "spring", stiffness: 300, damping: 25 }}
			className="absolute top-2 left-4 z-10 h-max inset-0 mx-auto flex items-center bg-sidebar rounded-full border border-sidebar-border shadow-md p-1 w-max"
		>
			<Button
				size="sm"
				variant="ghost"
				onClick={handleCopy}
				disabled={!url}
				className="rounded-full flex items-center gap-2 hover:bg-sidebar-accent text-sidebar-foreground transition-colors px-4"
			>
				{copied ? (
					<HugeiconsIcon icon={CopyCheck} size={16} className="text-success" />
				) : (
					<HugeiconsIcon icon={CopyIcon} size={16} />
				)}
				<span className="font-medium text-sm">
					{copied ? "Copied!" : "Copy Test URL"}
				</span>
			</Button>

			<div className="flex items-center gap-2 border-l border-sidebar-border pl-3 pr-4 h-5">
				<div className="w-1.5 h-1.5 rounded-full bg-success-foreground animate-pulse" />
				<span className="text-xs font-mono text-sidebar-foreground/70 tabular-nums">
					{formattedTime}
				</span>
			</div>
		</motion.div>
	);
};
