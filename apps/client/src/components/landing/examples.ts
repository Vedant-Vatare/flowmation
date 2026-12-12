type Steps = [string, string, string];
export const examples = [
	{
		title: "Support triage",
		tasks: ["trigger.webhook", "action.ai", "action.slack"],
		steps: ["New ticket", "Classify Ticket Priority", "Alert support"],
		outputs: [
			"“Our customers can’t check out.”",
			"Urgent · Checkout outage",
			"#support · Urgent · Checkout outage",
		],
	},
	{
		title: "Lead qualification",
		tasks: ["trigger.webhook", "action.ai", "action.google_sheets"],
		steps: ["New lead", "Score lead", "Add to pipeline"],
		outputs: [
			"“We need 50 seats this month.”",
			"High intent · 50 seats",
			"Added a row to Sales leads",
		],
	},
	{
		title: "Meeting follow-ups",
		tasks: ["trigger.webhook", "action.ai", "action.gmail"],
		steps: ["Meeting notes", "Summarize notes", "Send follow-up"],
		outputs: [
			"“Nora will share the mockups on Friday.”",
			"Nora · Share mockups by Friday",
			"Email sent · Next steps for Friday",
		],
	},
] as const satisfies readonly {
	title: string;
	tasks: Steps;
	steps: Steps;
	outputs: Steps;
}[];
