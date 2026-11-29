import { createFileRoute, redirect } from "@tanstack/react-router";
import { Login } from "@/pages/login";
import { isUserAuthenticated, localAuth, signInPath } from "@/utils/auth";

export const Route = createFileRoute("/auth/login")({
	component: Login,
	beforeLoad: () => {
		const isAuthenticated = isUserAuthenticated();
		if (isAuthenticated) throw redirect({ to: "/dashboard" });
		if (localAuth) throw redirect({ to: signInPath });
	},
});
