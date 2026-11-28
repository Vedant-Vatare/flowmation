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
	const generate = useMutation({
		mutationFn: generatePasskeyRegistration,
	});

	const verify = useMutation({
		mutationFn: verifyPasskeyRegistrationApi,
	});

	return { generate, verify };
};
