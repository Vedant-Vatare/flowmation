import type { User } from "@nodebase/shared";
import type {
	AuthenticationResponseJSON,
	PublicKeyCredentialCreationOptionsJSON,
	PublicKeyCredentialRequestOptionsJSON,
	RegistrationResponseJSON,
} from "@simplewebauthn/browser";
import api from "./axios";

export const logOutUserApi = async () => {
	return api.post("/auth/logout");
};

export const getCurrentUserApi = async () => {
	const res = await api.get<{ user: User }>("/auth/me");
	return res.data.user;
};

export async function startEmailSignup(email: string) {
	const { data } = await api.post<{ challenge: string }>("/auth/signup", {
		email,
	});
	return data.challenge;
}

export async function verifyEmailSignup(input: {
	email: string;
	password: string;
	code: string;
	challenge: string;
}) {
	await api.post("/auth/signup/verify", input);
}

export async function loginWithPassword(email: string, password: string) {
	await api.post("/auth/login", { email, password });
}

export async function initiatePasskeyAuth(email: string) {
	const { data } = await api.post<{
		options: PublicKeyCredentialRequestOptionsJSON;
	}>("/auth/passkey/initiate", { email });
	return data.options;
}

export const verifyPasskeyAuth = async (
	attResp: AuthenticationResponseJSON,
) => {
	const res = await api.post<{ verified: boolean }>(
		"/auth/passkey/verify",
		attResp,
	);
	return res.data.verified;
};

export async function startDiscoverablePasskeyAuth(signal?: AbortSignal) {
	const { data } = await api.post<{
		options: PublicKeyCredentialRequestOptionsJSON;
	}>("/auth/passkey/discoverable/initiate", undefined, { signal });
	return data.options;
}

export async function verifyDiscoverablePasskeyAuth(
	challenge: string,
	credential: AuthenticationResponseJSON,
) {
	const { data } = await api.post<{ verified: boolean }>(
		"/auth/passkey/discoverable/verify",
		{ challenge, credential },
	);
	return data.verified;
}

export const generatePasskeyRegistration = async () => {
	const res = await api.post<PublicKeyCredentialCreationOptionsJSON>(
		"/auth/passkey/generate-registration",
	);
	return res.data;
};

export const verifyPasskeyRegistration = async (
	attResp: RegistrationResponseJSON,
) => {
	const res = await api.post<{ verified: boolean }>(
		"/auth/passkey/verify-registration",
		attResp,
	);
	return res.data.verified;
};
