export function resolveApiEndpointUrl(
	apiBase: string | undefined,
	path: string,
	origin = window.location.origin,
) {
	if (!apiBase?.trim()) return "";

	try {
		const url = new URL(apiBase, origin);
		if (url.protocol !== "http:" && url.protocol !== "https:") return "";
		url.pathname = `${url.pathname.replace(/\/+$/, "")}/${path}`;
		return url.href;
	} catch {
		return "";
	}
}
