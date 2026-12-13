import {
	ReactFlowProvider,
	useReactFlow,
	useStore,
	useViewport,
} from "@xyflow/react";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import "@xyflow/react/dist/style.css";
import {
	ArrowRight,
	Check,
	Maximize2,
	Minus,
	PanelsTopLeft,
	Plus,
} from "lucide-react";
import {
	motion,
	useReducedMotion,
	useScroll,
	useTransform,
} from "motion/react";
import { useRef } from "react";
import { TemplateCard } from "@/components/templates/TemplateCard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
	ControlButton,
	TestButton,
} from "@/components/workflow-editor/canvas/CanvasButtons";
import { FlowCanvas } from "@/components/workflow-editor/canvas/FlowCanvas";
import { NodeItem, SearchNode } from "@/components/workflow-editor/NodePicker";

import { ExpressionInput } from "@/components/workflow-editor/node-editor/ExpressionInput";
import { useGetPublicTemplates } from "@/queries/templates";
import { examples } from "./examples";

import { createMockNode } from "./hero/workflow-data";

type Steps = [string, string, string];
function scenarioData(s: {
	title: string;
	tasks: Steps;
	steps: Steps;
	outputs: Steps;
}) {
	return {
		...s,
		nodes: s.tasks.map((task, i) =>
			createMockNode(
				`demo${i}`,
				task,
				s.steps[i] ?? task,
				i ? "action" : "trigger",
				{ x: i * 208, y: 0 },
				i ? [{ name: "input", label: "Input" }] : [],
				i < 2 ? [{ name: "output", label: "Output" }] : [],
			),
		),
	};
}
const scenarios = [
	scenarioData(examples[0]),
	...examples.slice(1).map(scenarioData),
] as const;
const edges = [0, 1].map((i) => ({
	id: `link${i}`,
	source: `demo${i}`,
	target: `demo${i + 1}`,
	sourceHandle: "output",
	targetHandle: "input",
	type: "workflow",
}));

function useRun() {
	const [step, setStep] = useState(-1);
	const running = step >= 0 && step < 3;
	useEffect(() => {
		if (!running) return;
		const timer = setTimeout(() => setStep(step + 1), 750);
		return () => clearTimeout(timer);
	}, [running, step]);
	return { step, running, start: () => setStep(0) };
}

function PreviewControls({
	running,
	run,
}: {
	running: boolean;
	run: () => void;
}) {
	const flow = useReactFlow();
	const { zoom } = useViewport();
	const width = useStore((s) => s.width);
	const height = useStore((s) => s.height);
	const { fitView } = flow;
	useEffect(() => {
		if (width && height) void fitView({ padding: 0.1, maxZoom: 1.22 });
	}, [width, height, fitView]);
	return (
		<div className="absolute bottom-7 left-1/2 z-5 -translate-x-1/2 flex gap-3 items-center whitespace-nowrap">
			<div className="flex h-9 items-center gap-0.5 rounded-lg border border-border bg-sidebar-accent px-1.5 py-1">
				<ControlButton onClick={() => flow.zoomOut()} title="Zoom out">
					<Minus size={16} />
				</ControlButton>
				<span className="text-[13px] min-w-9 text-center">
					{Math.round(zoom * 100)}
				</span>
				<ControlButton onClick={() => flow.zoomIn()} title="Zoom in">
					<Plus size={16} />
				</ControlButton>
				<div className="mx-0.5 h-4 w-px bg-border" />
				<ControlButton
					onClick={() => flow.fitView({ padding: 0.2, maxZoom: 1.22 })}
					title="Zoom to fit all nodes"
				>
					<Maximize2 size={15} />
				</ControlButton>
			</div>
			<TestButton isPending={running} handleExecute={run} />
		</div>
	);
}
function Demo({
	scenario,
	onChange,
}: {
	scenario: number;
	onChange: (i: number) => void;
}) {
	const { step, running, start } = useRun();
	const [selected, select] = useState(1);
	const [provider, setProvider] = useState("OpenAI");
	const [tab, setTab] = useState("nodes");
	const [query, search] = useState("");
	const ref = useRef(null);
	const { scrollYProgress } = useScroll({
		target: ref,
		offset: ["start end", "center center"],
	});
	const rotateX = useTransform(scrollYProgress, [0, 1], [4, 0]);
	const reduce = useReducedMotion();
	const [compact, setCompact] = useState(
		() => window.matchMedia("(max-width: 540px)").matches,
	);
	useEffect(() => {
		const media = window.matchMedia("(max-width: 540px)");
		const update = () => setCompact(media.matches);
		media.addEventListener("change", update);
		return () => media.removeEventListener("change", update);
	}, []);
	const data = scenarios[scenario] ?? scenarios[0];
	const status = (i: number) =>
		step > i ? "complete" : step === i ? "running" : "waiting";
	const inspect = (index: number) => {
		search("");
		select(index);
		setTab("editor");
	};
	const matches = data.nodes.filter((n) =>
		n.data.ui.name.toLowerCase().includes(query.toLowerCase()),
	);
	return (
		<section id="product" className="fm-width fm-product" ref={ref}>
			<h2>
				{
					[
						"From checkout outage to Slack alert",
						"From sales inquiry to spreadsheet",
						"From meeting notes to follow-up email",
					][scenario]
				}
			</h2>
			<motion.div className="fm-window" style={reduce ? {} : { rotateX }}>
				<div className="fm-editor-header">
					<PanelsTopLeft size={18} />
					<select
						aria-label="Sample workflow"
						value={scenario}
						onChange={(event) => onChange(Number(event.target.value))}
						className="bg-accent py-1 px-2.5 rounded-md text-sm tracking-wide truncate"
					>
						{scenarios.map(({ title }, i) => (
							<option key={title} value={i}>
								{title}
							</option>
						))}
					</select>
					<span>Simulated run</span>
				</div>
				<div className="fm-editor">
					<div className="fm-flow">
						<FlowCanvas
							editable={false}
							embeddedPreview
							fitView
							fitViewOptions={{
								duration: 0,
								padding: 0.12,
								minZoom: 0.5,
								maxZoom: 1.22,
							}}
							nodes={data.nodes.map((n, i) => ({
								...n,
								width: 100,
								height: 76,
								position: compact ? { x: i * 120, y: 0 } : n.position,
								className: status(i),
								selected: tab === "editor" && i === selected,
							}))}
							edges={edges.map((edge, i) => ({
								...edge,
								animated: step === i + 1 && !reduce,
								className: status(i + 1),
							}))}
							onNodeClick={(_, node) =>
								inspect(data.nodes.findIndex((item) => item.id === node.id))
							}
						>
							<PreviewControls
								running={running}
								run={() => {
									search("");
									start();
									setTab("runs");
								}}
							/>
						</FlowCanvas>
					</div>
					<aside className="bg-sidebar p-2 pt-5 text-sm">
						<Tabs
							value={tab}
							onValueChange={(value) => {
								search("");
								setTab(value);
							}}
						>
							<TabsList className="ml-2 px-2 py-1.5 gap-2 mb-1 shrink-0">
								<TabsTrigger value="nodes">Nodes</TabsTrigger>
								<TabsTrigger value="editor">Editor</TabsTrigger>
								<TabsTrigger value="runs">Runs</TabsTrigger>
							</TabsList>
							<TabsContent value="nodes">
								<SearchNode onChange={search} />
								{(["trigger", "action"] as const).map((type) => {
									const group = matches.filter((n) => n.data.type === type);
									return (
										group.length > 0 && (
											<div key={type} className="p-2">
												<div className="text-muted-foreground text-xs p-2">
													{type === "trigger" ? "Triggers" : "Actions"}
												</div>
												{group.map((n) => (
													<div
														className="p-1.5 pl-2.5 hover:bg-background rounded-sm"
														key={n.id}
													>
														<NodeItem
															node={{ task: n.data.task, name: n.data.ui.name }}
															onClick={() => inspect(data.nodes.indexOf(n))}
														/>
													</div>
												))}
											</div>
										)
									);
								})}
								{!matches.length && (
									<div className="p-4">No matching nodes in this workflow.</div>
								)}
							</TabsContent>
							<TabsContent value="editor" className="grid gap-4 p-3">
								<strong>{data.steps[selected]}</strong>
								{selected === 1 && (
									<div>
										<label className="block mb-3">
											Provider
											<select
												value={provider}
												onChange={(e) => setProvider(e.target.value)}
												className="block w-full bg-card rounded-md p-2 mt-1"
											>
												{models.map((m) => (
													<option key={m}>{m}</option>
												))}
											</select>
										</label>
										Prompt
										<div className="bg-card rounded-md p-3 mt-2">
											{
												[
													"Classify the urgency of the ticket and summarize the issue.",
													"Score purchase intent and extract the number of seats.",
													"Summarize the meeting and extract the next action.",
												][scenario]
											}
										</div>
									</div>
								)}
								{selected > 0 && (
									<div>
										Input
										<div className="bg-card rounded-md p-3 mt-2">
											{data.outputs[selected - 1]}
										</div>
									</div>
								)}
								<div>
									{selected === 1
										? "Sample output (simulated)"
										: "Sample output"}
									<div className="bg-card rounded-md p-3 mt-2">
										{data.outputs[selected]}
									</div>
								</div>
							</TabsContent>
							<TabsContent value="runs" className="p-2">
								<output className="block px-2 pb-2">
									{step === -1
										? "Test the workflow to see a run."
										: running
											? "Running…"
											: "Workflow completed"}
								</output>
								{step >= 0 &&
									data.nodes.map(
										(
											{
												id,
												data: {
													ui: { icon: Icon },
													name,
												},
											},
											i,
										) => (
											<button
												type="button"
												key={id}
												className="flex w-full gap-2 items-start text-left p-2 hover:bg-background rounded"
												onClick={() => inspect(i)}
											>
												<Icon className="size-5 shrink-0" />
												<span className="flex-1">
													{name}
													<span className="block text-xs text-muted-foreground mt-1">
														{step > i ? data.outputs[i] : status(i)}
													</span>
												</span>
												{step > i && (
													<Check size={16} className="text-green-700" />
												)}
											</button>
										),
									)}
							</TabsContent>
						</Tabs>
					</aside>
				</div>
			</motion.div>
		</section>
	);
}
function TestExample() {
	const { step, running, start } = useRun();
	return (
		<div className="fm-panel">
			<strong>Support triage</strong>
			{["Ticket received", "Priority classified", "Slack notification"].map(
				(label, i) => (
					<div className="fm-row" key={label}>
						{label}
						<b>
							{step === i
								? "Running…"
								: step > i || (step === -1 && i < 2)
									? "✓ Done"
									: step < 0
										? "Failed"
										: "Waiting"}
						</b>
					</div>
				),
			)}
			<output>
				{step < 0
					? "Channel missing. Retry with #support selected."
					: running
						? "Testing with #support…"
						: "Success. Alert delivered to #support."}
			</output>
			<Button
				variant="primary"
				size="compact"
				type="button"
				disabled={running}
				className="fm-button"
				onClick={start}
			>
				{step < 0 ? "Fix channel and retry" : "Test again"}
			</Button>
		</div>
	);
}
const token = "{{Classify Ticket Priority.content}}";
function ExpressionExample() {
	const [value, setValue] = useState(`Priority: ${token}`);
	return (
		<ReactFlowProvider initialNodes={scenarios[0].nodes}>
			<div className="fm-panel">
				<strong>Slack · Send message</strong>
				<label htmlFor="fm-message">Message</label>
				<ExpressionInput
					currentNodeId="demo2"
					id="fm-message"
					multiline
					value={value}
					onChange={setValue}
					className="border! border-solid! border-input!"
				/>
				<p>
					Type <code>{"{{"}</code> to choose a node. Add <code>.content</code>{" "}
					inside the braces to use its text.
				</p>
				<div className="fm-result">
					Sample message
					<br />
					<b>
						{value
							.replaceAll(token, scenarios[0].outputs[1])
							.replaceAll(
								"{{Classify Ticket Priority}}",
								JSON.stringify({ content: scenarios[0].outputs[1] }),
							)
							.replaceAll("{{New ticket}}", scenarios[0].outputs[0])}
					</b>
				</div>
				<button type="button" onClick={() => setValue(`Priority: ${token}`)}>
					Reset example
				</button>
			</div>
		</ReactFlowProvider>
	);
}
function TemplateExample() {
	const { data } = useGetPublicTemplates();
	const template = data?.pages[0]?.templates[0];
	return (
		<div className="fm-panel">
			{template ? (
				<a href={`/templates/${template.id}`}>
					<TemplateCard template={template} />
				</a>
			) : (
				<>
					<strong>Workflow templates</strong>
					<p>
						Preview the steps in a workflow, copy it to your workspace and
						connect your accounts.
					</p>
				</>
			)}
			<Button asChild variant="primary" size="compact" className="fm-button">
				<a href="/templates">
					Browse templates <ArrowRight size={16} />
				</a>
			</Button>
		</div>
	);
}
const chapters = [
	[
		"Find the failed step",
		"The AI flagged an outage, but Slack never got the alert. Fix the missing channel and retry.",
	],
	[
		"Write the Slack alert",
		"Use an expression to put the priority from the AI step into the message.",
	],
	[
		"Explore other workflows",
		"Open a template to inspect its nodes before copying it into your workspace.",
	],
];
const chapterExamples = [TestExample, ExpressionExample, TemplateExample];
function Chapters() {
	const [active, setActive] = useState(0);
	const Example = chapterExamples[active] ?? TestExample;
	const [wide, setWide] = useState(() => window.innerWidth > 900);

	useEffect(() => {
		const media = window.matchMedia("(min-width: 901px)");
		const update = () => setWide(media.matches);
		media.addEventListener("change", update);
		return () => media.removeEventListener("change", update);
	}, []);
	return (
		<section className="fm-width fm-features" id="features">
			<h2>Inside a support workflow</h2>
			<div className="fm-chapters">
				<div>
					{chapters.map(([title, copy], i) => (
						<div key={title} data-index={i}>
							<button
								type="button"
								aria-pressed={i === active}
								onClick={() => setActive(i)}
							>
								<span>0{i + 1}</span>
								<strong>{title}</strong>
								{copy}
							</button>
							{!wide && active === i && (
								<div className="fm-small-example">
									<Example />
								</div>
							)}
						</div>
					))}
				</div>
				<div className="fm-stage" data-color={active}>
					{wide && <Example />}
				</div>
			</div>
		</section>
	);
}
const models = ["OpenAI", "Anthropic", "Gemini", "DeepSeek", "OpenRouter"];
export default function Showcase({
	children,
	scenario,
	change,
}: {
	children: ReactNode;
	scenario: number;
	change: (index: number) => void;
}) {
	return (
		<>
			<Demo key={scenario} scenario={scenario} onChange={change} />
			<Chapters />
			{children}
		</>
	);
}
