export const LegalLinks = () => {
	const terms = (
		<a
			className="font-medium text-foreground underline underline-offset-2"
			href="/terms"
			target="_blank"
			rel="noopener noreferrer"
		>
			Terms of Use
		</a>
	);
	const privacy = (
		<a
			className="font-medium text-foreground underline underline-offset-2"
			href="/privacy"
			target="_blank"
			rel="noopener noreferrer"
		>
			Privacy Policy
		</a>
	);
	return (
		<p className="text-center text-xs leading-5 text-balance text-muted-foreground">
			By continuing, you agree to our {terms} and acknowledge our {privacy}.
		</p>
	);
};
