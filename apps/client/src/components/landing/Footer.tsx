export const repo = "https://github.com/Vedant-Vatare/flowmation";

const footerLinks = [
	["Templates", "/templates"],
	["GitHub", repo],
	["Terms", "/terms"],
	["Privacy", "/privacy"],
] as const;

export function FooterLinks() {
	return (
		<>
			{footerLinks.map(([name, href]) => (
				<a
					key={name}
					href={href}
					className="inline-flex min-h-11 items-center hover:underline underline-offset-4"
				>
					{name}
				</a>
			))}
		</>
	);
}

export function Footer() {
	return (
		<footer className="border-t border-border">
			<div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-1 px-6 py-6 text-sm sm:flex-row">
				<a
					href="/"
					className="inline-flex min-h-11 items-center font-medium text-foreground"
				>
					© {new Date().getFullYear()} Flowmation
				</a>
				<nav
					aria-label="Footer"
					className="flex flex-wrap justify-center gap-x-6 text-muted-foreground"
				>
					<FooterLinks />
				</nav>
			</div>
		</footer>
	);
}
