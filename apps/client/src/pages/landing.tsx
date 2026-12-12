import { ArrowDown, ArrowRight, Menu, X } from "lucide-react";
import { useInView } from "motion/react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Integrations } from "@/components/landing/Integrations";
import { TicketRun } from "@/components/landing/TicketRun";
import "@/components/landing/landing.css";

const Showcase = lazy(() => import("@/components/landing/Showcase"));
const repo = "https://github.com/Vedant-Vatare/flowmation";
const links = [
	["Product", "#product"],
	["Templates", "/templates"],
	["Integrations", "#integrations"],
	["Pricing", "#pricing"],
	["GitHub", repo],
];
function Brand() {
	return (
		<a href="#top" className="fm-brand" aria-label="Flowmation home">
			<span aria-hidden="true">
				<i />
				<i />
				<i />
			</span>
			Flowmation
		</a>
	);
}
function Signup({ short = false }) {
	return (
		<a className="fm-button" href="/auth/signup">
			{short ? "Start free" : "Start building for free"}
			<ArrowRight size={18} />
		</a>
	);
}
function Navigation() {
	const [open, setOpen] = useState(false);
	const toggle = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (!open) return;
		function close(event: KeyboardEvent) {
			if (event.key === "Escape") {
				setOpen(false);
				toggle.current?.focus();
			}
		}
		document.addEventListener("keydown", close);
		return () => document.removeEventListener("keydown", close);
	}, [open]);
	return (
		<header className="fm-header">
			<div className="fm-width">
				<Brand />
				<nav id="fm-links" data-open={open}>
					{links.map(([name, url]) => (
						<a key={name} onClick={() => setOpen(false)} href={url}>
							{name}
						</a>
					))}
					<a className="fm-mobile-login" href="/auth/login">
						Log in
					</a>
				</nav>
				<a className="fm-login" href="/auth/login">
					Log in
				</a>
				<Signup short />
				<button
					type="button"
					className="fm-menu"
					ref={toggle}
					aria-controls="fm-links"
					aria-label="Toggle navigation"
					aria-expanded={open}
					onClick={() => setOpen(!open)}
				>
					{open ? <X /> : <Menu />}
				</button>
			</div>
		</header>
	);
}
function Intro({
	scenario,
	change,
}: {
	scenario: number;
	change: (i: number) => void;
}) {
	return (
		<section className="fm-width fm-intro">
			<div>
				<h1>
					Your AI can do
					<br />
					more than <em>reply.</em>
				</h1>
				<p>
					Build workflows on a visual canvas. Let AI flag urgent tickets, score
					sales leads or turn meeting notes into follow-up emails.
				</p>
				<div className="fm-actions">
					<Signup />
					<a href="#product">
						<ArrowDown size={20} />
						Try the workflow
					</a>
				</div>
				<small>
					Free to start.{" "}
					<a href={`${repo}#self-host-with-docker`}>Self-host with Docker</a>.
				</small>
			</div>
			<TicketRun scenario={scenario} change={change} />
		</section>
	);
}
function FooterWordmark() {
	const ref = useRef<HTMLDivElement>(null);
	const started = useInView(ref, { once: true, amount: 0.45 });
	return (
		<div
			ref={ref}
			className="fm-word"
			data-started={started}
			aria-hidden="true"
		>
			{Array.from("Flowmation", (letter, index) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: fixed wordmark with repeated letters
					key={`${letter}-${index}`}
					style={{ animationDelay: `${index * 115}ms` }}
				>
					{letter}
				</span>
			))}
		</div>
	);
}

function Closing() {
	return (
		<>
			<section className="fm-width fm-price" id="pricing">
				<h2>Where will your workflows run?</h2>
				<div>
					<article>
						<h3>Flowmation Cloud</h3>
						<strong>Free</strong>
						<p>
							Unlimited workflows, all integrations and real-time execution
							logs. Community support included.
						</p>
						<Signup short />
					</article>
					<article>
						<h3>Self-hosted</h3>
						<strong>Docker</strong>
						<p>
							Run Flowmation on your machine or server. Connect your own
							accounts and keep control of your data.
						</p>
						<a className="fm-button" href={`${repo}#self-host-with-docker`}>
							Installation guide <ArrowRight size={18} />
						</a>
					</article>
				</div>
			</section>
			<footer>
				<div className="fm-width">
					<div className="fm-finish">
						<svg
							className="fm-rails"
							aria-hidden="true"
							viewBox="0 0 1000 90"
							preserveAspectRatio="none"
						>
							{[0, 1, 2].map((i) => (
								<path
									key={i}
									d={`M0 ${12 + i * 13} H320 Q360 ${12 + i * 13} 380 ${35 + i * 13} T470 ${55 + i * 13} M1000 ${12 + i * 13} H680 Q640 ${12 + i * 13} 620 ${35 + i * 13} T530 ${55 + i * 13}`}
									pathLength="1"
								/>
							))}
						</svg>
						<Brand />
						<h2>What will you automate first?</h2>
						<div className="fm-actions">
							<Signup />
							<a href="/templates">Browse templates</a>
						</div>
					</div>
					<div className="fm-bottom">
						<span>© {new Date().getFullYear()} Flowmation</span>
						{[...links, ["Privacy", "/privacy"]].map(([name, url]) => (
							<a key={name} href={url}>
								{name}
							</a>
						))}
					</div>
					<FooterWordmark />
				</div>
			</footer>
		</>
	);
}
export function LandingPage() {
	const [scenario, change] = useState(0);
	return (
		<div className="fm" id="top">
			<Navigation />
			<main>
				<Intro scenario={scenario} change={change} />
				<Suspense
					fallback={<div className="fm-loading">Loading workflow preview…</div>}
				>
					<Showcase scenario={scenario} change={change}>
						<Integrations />
					</Showcase>
				</Suspense>
				<Closing />
			</main>
		</div>
	);
}
