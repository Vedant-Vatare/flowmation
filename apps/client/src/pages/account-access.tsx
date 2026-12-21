import { zodResolver } from "@hookform/resolvers/zod";
import {
	signupPasswordRequirements,
	userLoginSchema,
	userSignupSchema,
	verifySignupSchema,
} from "@nodebase/shared";
import {
	browserSupportsWebAuthn,
	browserSupportsWebAuthnAutofill,
	startAuthentication,
	WebAuthnAbortService,
} from "@simplewebauthn/browser";
import { isAxiosError } from "axios";
import { Check, Circle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
	initiatePasskeyAuth,
	loginWithPassword,
	startDiscoverablePasskeyAuth,
	startEmailSignup,
	verifyDiscoverablePasskeyAuth,
	verifyEmailSignup,
	verifyPasskeyAuth,
} from "@/apis/auth";
import BrandIcon from "@/assets/icons/flowmation_logo_light.svg";
import GoogleIcon from "@/assets/icons/nodes/google.svg?react";
import { LegalLinks } from "@/components/LegalLinks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const emailFields = userSignupSchema.extend({
	password: z.string(),
	code: z.string(),
});
const passwordLoginFields = emailFields.extend(userLoginSchema.shape);
const passkeyLoginFields = emailFields.extend({ email: z.email().max(255) });
const verificationFields = verifySignupSchema.omit({ challenge: true });
const emptyFields = { email: "", password: "", code: "" };

export function AccountAccess({ signup }: { signup: boolean }) {
	const [challenge, setChallenge] = useState<string | null>();
	const [passkey, setPasskey] = useState(false);
	const [pickingPasskey, setPickingPasskey] = useState(false);
	const [finishingAutofill, setFinishingAutofill] = useState(false);
	const stopAutofill = useRef<() => void>(undefined);
	const supportsPasskeys = browserSupportsWebAuthn();
	const [resendWait, setResendWait] = useState(0);
	const [resending, setResending] = useState(false);
	const [message, setMessage] = useState("");
	const schema = challenge
		? verificationFields
		: signup
			? emailFields
			: passkey
				? passkeyLoginFields
				: passwordLoginFields;

	const {
		register,
		control,
		trigger,
		handleSubmit,
		setFocus,
		getValues,
		reset,
		resetField,
		setValue,
		setError,
		clearErrors,
		formState: { errors, isSubmitting },
	} = useForm({
		defaultValues: emptyFields,
		resolver: zodResolver(schema),
		// A successful email submission should not surface errors while typing in the next step.
		reValidateMode: "onSubmit",
	});
	const [email, password] = useWatch({ control, name: ["email", "password"] });
	const busy = isSubmitting || resending || pickingPasskey || finishingAutofill;

	useEffect(() => {
		if (
			signup ||
			passkey ||
			pickingPasskey ||
			isSubmitting ||
			!supportsPasskeys
		)
			return;

		const controller = new AbortController();
		let waitingForPicker = false;
		let refresh: number | undefined;

		function cancelPicker() {
			if (waitingForPicker) WebAuthnAbortService.cancelCeremony();
			waitingForPicker = false;
		}

		async function listen() {
			let selected = false;
			let renewing = false;
			try {
				const optionsJSON = await startDiscoverablePasskeyAuth(
					controller.signal,
				);
				if (controller.signal.aborted) return;

				waitingForPicker = true;
				// Renew the server challenge before its five-minute expiry.
				refresh = window.setTimeout(() => {
					renewing = true;
					cancelPicker();
				}, 270_000);
				const credential = await startAuthentication({
					optionsJSON,
					useBrowserAutofill: true,
				});
				waitingForPicker = false;
				window.clearTimeout(refresh);
				if (controller.signal.aborted) return;

				selected = true;
				setFinishingAutofill(true);
				clearErrors("root");
				if (
					!(await verifyDiscoverablePasskeyAuth(
						optionsJSON.challenge,
						credential,
					))
				)
					throw new Error("Couldn't sign in with your passkey.");
				if (!controller.signal.aborted) window.location.assign("/dashboard");
			} catch {
				if (controller.signal.aborted) return;
				waitingForPicker = false;
				window.clearTimeout(refresh);
				if (selected) {
					setFinishingAutofill(false);
					setError("root.request", {
						message:
							"Couldn't sign in with that passkey. Try again or use your email.",
					});
				}
				if (selected || renewing) refresh = window.setTimeout(listen, 0);
			}
		}

		function stop() {
			controller.abort();
			window.clearTimeout(refresh);
			cancelPicker();
		}

		stopAutofill.current = stop;
		void browserSupportsWebAuthnAutofill()
			.then((available) => {
				if (available && !controller.signal.aborted) void listen();
			})
			.catch(() => {});

		return () => {
			stop();
			stopAutofill.current = undefined;
		};
	}, [
		signup,
		passkey,
		pickingPasskey,
		isSubmitting,
		supportsPasskeys,
		clearErrors,
		setError,
	]);

	useEffect(() => {
		if (challenge !== undefined) setFocus(challenge ? "code" : "email");
	}, [challenge, setFocus]);

	useEffect(() => {
		if (
			new URLSearchParams(location.search).get("google") === "link_required"
		) {
			setError("root.request", {
				message: "Sign in first, then connect Google in Settings.",
			});
		}
	}, [setError]);

	useEffect(() => {
		if (!resendWait) return;
		const timer = window.setTimeout(() => setResendWait(resendWait - 1), 1000);
		return () => window.clearTimeout(timer);
	}, [resendWait]);

	const submit = handleSubmit(
		async ({ email, password, code }) => {
			if (resending || pickingPasskey || finishingAutofill) return;
			stopAutofill.current?.();
			await run(async () => {
				if (signup && !challenge) {
					await sendCode(email);
					return;
				}
				if (challenge)
					await verifyEmailSignup({ email, password, code, challenge });
				else if (passkey) {
					const options = await initiatePasskeyAuth(email);
					const response = await startAuthentication({
						optionsJSON: options,
					}).catch(() => {
						throw new Error("Couldn't use your passkey.");
					});
					if (!(await verifyPasskeyAuth(response)))
						throw new Error("Couldn't sign in with your passkey.");
				} else await loginWithPassword(email, password);
				window.location.assign(
					challenge ? "/dashboard?setupPasskey=1" : "/dashboard",
				);
			});
		},
		() => setMessage(""),
	);

	async function signInWithPasskey() {
		if (busy) return;
		stopAutofill.current?.();
		setPickingPasskey(true);
		try {
			await run(async () => {
				const optionsJSON = await startDiscoverablePasskeyAuth();
				const credential = await startAuthentication({ optionsJSON }).catch(
					() => {
						throw new Error(
							"Couldn't use a passkey. Try again or use your email.",
						);
					},
				);
				if (
					!(await verifyDiscoverablePasskeyAuth(
						optionsJSON.challenge,
						credential,
					))
				)
					throw new Error("Couldn't sign in with your passkey.");
				window.location.assign("/dashboard");
			});
		} finally {
			setPickingPasskey(false);
		}
	}

	async function run(action: () => Promise<void>) {
		clearErrors("root");
		setMessage("");
		try {
			await action();
		} catch (err) {
			setError("root.request", {
				message: isAxiosError(err)
					? err.response?.data?.message ||
						"Could not reach Flowmation. Try again."
					: err instanceof Error
						? err.message
						: "Something went wrong.",
			});
		}
	}

	async function sendCode(address: string) {
		const nextChallenge = await startEmailSignup(address);
		setValue("email", address);
		resetField("code");
		setChallenge(nextChallenge);
		setResendWait(60);
		if (challenge) setMessage("We sent a new verification code.");
	}

	async function resendCode() {
		if (busy || resendWait > 0) return;
		setResending(true);
		try {
			await run(() => sendCode(getValues("email")));
		} finally {
			setResending(false);
		}
	}

	function registerField(name: keyof typeof emptyFields) {
		return register(name, {
			onChange: () => {
				if (errors[name]) void trigger(name);
			},
		});
	}

	function resetFields() {
		reset({ ...emptyFields, email: getValues("email") });
		setMessage("");
	}

	return (
		<main className="flex min-h-svh flex-col items-center justify-center bg-background px-4 py-8 sm:py-12">
			<div className="w-full max-w-[26rem]">
				<div className="mb-6 flex items-center justify-center gap-2">
					<img
						src={BrandIcon}
						alt=""
						width="32"
						height="32"
						className="size-8 rounded-md"
					/>
					<span className="text-lg font-semibold tracking-tight">
						Flowmation
					</span>
				</div>
				<form
					onSubmit={submit}
					noValidate
					className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-8"
				>
					<header className={challenge ? "mb-1 space-y-1" : "mb-2 space-y-2"}>
						<h1
							className={
								challenge
									? "text-3xl font-semibold tracking-tight"
									: "text-2xl font-semibold tracking-tight"
							}
						>
							{challenge
								? "Verify your email"
								: signup
									? "Create an account"
									: passkey
										? "Sign in with a passkey"
										: "Welcome back"}
						</h1>
						{challenge && (
							<div className="min-w-0">
								<div className="flex items-center justify-between gap-2">
									<span className="text-xs text-muted-foreground">
										Code sent to
									</span>
									<Button
										type="button"
										variant="link"
										className="min-h-11 px-1 text-xs dark:text-foreground"
										disabled={busy}
										onClick={() => {
											resetFields();
											setChallenge(null);
										}}
									>
										Change email
									</Button>
								</div>
								<p className="text-sm font-medium leading-snug [overflow-wrap:anywhere]">
									{email}
								</p>
							</div>
						)}
					</header>
					{!challenge && (
						<>
							<Button
								type="button"
								variant="outline"
								disabled={busy}
								className="min-h-11 w-full"
								onClick={() => {
									stopAutofill.current?.();
									window.location.assign(
										`${import.meta.env.VITE_API_URL}/auth/google`,
									);
								}}
							>
								<GoogleIcon width={20} height={20} />
								Continue with Google
							</Button>
							{!signup && !passkey && supportsPasskeys && (
								<Button
									type="button"
									variant="outline"
									disabled={busy}
									className="min-h-11 w-full"
									onClick={() => void signInWithPasskey()}
								>
									{pickingPasskey
										? "Waiting for device…"
										: "Sign in with a passkey"}
								</Button>
							)}
							<div className="flex items-center gap-3 text-xs text-muted-foreground">
								<span className="flex-1 border-t" />
								or
								<span className="flex-1 border-t" />
							</div>
						</>
					)}
					<div
						className={
							challenge ? "hidden" : "grid gap-1.5 text-sm font-medium"
						}
					>
						<label htmlFor="email">Email</label>
						<Input
							id="email"
							{...registerField("email")}
							className="h-11 font-normal"
							type="email"
							autoComplete={
								!signup && !passkey && supportsPasskeys
									? "username webauthn"
									: "username"
							}
							required
							maxLength={255}
							readOnly={busy || !!challenge}
							aria-invalid={!!errors.email || undefined}
							aria-describedby={errors.email ? "email-error" : undefined}
						/>
						{errors.email && (
							<p
								id="email-error"
								role="alert"
								className="text-xs font-normal text-destructive"
							>
								Enter a valid email address.
							</p>
						)}
					</div>
					{challenge && (
						<div className="grid gap-2">
							<label htmlFor="code" className="text-sm font-semibold">
								Verification code
							</label>
							<Input
								id="code"
								{...registerField("code")}
								className="h-14 bg-muted/45 px-4 font-mono text-2xl font-medium tracking-[0.28em] placeholder:opacity-60 md:text-2xl dark:bg-muted/45"
								aria-invalid={!!errors.code || undefined}
								aria-describedby={
									errors.code ? "code-error code-hint" : "code-hint"
								}
								type="text"
								inputMode="numeric"
								autoComplete="one-time-code"
								placeholder="••••••"
								maxLength={6}
								required
							/>
							{errors.code && (
								<p
									id="code-error"
									role="alert"
									className="text-xs font-normal text-destructive"
								>
									Check your verification code.
								</p>
							)}
							<div className="-mt-1 flex flex-wrap items-center justify-between gap-x-2">
								<small id="code-hint" className="text-xs text-muted-foreground">
									Expires in 10 minutes.
								</small>
								<Button
									type="button"
									variant="link"
									className="min-h-11 px-1 text-xs tabular-nums dark:text-foreground"
									disabled={busy || resendWait > 0}
									onClick={resendCode}
								>
									{resendWait ? `Resend in ${resendWait}s` : "Resend code"}
								</Button>
							</div>
							{message && (
								<output className="text-xs text-muted-foreground">
									{message}
								</output>
							)}
						</div>
					)}
					{(challenge || (!signup && !passkey)) && (
						<div
							className={
								challenge
									? "grid gap-2 border-t border-border pt-5"
									: "grid gap-1.5"
							}
						>
							<label
								htmlFor="password"
								className={
									signup ? "text-sm font-semibold" : "text-sm font-medium"
								}
							>
								{signup ? "Create a password" : "Password"}
							</label>
							<Input
								id="password"
								{...registerField("password")}
								className="h-11 font-normal"
								aria-describedby={
									errors.password
										? signup
											? "password-error password-requirements"
											: "password-error"
										: signup
											? "password-requirements"
											: undefined
								}
								aria-invalid={!!errors.password || undefined}
								type="password"
								autoComplete={signup ? "new-password" : "current-password"}
								maxLength={256}
								required
							/>
							{signup && (
								<ul
									id="password-requirements"
									className="mt-1 grid gap-x-3 gap-y-1.5 text-xs leading-4 text-muted-foreground min-[360px]:grid-cols-2"
								>
									{signupPasswordRequirements.map(({ label, check }) => {
										const met = check.safeParse(password).success;
										const Icon = met ? Check : Circle;
										return (
											<li
												key={label}
												className={
													met
														? "flex items-center gap-2 text-foreground"
														: "flex items-center gap-2"
												}
											>
												<Icon
													aria-hidden="true"
													className={
														met
															? "size-3.5 shrink-0 text-primary dark:text-foreground"
															: "size-3.5 shrink-0"
													}
												/>
												<span>
													{label}
													{met && <span className="sr-only">, met</span>}
												</span>
											</li>
										);
									})}
								</ul>
							)}
							{errors.password && (
								<p
									id="password-error"
									role="alert"
									className="text-xs text-destructive"
								>
									{signup
										? "Your password doesn't meet the requirements."
										: "Enter your password."}
								</p>
							)}
						</div>
					)}
					{errors.root?.request?.message && (
						<p role="alert" className="text-sm text-destructive">
							{errors.root.request.message}
						</p>
					)}
					<Button
						type="submit"
						variant="primary"
						disabled={busy}
						className={challenge ? "mt-1 min-h-12 w-full" : "min-h-11 w-full"}
					>
						{busy
							? "Please wait…"
							: challenge
								? "Create account"
								: signup
									? "Send verification code"
									: passkey
										? "Continue with passkey"
										: "Sign in"}
					</Button>
					{!signup && supportsPasskeys && (
						<Button
							type="button"
							variant="ghost"
							className="min-h-11 w-full"
							disabled={busy}
							onClick={() => {
								stopAutofill.current?.();
								setPasskey(!passkey);
								resetFields();
							}}
						>
							{passkey ? "Back to sign-in" : "Use a passkey with your email"}
						</Button>
					)}
					<LegalLinks />
				</form>
				<p className="mt-4 text-center text-sm text-muted-foreground">
					{signup ? "Already have an account?" : "New to Flowmation?"}{" "}
					<a
						className="inline-flex min-h-11 items-center rounded-sm font-medium text-primary hover:underline focus-visible:outline-ring dark:text-foreground"
						href={signup ? "/auth/login" : "/auth/signup"}
					>
						{signup ? "Sign in" : "Create an account"}
					</a>
				</p>
			</div>
		</main>
	);
}
