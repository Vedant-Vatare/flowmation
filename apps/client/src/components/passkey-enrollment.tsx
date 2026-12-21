import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePasskeyRegistration } from "@/queries/auth";
import { getErrorMessage } from "@/utils/error";

export function PasskeyEnrollment({ onDismiss }: { onDismiss: () => void }) {
	const registration = usePasskeyRegistration();
	if (!browserSupportsWebAuthn()) return null;

	return (
		<section
			aria-labelledby="passkey-enrollment-title"
			className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4"
		>
			<div className="grid gap-1">
				<h2 id="passkey-enrollment-title" className="font-medium">
					Create a passkey
				</h2>
				<p className="text-sm text-muted-foreground">
					Sign in next time with your device or password manager.
				</p>
				{registration.isError && (
					<p role="alert" className="text-sm text-destructive">
						{getErrorMessage(registration.error, "Couldn't add your passkey.")}
					</p>
				)}
			</div>
			<div className="flex flex-wrap gap-2">
				<Button
					variant="ghost"
					onClick={onDismiss}
					disabled={registration.isPending}
				>
					Set up later
				</Button>
				<Button
					variant="primary"
					disabled={registration.isPending}
					onClick={() =>
						registration.mutate(undefined, {
							onSuccess: () => {
								toast.success("Passkey added");
								onDismiss();
							},
						})
					}
				>
					{registration.isPending ? "Waiting for device…" : "Create passkey"}
				</Button>
			</div>
		</section>
	);
}
