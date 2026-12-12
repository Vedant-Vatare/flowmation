import { ArrowDown, ArrowRight, Menu, X } from "lucide-react";
import { Footer } from "@/components/landing/Footer";
import { Pricing } from "@/components/landing/Pricing";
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
				<Pricing />
				<Footer />
			</main>
		</div>
	);
}
