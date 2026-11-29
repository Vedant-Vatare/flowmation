import { createFileRoute, redirect } from "@tanstack/react-router";
import { SecuritySettings } from "@/pages/settings";
import { localAuth } from "@/utils/auth";
export const Route = createFileRoute("/_mainLayout/settings/security")({
	beforeLoad: () => {
		if (localAuth) throw redirect({ to: "/settings" });
	},
	component: SecuritySettings,
});
