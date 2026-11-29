import { createFileRoute } from "@tanstack/react-router";
import { LocalAccountSettings } from "@/local/settings/account";
import { AccountSettings } from "@/pages/settings";
import { localAuth } from "@/utils/auth";
export const Route = createFileRoute("/_mainLayout/settings/")({
	component: localAuth ? LocalAccountSettings : AccountSettings,
});
