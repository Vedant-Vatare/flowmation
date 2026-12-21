import { zodResolver } from "@hookform/resolvers/zod";
import { localLoginSchema } from "@nodebase/shared";
import { useForm } from "react-hook-form";
import api from "@/apis/axios";
import BrandIcon from "@/assets/icons/flowmation_logo_light.svg";
import { LegalLinks } from "@/components/LegalLinks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/utils/error";

export function LocalLogin() {
	const {
		register,
		handleSubmit,
		setError,
		formState: { errors, isSubmitting },
	} = useForm({
		resolver: zodResolver(localLoginSchema),
		defaultValues: { username: "", password: "" },
	});

	const submit = handleSubmit(async ({ username, password }) => {
		try {
			await api.post("/auth/login", { username, password });
			window.location.assign("/dashboard");
		} catch (error) {
			setError("root", {
				message: getErrorMessage(error, "Could not sign in. Try again."),
			});
		}
	});

	return (
		<main className="flex min-h-svh items-center justify-center bg-background px-4 py-8">
			<form
				onSubmit={submit}
				className="flex w-full max-w-[26rem] flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-8"
			>
				<div className="flex items-center gap-2">
					<img src={BrandIcon} alt="" width="28" height="28" />
					<h1 className="text-xl font-semibold">Sign in to Flowmation</h1>
				</div>
				<div className="grid gap-1.5 text-sm font-medium">
					<label htmlFor="local-username">Username</label>
					<Input
						id="local-username"
						{...register("username")}
						type="text"
						autoComplete="username"
						autoCapitalize="none"
						autoCorrect="off"
						spellCheck={false}
						required
						maxLength={64}
						className="h-11 font-normal"
						aria-invalid={!!errors.username || undefined}
						aria-describedby={
							errors.username ? "local-username-error" : undefined
						}
					/>
					{errors.username?.message && (
						<p
							id="local-username-error"
							role="alert"
							className="text-xs text-destructive"
						>
							{errors.username.message}
						</p>
					)}
				</div>
				<div className="grid gap-1.5 text-sm font-medium">
					<label htmlFor="local-password">Password</label>
					<Input
						id="local-password"
						{...register("password")}
						type="password"
						autoComplete="current-password"
						required
						maxLength={256}
						className="h-11 font-normal"
						aria-invalid={!!errors.password || undefined}
						aria-describedby={
							errors.password ? "local-password-error" : undefined
						}
					/>
					{errors.password?.message && (
						<p
							id="local-password-error"
							role="alert"
							className="text-xs text-destructive"
						>
							{errors.password.message}
						</p>
					)}
				</div>
				{errors.root?.message && (
					<p role="alert" className="text-sm text-destructive">
						{errors.root.message}
					</p>
				)}
				<Button
					type="submit"
					variant="primary"
					disabled={isSubmitting}
					className="min-h-11"
				>
					{isSubmitting ? "Signing in…" : "Sign in"}
				</Button>
				<LegalLinks />
			</form>
		</main>
	);
}
