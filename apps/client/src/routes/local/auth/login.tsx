import { createFileRoute, redirect } from "@tanstack/react-router";
import { LocalLogin } from "@/local/auth/login";
import { isUserAuthenticated, localAuth } from "@/utils/auth";

export const Route = createFileRoute("/local/auth/login")({
	component: LocalLogin,
	beforeLoad: () => {
		if (!localAuth) throw redirect({ to: "/auth/login" });
		if (isUserAuthenticated()) throw redirect({ to: "/dashboard" });
	},
});
