import { ArrowRight } from "lucide-react";
import type { CatalogTemplate } from "@/apis/templates";
import { cn } from "@/lib/utils";
import { getTemplateIntegrations, getTriggerLabel } from "@/utils/templates";

type TemplateCardProps = {
	template: CatalogTemplate;
	className?: string;
};

export const TemplateCard = ({ template, className }: TemplateCardProps) => {
	const apps = getTemplateIntegrations(template);
	const trigger = getTriggerLabel(template.integrationsUsed ?? []);
	const visibleApps = apps.slice(0, 3);
	const extraCount = apps.length - visibleApps.length;

	return (
		<article
			className={cn(
				"group flex h-full min-h-37 flex-col rounded-lg border bg-card p-4 transition-colors duration-150 hover:border-primary/30 [a:focus-visible_&]:border-primary/30",
				className,
			)}
		>
			<div className="flex items-start justify-between gap-2">
				<div className="flex items-center">
					{visibleApps.length ? (
						<div className="flex items-center -space-x-1.5">
							{visibleApps.map((app) => {
								const Icon = app.ui.icon;
								return (
									<span
										key={app.key}
										className="inline-flex size-7 items-center justify-center rounded-full border bg-background shadow-sm"
										aria-hidden="true"
										title={app.label}
									>
										<Icon className="size-3.5" />
									</span>
								);
							})}
							{extraCount > 0 ? (
								<span className="inline-flex size-7 items-center justify-center rounded-full border bg-muted text-[10px] font-medium text-muted-foreground">
									+{extraCount}
								</span>
							) : null}
						</div>
					) : (
						<span
							className="inline-flex size-7 items-center justify-center rounded-full border bg-muted"
							aria-hidden="true"
						>
							<span className="size-2 rounded-full bg-muted-foreground/30" />
						</span>
					)}
				</div>

				{trigger ? (
					<span className="inline-flex shrink-0 items-center rounded-full border bg-muted px-2 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground">
						{trigger}
					</span>
				) : null}
			</div>
			<h3 className="mt-3 line-clamp-2 text-sm font-medium leading-snug text-foreground text-balance">
				{template.title}
			</h3>
			{template.description ? (
				<p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
					{template.description.split("\n")[0]}
				</p>
			) : null}

			<div className="mt-auto flex items-center justify-between gap-3 pt-5">
				<div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] leading-none">
					{template.difficulty && (
						<span className="capitalize text-muted-foreground">
							{template.difficulty} ·
						</span>
					)}
					{template.category ? (
						<span className="truncate text-xs font-semibold text-foreground">
							{template.category}
						</span>
					) : null}
					{template.category && template.nodeCount != null ? (
						<span className="text-muted-foreground/60">·</span>
					) : null}
					{template.nodeCount != null ? (
						<span className="tabular-nums text-muted-foreground">
							{template.nodeCount} {template.nodeCount === 1 ? "step" : "steps"}
						</span>
					) : null}
				</div>
				<ArrowRight
					aria-hidden="true"
					className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary [a:focus-visible_&]:text-primary"
				/>
			</div>
		</article>
	);
};
