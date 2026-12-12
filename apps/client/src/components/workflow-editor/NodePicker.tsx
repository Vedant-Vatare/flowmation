import { SearchIcon, XIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { Input } from "@/components/ui/input";
import type { NodeUI } from "@/constants/nodes";
import { getNodeUI } from "@/utils/nodes/nodes.utils";
export const NodeItem = ({
	node,
	onClick,
}: {
	node: { task: string; name: string };
	onClick: () => void;
}) => {
	const ui: NodeUI = getNodeUI(node.task);
	const Icon = ui.icon;

	return (
		<button
			type="button"
			className="flex gap-2 items-center w-full cursor-pointer"
			onClick={onClick}
		>
			<div
				className="size-6 p-0.5 rounded-sm shrink-0 flex items-center justify-center"
				style={{ background: ui.iconBackground ?? ui.background }}
			>
				{ui.branded ? (
					<Icon className="size-5 rounded-sm shrink-0" />
				) : (
					<Icon
						className="size-5 p-0.5 rounded-sm shrink-0"
						style={{ color: ui.color ?? "currentColor" }}
					/>
				)}
			</div>
			<span className="capitalize">{node.name}</span>
		</button>
	);
};

export const SearchNode = ({
	onChange,
}: {
	onChange: (query: string) => void;
}) => {
	const [query, setQuery] = useState("");

	const handleChange = useCallback(
		(value: string) => {
			setQuery(value);
			onChange(value);
		},
		[onChange],
	);

	return (
		<div className="px-3 pb-2 group">
			<div className="relative">
				<SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none group-focus-within:text-foreground transition-colors" />
				<Input
					value={query}
					onChange={(e) => handleChange(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Escape") handleChange("");
					}}
					aria-label="Search nodes"
					placeholder="Search nodes"
					className="h-8 pl-8 pr-7 text-sm rounded-[10px] bg-muted border-2 border-transparent shadow-none ring-0 focus-visible:ring-0 placeholder:text-muted-foreground/60 hover:bg-secondary/60 focus-visible:bg-secondary/80 focus-visible:border-white/80 transition-colors"
				/>
				{query && (
					<button
						type="button"
						aria-label="Clear search"
						onClick={() => handleChange("")}
						className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
					>
						<XIcon className="size-3.5" />
					</button>
				)}
			</div>
		</div>
	);
};
