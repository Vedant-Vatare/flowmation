import {
	adminstable,
	cloudRole,
	db,
	eq,
	localAccountsTable,
} from "@nodebase/db";
import { IS_CLOUD } from "@nodebase/shared/cloud";
import { verifyJWT } from "@nodebase/shared/utils";
import type { NextFunction, Request, Response } from "express";
import createHttpError from "http-errors";
import { asyncHandler } from "./api.utils.js";
import { authenticatedApiLimit } from "./api-rate-limits.js";
import { localAuth } from "./auth-mode.js";

export async function getLocalUsername(userId: string) {
	if (!localAuth) return undefined;
	const [account] = await db
		.select({ username: localAccountsTable.username })
		.from(localAccountsTable)
		.where(eq(localAccountsTable.userId, userId));
	return account?.username;
}

export const getCookieDomain = (): string | undefined => {
	if (localAuth) return undefined;
	const clientUrl = process.env.CLIENT_URL;
	if (!clientUrl) return undefined;
	try {
		const { hostname } = new URL(clientUrl);
		if (hostname === "localhost") return undefined;
		return `.${hostname}`;
	} catch {
		return undefined;
	}
};

export const authenticateUser = asyncHandler(
	async (req: Request, res: Response, next: NextFunction) => {
		const token = req.cookies?.auth_token;
		if (!token) throw createHttpError.Unauthorized("Sign in to continue.");

		try {
			const userCredentials = await verifyJWT(token);
			res.locals.userId = userCredentials.userId;
		} catch (error: unknown) {
			throw createHttpError.Unauthorized(
				error instanceof Error && error.message === "Token expired"
					? "Your session expired. Sign in again."
					: "Sign in to continue.",
			);
		}
		res.locals.cloudRole = await cloudRole(res.locals.userId);
		if (res.locals.cloudRole === "admin") return next();
		return authenticatedApiLimit(req, res, next);
	},
);

export const authenticateAdminUser = asyncHandler(
	async (req: Request, res: Response, next: NextFunction) => {
		const token = req.cookies?.auth_token;
		if (!token)
			throw createHttpError.Unauthorized("No authentication token provided");
		try {
			const { userId } = await verifyJWT(token);

			const admin = await db.query.adminstable.findFirst({
				where: eq(adminstable.userId, userId),
				columns: { id: true },
			});

			if (!admin) throw createHttpError.Unauthorized("Authentication failed");

			res.locals.userId = userId;
		} catch (error: unknown) {
			if (error instanceof Error) {
				if (error.message === "Token expired") {
					throw createHttpError.Unauthorized("Token expired");
				}
				if (error.message === "Invalid JWT Token") {
					throw createHttpError.Unauthorized("Invalid JWT Token");
				}
			}
			throw createHttpError.Unauthorized("Authentication failed");
		}
		res.locals.cloudRole = IS_CLOUD ? "admin" : "local";
		if (IS_CLOUD) return next();
		return authenticatedApiLimit(req, res, next);
	},
);

export const sessionCookieScope = {
	secure:
		!localAuth ||
		new URL(process.env.CLIENT_URL ?? "http://localhost").protocol === "https:",
	sameSite: localAuth ? ("lax" as const) : ("none" as const),
	domain: getCookieDomain(),
	path: "/",
};

const authCookieOpts = {
	...sessionCookieScope,
	httpOnly: true,
	maxAge: 14 * 24 * 60 * 60 * 1000,
};

export const setAuthCookies = (res: Response, token: string) => {
	res.cookie("auth_token", token, authCookieOpts);
	res.cookie("is_authenticated", "true", {
		...authCookieOpts,
		httpOnly: false,
	});
};
