import { createFileRoute } from "@tanstack/react-router";
import { SettingsLayout } from "@/pages/settings";
import { localAuth } from "@/utils/auth";
export const Route = createFileRoute("/_mainLayout/settings")({
	component: () => <SettingsLayout showSecurity={!localAuth} />,
});
