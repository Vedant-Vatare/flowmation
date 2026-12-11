import { createFileRoute } from "@tanstack/react-router";
import { PasskeyEnrollment } from "@/components/passkey-enrollment";
import { Dashboard } from "@/pages/dashboard";
import { localAuth } from "@/utils/auth";

export const Route = createFileRoute("/_mainLayout/dashboard")({
	validateSearch: (search): { setupPasskey?: 1 } =>
		search.setupPasskey === 1 || search.setupPasskey === "1"
			? { setupPasskey: 1 }
			: {},
	component: DashboardRoute,
});

function DashboardRoute() {
	const { setupPasskey } = Route.useSearch();
	const navigate = Route.useNavigate();

	return (
		<Dashboard
			enrollment={
				!localAuth &&
				setupPasskey === 1 && (
					<PasskeyEnrollment
						onDismiss={() => void navigate({ search: {}, replace: true })}
					/>
				)
			}
		/>
	);
}
