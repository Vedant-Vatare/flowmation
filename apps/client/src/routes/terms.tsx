import { createFileRoute } from "@tanstack/react-router";
import { Footer } from "@/components/landing/Footer";
import { Navbar } from "@/components/landing/Navbar";

export const Route = createFileRoute("/terms")({ component: Terms });

const sections = [
	[
		"Using Flowmation",
		"Flowmation is a personal workflow automation project. These terms cover the hosted service and your use of the project, including self-hosted installations. By creating an account or using Flowmation after receiving these terms, you agree to them. If you disagree, do not use the service. If you act for an organization, you must have authority to bind it. Any separate software license governs your rights to copy, modify and distribute the software.",
	],
	[
		"Your account and permissions",
		"Protect your credentials, grant only the access a workflow needs and revoke unused connections. Only process data and access accounts you are authorized to use. You are responsible for your instructions, the content you provide, permissions from others and compliance with applicable law and provider rules. Do not use Flowmation for spam, unauthorized access, infringement or disruption.",
	],
	[
		"Real actions and costs",
		"Even a test run can send a real message, publish content, delete records, change permissions or trigger charges. Retries can repeat actions. Runs can also fail, arrive late or stop halfway. You are responsible for reviewing templates, inputs, recipients and permissions, testing with safe data, setting spending limits, keeping backups and monitoring results. Stopping a workflow may not reverse actions already taken.",
	],
	[
		"Connected apps and AI",
		"You authorize Flowmation to process your data and send it to the services your workflows connect to. Those providers apply their own terms, rates and data practices. You are responsible for provider charges. APIs can change or become unavailable. AI output can be inaccurate or misleading. Verify results and require human review before consequential actions. Do not rely on Flowmation for safety-critical decisions.",
	],
	[
		"Self-hosted installations",
		"The operator manages the server, network, access controls, encryption keys, updates, backups, restoration and incident response. The operator is responsible for informing users how their data is handled. Project maintainers do not manage independent installations or guarantee recovery. Connected services can receive data even when you host Flowmation yourself.",
	],
	[
		"Availability and warranties",
		"To the fullest extent permitted by law, Flowmation is provided as is and as available. The project creator, maintainers and contributors disclaim express and implied warranties, including merchantability, fitness for a particular purpose and non-infringement. We do not guarantee uninterrupted service, error-free results, security or compatibility. Features and availability may change. We may restrict access to address abuse or security risks.",
	],
	[
		"Limits on liability",
		"To the fullest extent permitted by applicable law, Flowmation, its creator, maintainers and contributors are not liable for losses arising from your configuration, misunderstanding of a workflow, unintended or duplicate actions, service interruptions, third-party failures, AI output or operation of a self-hosted instance. This includes data loss, account restrictions, unexpected charges, lost profits, business interruption and indirect, incidental, special or consequential damages, even if foreseeable.",
	],
	[
		"Rights you keep",
		"Nothing here excludes liability for fraud, deliberate misconduct, death or personal injury caused by negligence, or any liability the law does not allow us to exclude. Mandatory consumer protections and your right to seek legal remedies remain in place.",
	],
	[
		"Changes and ending use",
		"We will post revisions here with a new date and provide additional notice or seek agreement when required. To stop using Flowmation, disable active workflows and schedules, revoke connected accounts at each provider and export data you need. Signing out alone does not stop automations. For a self-hosted instance, contact its operator for help.",
	],
] as const;

function Terms() {
	return (
		<div className="min-h-screen bg-sidebar">
			<Navbar showLandingLinks={false} />
			<main className="mx-auto max-w-3xl px-6 pt-28 pb-20">
				<h1 className="text-3xl font-semibold mb-2">Terms of Use</h1>
				<p className="text-sm text-muted-foreground mb-8">
					Last updated December 13, 2026 ·{" "}
					<a className="underline" href="/privacy">
						Privacy Policy
					</a>
				</p>
				<div className="space-y-8 text-[15px] leading-relaxed text-muted-foreground">
					{sections.map(([title, body], i) => (
						<section key={title}>
							<h2 className="text-lg font-medium text-foreground mb-3">
								{i + 1}. {title}
							</h2>
							<p>{body}</p>
						</section>
					))}
				</div>
			</main>
			<Footer />
		</div>
	);
}
