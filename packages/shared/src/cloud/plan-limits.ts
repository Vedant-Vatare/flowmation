const deployment =
	process.env.FLOWMATION_DEPLOYMENT ??
	(process.env.NODE_ENV === "production" ? "cloud" : "self-hosted");

if (!["cloud", "self-hosted"].includes(deployment))
	throw new Error("Invalid FLOWMATION_DEPLOYMENT");

export const IS_CLOUD = deployment === "cloud";
export const limits = {
	workflows: 10,
	credentials: 100,
	nodes: 100,
	connections: 300,
	monthly: 1000,
	daily: 150,
	minute: 10,
	running: 2,
	queued: 10,
	paused: 5,
	globalRunning: 10,
	globalQueued: 100,
	attempts: 200,
	monthlyAttempts: 20000,
	loop: 100,
	retries: 2,
	depth: 3,
	children: 10,
	runtime: 5 * 60 * 1000,
	nodeTime: 30 * 1000,
	wait: 24 * 60 * 60 * 1000,
	review: 72 * 60 * 60 * 1000,
	importBytes: 5 * 1024 ** 2,
	output: 2 * 1024 ** 2,
	runBytes: 10 * 1024 ** 2,
	outbound: 60,
	webhooks: 100,
	endpoint: 30,
	api: 300,
	imports: 5,
	edits: 180,
	signupPerEmail: 5,
	signupPerIP: 20,
	subscriptions: 5,
};

const rejections = new Map<string, number>();
export function rejectionCounts() {
	return Object.fromEntries(rejections);
}
export class CloudLimit extends Error {
	constructor(
		public code: string,
		message: string,
		public statusCode = 429,
		public resetAt?: string,
	) {
		super(message);
		this.name = "CloudLimit";
		if (IS_CLOUD) rejections.set(code, (rejections.get(code) ?? 0) + 1);
	}
}

export function checkSize(key: keyof typeof limits, value: number) {
	if (value > limits[key])
		throw new CloudLimit(
			key,
			`Cloud limit exceeded for ${key} (maximum ${limits[key]}).`,
		);
}
