import {
	type MotionValue,
	motion,
	useInView,
	useScroll,
	useTransform,
} from "motion/react";
import type { CSSProperties } from "react";
import { useRef } from "react";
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
import SlackIcon from "@/assets/icons/nodes/slack.svg?react";
import TelegramIcon from "@/assets/icons/nodes/telegram.svg?react";

// Clockwise dealing order. Offsets are percentages from the center of the stage.
const apps = [
	{ Icon: GmailIcon, x: -39, y: -30, size: 1, phone: [-36, -32] },
	{ Icon: GithubIcon, x: -23, y: -23, size: 0.88, phone: [-12, -39] },
	{ Icon: GoogleCalendarIcon, x: -7, y: -38, size: 1.24 },
	{ Icon: SlackIcon, x: 18, y: -30, size: 1, phone: [16, -30] },
	{ Icon: NotionIcon, x: 37, y: -36, size: 0.87, phone: [37, -39] },
	{ Icon: GoogleDriveIcon, x: 31, y: -12, size: 0.88 },
	{ Icon: DiscordIcon, x: 42, y: 3, size: 1.05, phone: [40, -19] },
	{ Icon: TelegramIcon, x: 34, y: 25, size: 0.94, phone: [37, 27] },
	{ Icon: GoogleSheetsIcon, x: 19, y: 36, size: 0.87, phone: [13, 38] },
	{ Icon: DropboxIcon, x: -1, y: 37, size: 0.89, phone: [-10, 29] },
	{ Icon: HubspotIcon, x: -20, y: 38, size: 0.86 },
	{ Icon: LinearIcon, x: -33, y: 24, size: 0.93, phone: [-36, 36] },
	{ Icon: ChatgptIcon, x: -42, y: 7, size: 0.86, phone: [-39, 20] },
	{ Icon: JiraIcon, x: -32, y: -8, size: 0.77 },
];

function Statistic({
	progress,
	start,
	label,
}: {
	progress: MotionValue<number>;
	start: number;
	label: string;
}) {
	const opacity = useTransform(progress, [start, start + 0.25], [0.08, 1]);
	const y = useTransform(progress, [start, start + 0.28], ["42%", "0%"]);
	return (
		<motion.strong
			style={
				{
					"--reveal": opacity,
					"--lift": y,
				} as import("motion/react").MotionStyle
			}
		>
			{label}
		</motion.strong>
	);
}

export function Integrations() {
	const section = useRef<HTMLElement>(null);
	const stage = useRef<HTMLDivElement>(null);
	const entered = useInView(stage, { once: true, amount: 0.48 });
	const { scrollYProgress } = useScroll({
		target: section,
		offset: ["start 0.22", "end end"],
	});
	return (
		<section
			id="integrations"
			className="fm-integrations"
			ref={section}
			aria-labelledby="integration-title"
		>
			<div className="fm-deck" ref={stage} data-entered={entered}>
				<div className="fm-apps" aria-hidden="true">
					{apps.map(({ Icon, x, y, size, phone }, i) => (
						<span
							key={x}
							data-mobile={!!phone}
							style={
								{
									"--x": `${x}cqw`,
									"--y": `${y}cqh`,
									"--mobile-x": `${phone?.[0] ?? x}cqw`,
									"--mobile-y": `${phone?.[1] ?? y}cqh`,
									"--size": size,
									"--delay": `${i * 55}ms`,
									"--drift": `${(i % 2 ? 1 : -1) * (4 + (i % 4))}px`,
								} as CSSProperties
							}
						>
							<Icon />
						</span>
					))}
				</div>
				<div className="fm-stats">
					<h2 id="integration-title">Build with Flowmation</h2>
					<Statistic label="55+ nodes" progress={scrollYProgress} start={0} />
					<Statistic
						label="100+ templates"
						progress={scrollYProgress}
						start={0.28}
					/>
					<Statistic
						label="One visual canvas"
						progress={scrollYProgress}
						start={0.56}
					/>
					<a href="/templates">Explore templates →</a>
				</div>
			</div>
		</section>
	);
}
