export const localAuth = import.meta.env.VITE_AUTH_MODE === "local";
export const signInPath = localAuth ? "/local/auth/login" : "/auth/login";

export const isUserAuthenticated = (): boolean => {
	const value = document.cookie
		.split("; ")
		.find((c) => c.startsWith("is_authenticated="))
		?.split("=")[1];
	return value === "true";
};

export const clearAuthCookie = async () => {
	await cookieStore.delete("is_authenticated");
};
