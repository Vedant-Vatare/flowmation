import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { type Control, useWatch } from "react-hook-form";
import {
	Command,
	CommandEmpty,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/components/ui/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { useAIModelsQuery } from "@/queries/nodes";

export function AIModelSelector({
	control,
	value,
	onSelect,
}: {
	control: Control<Record<string, unknown>>;
	value: string;
	onSelect: (modelId: string) => void;
}) {
	const provider = useWatch({ control, name: "provider" });
	const [open, setOpen] = useState(false);
	const { data: models = [], isLoading, isError } = useAIModelsQuery(provider);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<button
					type="button"
					aria-label="Browse AI models"
					className="flex shrink-0 items-center gap-1 rounded-md border border-input bg-muted/50 px-2 text-xs text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
				>
					Browse
					<ChevronDown aria-hidden="true" className="size-3.5" />
				</button>
			</PopoverTrigger>
			<PopoverContent
				align="end"
				aria-label="AI model catalog"
				className="w-80 max-w-[var(--radix-popover-content-available-width)] p-0"
			>
				<Command label="Search AI models">
					<CommandInput placeholder="Search by model name or ID" />
					<CommandList>
						<CommandEmpty>
							{isLoading
								? "Loading models…"
								: isError
									? "Could not load models. Enter a model ID manually."
									: "No models found. Enter a model ID manually."}
						</CommandEmpty>
						{models.map((model) => (
							<CommandItem
								key={model.id}
								value={model.id}
								keywords={[model.name]}
								onSelect={() => {
									onSelect(model.id);
									setOpen(false);
								}}
							>
								<div className="min-w-0 flex-1">
									<div className="truncate">{model.name}</div>
									<div className="truncate text-xs text-muted-foreground">
										{model.id}
									</div>
								</div>
								{value === model.id && (
									<Check aria-label="Current model" className="size-4" />
								)}
							</CommandItem>
						))}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
