import { createFileRoute, redirect } from "@tanstack/react-router";
import { Signup } from "@/pages/signup";
import { isUserAuthenticated, localAuth, signInPath } from "@/utils/auth";

export const Route = createFileRoute("/auth/signup")({
	component: Signup,
	beforeLoad: () => {
		const isAuthenticated = isUserAuthenticated();
		if (isAuthenticated) throw redirect({ to: "/dashboard" });
		if (localAuth) throw redirect({ to: signInPath });
	},
});
