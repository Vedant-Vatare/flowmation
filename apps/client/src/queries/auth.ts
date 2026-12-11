import { startRegistration } from "@simplewebauthn/browser";
import { queryOptions, useMutation, useQuery } from "@tanstack/react-query";
import {
	generatePasskeyRegistration,
	getCurrentUserApi,
	verifyPasskeyRegistration as verifyPasskeyRegistrationApi,
} from "../apis/auth";

export const currentUserOptions = () =>
	queryOptions({
		queryKey: ["current-user"],
		queryFn: getCurrentUserApi,
		staleTime: 5 * 60 * 1000,
	});

export const useCurrentUserQuery = () => useQuery(currentUserOptions());

export const usePasskeyRegistration = () => {
	return useMutation({
		mutationFn: async () => {
			const optionsJSON = await generatePasskeyRegistration();
			const credential = await startRegistration({ optionsJSON });
			if (!(await verifyPasskeyRegistrationApi(credential)))
				throw new Error("Could not add your passkey");
		},
	});
};
