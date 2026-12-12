import type { FC, SVGProps } from "react";
import CalcomIcon from "@/assets/icons/nodes/calcom.svg?react";
import CalendlyIcon from "@/assets/icons/nodes/calendly.svg?react";
import ChatgptIcon from "@/assets/icons/nodes/chatgpt.svg?react";
import DiscordIcon from "@/assets/icons/nodes/discord.svg?react";
import DropboxIcon from "@/assets/icons/nodes/dropbox.svg?react";
import GithubIcon from "@/assets/icons/nodes/github.svg?react";
import GmailIcon from "@/assets/icons/nodes/gmail.svg?react";
import GoogleCalendarIcon from "@/assets/icons/nodes/google-calendar.svg?react";
import GoogleDriveIcon from "@/assets/icons/nodes/google-drive.svg?react";
import GoogleSheetsIcon from "@/assets/icons/nodes/google-sheets.svg?react";
import HubspotIcon from "@/assets/icons/nodes/hubspot.svg?react";
import JiraIcon from "@/assets/icons/nodes/jira.svg?react";
import LinearIcon from "@/assets/icons/nodes/linear.svg?react";
import NotionIcon from "@/assets/icons/nodes/notion.svg?react";
import PostgresqlIcon from "@/assets/icons/nodes/postgresql.svg?react";
import RazorpayIcon from "@/assets/icons/nodes/razorpay.svg?react";
import SlackIcon from "@/assets/icons/nodes/slack.svg?react";
import TelegramIcon from "@/assets/icons/nodes/telegram.svg?react";

type Integration = {
	icon: FC<SVGProps<SVGSVGElement>>;
	name: string;
	color: string;
};

const icons: Integration[] = [
	{ icon: GmailIcon, name: "Gmail", color: "#EA4335" },
	{ icon: SlackIcon, name: "Slack", color: "#E01E5A" },
	{ icon: GithubIcon, name: "GitHub", color: "#fff" },
	{ icon: NotionIcon, name: "Notion", color: "#fff" },
	{ icon: DiscordIcon, name: "Discord", color: "#5865F2" },
	{ icon: ChatgptIcon, name: "ChatGPT", color: "#10A37F" },
	{ icon: LinearIcon, name: "Linear", color: "#5E6AD2" },
	{ icon: GoogleSheetsIcon, name: "Google Sheets", color: "#34A853" },
	{ icon: GoogleDriveIcon, name: "Google Drive", color: "#4285F4" },
	{ icon: GoogleCalendarIcon, name: "Google Calendar", color: "#4285F4" },
	{ icon: TelegramIcon, name: "Telegram", color: "#26A5E4" },
	{ icon: JiraIcon, name: "Jira", color: "#0052CC" },
	{ icon: HubspotIcon, name: "HubSpot", color: "#FF7A59" },
	{ icon: CalendlyIcon, name: "Calendly", color: "#006BFF" },
	{ icon: RazorpayIcon, name: "Razorpay", color: "#3399FF" },
	{ icon: CalcomIcon, name: "Cal.com", color: "#3B82F6" },
	{ icon: DropboxIcon, name: "Dropbox", color: "#0061FF" },
	{ icon: PostgresqlIcon, name: "PostgreSQL", color: "#4169E1" },
];

import {
	motion,
	useReducedMotion,
	useScroll,
	useTransform,
} from "motion/react";
import { useRef } from "react";

function point(i: number) {
	const angle = i * 0.585;
	const radius = 24 + i * 1.45;
	return { x: 50 + radius * Math.cos(angle), y: 50 + radius * Math.sin(angle) };
}
const track = Array.from({ length: (icons.length - 1) * 20 + 1 }, (_, n) => {
	const { x, y } = point(n / 20);
	return `${x},${y}`;
}).join(" ");
export function Integrations() {
	const ref = useRef(null);
	const { scrollYProgress } = useScroll({
		target: ref,
		offset: ["start end", "end start"],
	});
	const rotation = useTransform(scrollYProgress, [0, 1], [-75, 105]);
	const inverse = useTransform(rotation, (v) => -v);
	const reduce = useReducedMotion();
	const reveal = useTransform(scrollYProgress, [0.28, 0.39], [0, 1]);
	const end = useTransform(scrollYProgress, [0.39, 0.47], [0, 1]);
	return (
		<section id="integrations" className="fm-spiral" ref={ref}>
			<div>
				<motion.div
					className="fm-orbit"
					aria-hidden="true"
					style={reduce ? {} : { rotate: rotation }}
				>
					<svg aria-hidden="true" className="fm-track" viewBox="0 0 100 100">
						<polyline
							points={track}
							stroke="currentColor"
							strokeWidth=".15"
							strokeDasharray=".35 .55"
							fill="none"
						/>
					</svg>
					{icons.map(({ name, icon: Icon, color }, i) => {
						const { x, y } = point(i);
						return (
							<motion.span
								key={name}
								style={{
									left: `${x}%`,
									top: `${y}%`,
									rotate: reduce ? 0 : inverse,
									color: color === "#fff" ? "#222133" : color,
									width: `${6 + i * 0.21}%`,
								}}
							>
								<Icon />
							</motion.span>
						);
					})}
				</motion.div>
				<div className="fm-stats">
					<h2>55+ nodes</h2>
					<motion.strong style={reduce ? {} : { opacity: reveal }}>
						100+ templates
					</motion.strong>
					<motion.p style={reduce ? {} : { opacity: end }}>
						Your tools. One workflow.
					</motion.p>
					<a href="/templates">Explore templates →</a>
				</div>
			</div>
		</section>
	);
}
