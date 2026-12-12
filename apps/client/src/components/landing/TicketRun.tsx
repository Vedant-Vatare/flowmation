import { Check, Mail, RotateCcw } from "lucide-react";
import { useState } from "react";
import Gmail from "@/assets/icons/nodes/gmail.svg?react";
import Sheets from "@/assets/icons/nodes/google-sheets.svg?react";
import Slack from "@/assets/icons/nodes/slack.svg?react";
import { examples } from "./examples";

const destinations = [
	{ Icon: Slack, label: "Slack", channel: "#support" },
	{ Icon: Sheets, label: "Google Sheets", channel: "Sales leads" },
	{ Icon: Gmail, label: "Gmail", channel: "Follow-up" },
] as const;
export function TicketRun({
	scenario,
	change,
}: {
	scenario: number;
	change: (i: number) => void;
}) {
	const [replay, setReplay] = useState(0);
	const { steps, outputs } = examples[scenario] ?? examples[0];
	const { Icon, label, channel } = destinations[scenario] ?? destinations[0];
	return (
		<figure className="ticket-run">
			<div
				className="ticket-board"
				key={`${scenario}-${replay}`}
				aria-live="polite"
			>
				<svg
					viewBox="0 0 600 435"
					aria-hidden="true"
					fill="none"
					strokeLinecap="round"
					strokeLinejoin="round"
				>
					<defs>
						<pattern
							id="ticket-dots"
							width="17"
							height="17"
							patternUnits="userSpaceOnUse"
						>
							<circle cx="2" cy="2" r="1.45" fill="#ccc8c1" />
						</pattern>
					</defs>
					<path d="M69 183l-26 9m20-24-23-7" stroke="#252333" strokeWidth="4" />
					<rect
						x="12"
						y="12"
						width="576"
						height="409"
						rx="50"
						fill="url(#ticket-dots)"
					/>
					{[
						"M350 83 H503 Q550 83 550 129 V166 Q550 204 504 204 H450",
						"M208 228 H111 Q52 228 52 288 V303 Q52 365 114 365 H190",
					].map((d, i) => (
						<g key={d} className={i ? "ticket-second" : "ticket-first"}>
							<path
								className="ticket-line"
								pathLength="100"
								d={d}
								stroke="#21203c"
								strokeWidth="14"
							/>
							<path
								className="ticket-line"
								pathLength="100"
								d={d}
								stroke="#4a65ff"
								strokeWidth="10"
							/>
							<path
								d={d}
								pathLength="100"
								stroke="#ffec70"
								strokeWidth="7"
								className="ticket-pulse"
							/>
						</g>
					))}
					{["translate(550 148) rotate(90)", "translate(141 365)"].map(
						(transform, i) => (
							<g
								key={transform}
								transform={transform}
								className={i ? "ticket-second" : "ticket-first"}
							>
								<g className="ticket-arrow">
									<path
										d="M-12-16 Q-14-23-7-19 L14-3 Q18 0 14 3 L-7 19 Q-14 23-12 16 L-6 0Z"
										fill="#ffdc50"
										stroke="#21203c"
										strokeWidth="2.6"
									/>
									<path d="M-7-14 9-2" stroke="#fff5ae" strokeWidth="2.5" />
								</g>
							</g>
						),
					)}
					<path
						className="ticket-flash"
						d="m517 288 10-21m7 31 21-13m-12 29 23-4"
						stroke="#252333"
						strokeWidth="4"
					/>
				</svg>
				<div className="ticket-in">
					<div>
						<Mail />
						{steps[0]}
						<span>#{2418 + scenario}</span>
					</div>
					<strong>{outputs[0]}</strong>
				</div>
				<div className="ticket-ai">
					<div>
						<i aria-hidden="true" /> {steps[1]}
					</div>
					<strong>{outputs[1]}</strong>
				</div>
				<div className="ticket-out">
					<Icon />
					<div>
						<span>
							{label} · {channel}
						</span>
						<strong>{outputs[2].replace("#support · ", "")}</strong>
					</div>
					<Check />
				</div>
			</div>
			<figcaption>
				<button
					type="button"
					onClick={() => setReplay(replay + 1)}
					aria-label="Replay example"
				>
					<RotateCcw size={15} />
				</button>
				{examples.map(({ title }, i) => (
					<button
						type="button"
						key={title}
						aria-label={title}
						aria-pressed={scenario === i}
						onClick={() => change(i)}
					>
						{["Support", "Sales", "Meetings"][i]}
					</button>
				))}
			</figcaption>
		</figure>
	);
}
