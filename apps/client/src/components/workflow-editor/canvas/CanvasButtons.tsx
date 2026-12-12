import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
export function ControlButton({
	children,
	onClick,
	title,
	disabled,
	className,
}: {
	children: React.ReactNode;
	onClick?: () => void;
	title?: string;
	disabled?: boolean;
	className?: string;
}) {
	return (
		<button
			type="button"
			className={cn(
				"wf-control-btn inline-flex size-7 items-center justify-center rounded-md border-none bg-transparent p-0 text-foreground cursor-pointer transition-[background,color] duration-150 ease-out outline-none disabled:pointer-events-none disabled:opacity-40",
				className,
			)}
			onClick={onClick}
			title={title}
			disabled={disabled}
		>
			{children}
		</button>
	);
}

export function TestButton({
	isPending,
	handleExecute,
	isSelectingTrigger = false,
}: {
	isPending: boolean;
	handleExecute: () => void;
	isSelectingTrigger?: boolean;
}) {
	return (
		<Button
			variant="outline"
			size="sm"
			className="gap-2 border-border bg-card text-card-foreground shadow-none hover:bg-muted hover:text-foreground dark:bg-card dark:hover:bg-muted"
			aria-pressed={isSelectingTrigger}
			onClick={handleExecute}
			disabled={isPending}
			title="Run this workflow once to test it"
			type="button"
		>
			<Play className="size-3.5 text-primary" />
			{isPending ? "Running…" : "Test workflow"}
		</Button>
	);
}
