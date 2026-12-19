import { useQuery } from "@tanstack/react-query";
import api from "@/apis/axios";
import { localAuth } from "@/utils/auth";

const usageMeters = [
	["workflows", "Workflows"],
	["monthly", "Monthly runs"],
	["daily", "Daily runs"],
	["monthlyAttempts", "Monthly steps"],
] as const;

type UsageMetric = (typeof usageMeters)[number][0];
type CloudUsageResponse =
	| { role: "admin" | "local" }
	| {
			role: "free";
			used: Record<UsageMetric, number>;
			limits: Record<UsageMetric, number>;
			resetAt: string;
	  };

export function CloudUsage() {
	const { data, isError } = useQuery({
		queryKey: ["cloud-usage"],
		gcTime: 0,
		enabled: !localAuth,
		queryFn: async () => (await api.get<CloudUsageResponse>("/usage")).data,
		refetchInterval: 60_000,
		refetchOnMount: "always",
	});
	if (localAuth || data?.role === "local") return null;
	if (isError)
		return (
			<p className="text-sm text-muted-foreground">
				Cloud usage is temporarily unavailable.
			</p>
		);
	if (!data) return null;
	if (data.role !== "free")
		return (
			<p className="text-sm text-muted-foreground">
				Cloud admin · Unlimited usage
			</p>
		);

	return (
		<section
			aria-label="Cloud usage"
			className="rounded-xl border bg-card p-4 space-y-3"
		>
			<div className="flex flex-wrap gap-2 justify-between items-center">
				<h2 className="text-sm font-medium">Cloud usage · Free</h2>
				<span className="text-xs text-muted-foreground">
					Monthly reset{" "}
					{new Date(data.resetAt).toLocaleDateString(undefined, {
						month: "short",
						day: "numeric",
						timeZone: "UTC",
					})}{" "}
					UTC
				</span>
			</div>
			<div className="grid grid-cols-2 md:grid-cols-4 gap-4">
				{usageMeters.map(([metric, label]) => (
					<UsageMeter
						key={metric}
						label={label}
						used={data.used[metric] ?? 0}
						limit={data.limits[metric] ?? 1}
					/>
				))}
			</div>
		</section>
	);
}

function getMeterStatus(usageRatio: number) {
	if (usageRatio >= 1)
		return { color: "bg-destructive", warning: "Limit reached" };
	if (usageRatio >= 0.95)
		return { color: "bg-destructive", warning: "Almost at limit" };
	if (usageRatio >= 0.8) return { color: "bg-amber-500", warning: "80% used" };
	return { color: "bg-primary", warning: null };
}

function UsageMeter({
	label,
	used,
	limit,
}: {
	label: string;
	used: number;
	limit: number;
}) {
	const usageRatio = used / limit;
	const { color, warning } = getMeterStatus(usageRatio);
	const percentage = Math.min(100, usageRatio * 100);
	return (
		<div className="space-y-1.5">
			<p className="text-xs text-muted-foreground">{label}</p>
			<p className="text-sm font-medium tabular-nums">
				{used.toLocaleString()} / {limit.toLocaleString()}
			</p>
			<div className="rounded-full bg-muted overflow-hidden h-1.5">
				<div
					className={`h-full ${color}`}
					style={{ width: `${percentage}%` }}
				/>
			</div>
			{warning && <output className="text-xs">{warning}</output>}
		</div>
	);
}
