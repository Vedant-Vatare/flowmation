import crypto from "node:crypto";
import { db, eq, or, passkeysTable, sql, usersTable } from "@nodebase/db";
import { redis } from "@nodebase/redis";
import { createJWT, verifyJWT } from "@nodebase/shared/utils";
import {
	type AuthenticationResponseJSON,
	type AuthenticatorTransport,
	generateAuthenticationOptions,
	generateRegistrationOptions,
	type VerifiedAuthenticationResponse,
	type VerifiedRegistrationResponse,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
} from "@simplewebauthn/server";
import type { Request, Response } from "express";
import { OAuth2Client } from "google-auth-library";
import createHttpError from "http-errors";
import { z } from "zod";
import {
	getCookieDomain,
	getLocalUsername,
	sessionCookieScope,
	setAuthCookies,
} from "@/utils/auth.utils.js";
import { limitRequests } from "@/utils/auth-rate-limit.js";

const getAuthConfig = () => {
	const RP_NAME = process.env.RP_NAME;
	const RP_ID = process.env.RP_ID;
	const ORIGIN = process.env.CLIENT_URL;

	if (!RP_NAME || !RP_ID || !ORIGIN) {
		console.log(
			"Missing required environment variables: RP_NAME, RP_ID, CLIENT_URL",
		);
		throw new Error("Internal server error.");
	}

	return { RP_NAME, RP_ID, ORIGIN };
};

const COOKIE_DOMAIN = getCookieDomain();
const COOKIE_SAME_SITE = "none" as const;

const challengeCookieOpts = {
	httpOnly: true,
	secure: true,
	sameSite: COOKIE_SAME_SITE,
	maxAge: 5 * 60 * 1000,
	domain: COOKIE_DOMAIN,
};

const CHALLENGE_COOKIES = [
	"passkey_auth_mode",
	"passkey_auth_challenge",
	"passkey_auth_email",
] as const;

const clearCookieOpts = {
	domain: COOKIE_DOMAIN,
	path: "/",
	sameSite: "none" as const,
	secure: true,
};

const clearChallengeCookies = (res: Response) => {
	for (const name of CHALLENGE_COOKIES) res.clearCookie(name, clearCookieOpts);
};

const buildExcludeCredentials = (
	passkeys: { credentialId: string; transports: unknown }[],
) =>
	passkeys.map((passkey) => ({
		id: passkey.credentialId,
		transports: (passkey.transports as AuthenticatorTransport[]) || [
			"internal",
		],
	}));

const generatePasskeyName = (userAgent: string | undefined): string => {
	if (!userAgent) return "Passkey";

	const ua = userAgent.toLowerCase();

	const browser = ua.includes("edg/")
		? "Edge"
		: ua.includes("opr/") || ua.includes("opera")
			? "Opera"
			: ua.includes("chrome") && !ua.includes("edg/")
				? "Chrome"
				: ua.includes("firefox")
					? "Firefox"
					: ua.includes("safari") && !ua.includes("chrome")
						? "Safari"
						: "Browser";

	let os = "Device";
	if (ua.includes("iphone")) os = "iPhone";
	else if (ua.includes("ipad")) os = "iPad";
	else if (ua.includes("android")) os = "Android";
	else if (ua.includes("macintosh") || ua.includes("mac os")) os = "macOS";
	else if (ua.includes("windows")) os = "Windows";
	else if (ua.includes("linux")) os = "Linux";

	return `${browser} on ${os}`;
};

async function googleAuthorization(res: Response, state: string) {
	const clientId = process.env.GOOGLE_CLIENT_ID;
	if (!clientId)
		throw createHttpError.InternalServerError(
			"Google sign-in is not configured",
		);
	res.cookie("oauth_google_login_state", state, {
		httpOnly: true,
		secure: true,
		sameSite: "lax",
		domain: COOKIE_DOMAIN,
		maxAge: 10 * 60 * 1000,
	});
	const params = new URLSearchParams({
		client_id: clientId,
		redirect_uri: `${process.env.API_SERVER_URL}/api/v1/auth/google/callback`,
		response_type: "code",
		scope: "openid email profile",
		prompt: "select_account",
		state,
	});
	return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export const googleLogin = async (_req: Request, res: Response) =>
	res.redirect(
		await googleAuthorization(res, crypto.randomBytes(32).toString("hex")),
	);

export const connectAccountGoogle = async (req: Request, res: Response) => {
	const parsed = z
		.object({ email: z.email().trim().toLowerCase().optional() })
		.safeParse(req.body);
	if (!parsed.success)
		throw createHttpError.BadRequest("Enter a valid email address");
	const [user] = await db
		.select()
		.from(usersTable)
		.where(eq(usersTable.id, res.locals.userId));
	if (!user) throw createHttpError.NotFound("Account not found");
	const state = `account:${crypto.randomBytes(32).toString("hex")}`;
	const url = await googleAuthorization(res, state);
	await redis.set(
		`google-account:${state}`,
		JSON.stringify({
			userId: user.id,
			email: parsed.data.email ?? user.email.toLowerCase(),
			previousEmail: user.email,
			previousGoogleId: user.googleOauthId,
		}),
		"EX",
		600,
	);
	return res.json({ url });
};

export const logout = async (_req: Request, res: Response) => {
	res.clearCookie("auth_token", sessionCookieScope);
	res.clearCookie("is_authenticated", sessionCookieScope);
	clearChallengeCookies(res);
	res.clearCookie("passkey_reg_challenge", clearCookieOpts);
	return res.status(200).json({ message: "Signed out." });
};

export const getCurrentUser = async (_req: Request, res: Response) => {
	const userId = res.locals.userId;
	if (!userId) throw createHttpError.Unauthorized("Sign in to continue.");

	const [user] = await db
		.select({
			id: usersTable.id,
			email: usersTable.email,
			name: usersTable.name,
		})
		.from(usersTable)
		.where(eq(usersTable.id, userId))
		.limit(1);

	if (!user) throw createHttpError.NotFound("User not found");

	return res.status(200).json({
		user: { ...user, username: await getLocalUsername(user.id) },
	});
};

const finishGoogleCallback = async (req: Request, res: Response) => {
	const { code, state } = req.query;
	const savedState = req.cookies.oauth_google_login_state;

	if (
		!code ||
		typeof code !== "string" ||
		!state ||
		typeof state !== "string"
	) {
		throw createHttpError.BadRequest("Couldn't finish signing in with Google.");
	}

	if (!savedState || state !== savedState) {
		throw createHttpError.BadRequest("Your Google sign-in expired.");
	}

	res.clearCookie("oauth_google_login_state", {
		domain: COOKIE_DOMAIN,
		path: "/",
		sameSite: "lax",
		secure: true,
	});

	const clientId = process.env.GOOGLE_CLIENT_ID;
	const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
	const redirectUri = `${process.env.API_SERVER_URL}/api/v1/auth/google/callback`;

	if (!clientId || !clientSecret) {
		throw createHttpError.InternalServerError("Missing Google credentials");
	}

	const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
		method: "POST",
		headers: {
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body: new URLSearchParams({
			client_id: clientId,
			client_secret: clientSecret,
			code,
			grant_type: "authorization_code",
			redirect_uri: redirectUri,
		}),
	});

	const tokens = (await tokenResponse.json()) as {
		access_token?: string;
		refresh_token?: string;
		id_token?: string;
		expires_in?: number;
		scope?: string;
		token_type?: string;
		error?: string;
	};

	if (!tokenResponse.ok) {
		console.warn("Google rejected the sign-in request", tokens.error);
		throw createHttpError.BadRequest("Couldn't finish signing in with Google.");
	}

	const idToken = tokens.id_token;
	if (!idToken) {
		throw createHttpError.BadRequest("Couldn't finish signing in with Google.");
	}

	const ticket = await new OAuth2Client(clientId).verifyIdToken({
		idToken,
		audience: clientId,
	});
	const payload = ticket.getPayload();
	if (!payload?.sub || !payload.email || !payload.email_verified)
		throw createHttpError.BadRequest("Couldn't verify your Google email.");

	const googleOauthId = String(payload.sub);
	const email = payload.email.toLowerCase();
	const name = String(payload.name ?? email.split("@")[0]);

	if (state.startsWith("account:")) {
		const raw = await redis.getdel(`google-account:${state}`);
		if (!raw || !req.cookies.auth_token)
			throw createHttpError.Unauthorized("Account verification expired");
		const link = JSON.parse(raw) as {
			userId: string;
			email: string;
			previousEmail: string;
			previousGoogleId: string | null;
		};
		const session = await verifyJWT(req.cookies.auth_token);
		if (session.userId !== link.userId)
			throw createHttpError.Unauthorized("Sign in to the original account");
		if (email.toLowerCase() !== link.email)
			return res.redirect(
				`${process.env.CLIENT_URL}/settings?google=email_mismatch`,
			);
		if (
			email.toLowerCase() !== link.previousEmail.toLowerCase() &&
			!email.toLowerCase().endsWith("@gmail.com") &&
			!payload.hd
		)
			return res.redirect(
				`${process.env.CLIENT_URL}/settings?google=unsupported_email`,
			);
		await db.transaction(async (tx) => {
			const [current] = await tx
				.select()
				.from(usersTable)
				.where(eq(usersTable.id, link.userId))
				.for("update");
			if (
				!current ||
				current.email !== link.previousEmail ||
				current.googleOauthId !== link.previousGoogleId
			)
				throw createHttpError.Conflict("Account changed during verification");
			const owners = await tx
				.select({ id: usersTable.id })
				.from(usersTable)
				.where(
					or(
						eq(usersTable.email, email.toLowerCase()),
						eq(usersTable.googleOauthId, googleOauthId),
					),
				);
			if (owners.some((owner) => owner.id !== link.userId))
				throw createHttpError.Conflict(
					"Google account or email already in use",
				);
			await tx
				.update(usersTable)
				.set({ email: email.toLowerCase(), googleOauthId })
				.where(eq(usersTable.id, link.userId));
		});
		return res.redirect(`${process.env.CLIENT_URL}/settings?google=connected`);
	}

	let createdAccount = false;
	let [user] = await db
		.select()
		.from(usersTable)
		.where(eq(usersTable.googleOauthId, googleOauthId))
		.limit(1);

	if (!user) {
		[user] = await db
			.select()
			.from(usersTable)
			.where(sql`lower(${usersTable.email}) = ${email}`)
			.limit(1);

		if (user) {
			return res.redirect(
				`${process.env.CLIENT_URL}/auth/login?google=link_required`,
			);
		}
		[user] = await db
			.insert(usersTable)
			.values({ email, name, googleOauthId })
			.onConflictDoNothing()
			.returning();
		createdAccount = !!user;
		if (!user) {
			// A concurrent callback may already have created this Google identity.
			[user] = await db
				.select()
				.from(usersTable)
				.where(eq(usersTable.googleOauthId, googleOauthId))
				.limit(1);
			if (!user)
				return res.redirect(
					`${process.env.CLIENT_URL}/auth/login?google=link_required`,
				);
		}
	}

	if (!user) {
		throw createHttpError.InternalServerError("Failed to authenticate user");
	}

	const token = await createJWT({ userId: user.id });

	setAuthCookies(res, token);

	const destination = createdAccount
		? "/dashboard?setupPasskey=1"
		: "/dashboard";
	return res.redirect(`${process.env.CLIENT_URL}${destination}`);
};

export const googleCallback = async (req: Request, res: Response) => {
	try {
		return await finishGoogleCallback(req, res);
	} catch (error) {
		if (
			typeof req.query.state === "string" &&
			req.query.state.startsWith("account:")
		) {
			await redis.del(`google-account:${req.query.state}`);
			return res.redirect(`${process.env.CLIENT_URL}/settings?google=failed`);
		}
		throw error;
	}
};

export const passkeyInitiate = async (req: Request, res: Response) => {
	await limitRequests(`passkey:options:ip:${req.ip}`, 60, 300);
	const parsedEmail = z.email().max(255).safeParse(req.body?.email);
	if (!parsedEmail.success)
		throw createHttpError.BadRequest("Enter a valid email address.");
	const email = parsedEmail.data;

	const { RP_ID } = getAuthConfig();
	const userPasskeys = await db
		.select({
			credentialId: passkeysTable.credentialId,
			transports: passkeysTable.transports,
		})
		.from(passkeysTable)
		.innerJoin(usersTable, eq(passkeysTable.userId, usersTable.id))
		.where(eq(usersTable.email, email));
	if (!userPasskeys.length)
		throw createHttpError.BadRequest("No passkey is set up for this email.");
	const options = await generateAuthenticationOptions({
		rpID: RP_ID,
		allowCredentials: buildExcludeCredentials(userPasskeys),
		userVerification: "preferred",
	});

	await redis.set(`passkey:login:${options.challenge}`, email, "EX", 300);
	res.cookie("passkey_auth_challenge", options.challenge, challengeCookieOpts);

	return res.status(200).json({ options });
};

export const passkeyVerify = async (req: Request, res: Response) => {
	await limitRequests(`passkey:verify:ip:${req.ip}`, 60, 300);
	const body = req.body;
	if (typeof body?.id !== "string" || !body.id)
		throw createHttpError.BadRequest("Couldn't sign in with your passkey.");
	const expectedChallenge = req.cookies.passkey_auth_challenge;

	if (!expectedChallenge) {
		throw createHttpError.BadRequest("Start passkey sign-in again.");
	}

	try {
		const email = await redis.getdel(`passkey:login:${expectedChallenge}`);
		if (!email)
			throw createHttpError.BadRequest("Your passkey sign-in expired.");
		return await handlePasskeyLogin(
			res,
			body as AuthenticationResponseJSON,
			expectedChallenge,
			email,
		);
	} catch (error) {
		clearChallengeCookies(res);
		throw error;
	}
};

export const discoverablePasskeyInitiate = async (
	req: Request,
	res: Response,
) => {
	await limitRequests(`passkey:options:ip:${req.ip}`, 60, 300);
	const { RP_ID } = getAuthConfig();
	const options = await generateAuthenticationOptions({
		rpID: RP_ID,
		allowCredentials: [],
		userVerification: "preferred",
		timeout: 300_000,
	});
	const nonce = crypto.randomBytes(32).toString("base64url");
	await redis.set(
		`passkey:discoverable:${options.challenge}`,
		nonce,
		"EX",
		300,
	);
	res.cookie(
		`passkey_discoverable_${options.challenge}`,
		nonce,
		challengeCookieOpts,
	);
	return res.json({ options });
};

export const discoverablePasskeyVerify = async (
	req: Request,
	res: Response,
) => {
	await limitRequests(`passkey:verify:ip:${req.ip}`, 60, 300);
	const { challenge, credential } = req.body ?? {};
	if (
		typeof challenge !== "string" ||
		!/^[A-Za-z0-9_-]{43}$/.test(challenge) ||
		typeof credential?.id !== "string" ||
		typeof credential.response?.userHandle !== "string"
	) {
		throw createHttpError.BadRequest("Couldn't sign in with your passkey.");
	}
	const cookieName = `passkey_discoverable_${challenge}`;
	const nonce = req.cookies[cookieName];
	const key = `passkey:discoverable:${challenge}`;
	if (typeof nonce !== "string" || nonce !== (await redis.get(key))) {
		throw createHttpError.BadRequest("Start passkey sign-in again.");
	}
	res.clearCookie(cookieName, clearCookieOpts);
	if ((await redis.getdel(key)) !== nonce) {
		throw createHttpError.BadRequest("Your passkey sign-in expired.");
	}
	return await handlePasskeyLogin(res, credential, challenge);
};

const handlePasskeyLogin = async (
	res: Response,
	body: AuthenticationResponseJSON,
	expectedChallenge: string,
	email?: string,
) => {
	const { RP_ID, ORIGIN } = getAuthConfig();
	const [match] = await db
		.select({ passkey: passkeysTable, email: usersTable.email })
		.from(passkeysTable)
		.innerJoin(usersTable, eq(passkeysTable.userId, usersTable.id))
		.where(eq(passkeysTable.credentialId, body.id))
		.limit(1);

	if (!match || (email !== undefined && match.email !== email)) {
		throw createHttpError.BadRequest("The passkey doesn't match this account.");
	}
	const { passkey } = match;
	if (email === undefined) {
		const userHandle = body.response.userHandle;
		const accountHandle = Buffer.from(passkey.userId).toString("base64url");
		const legacyHandle = Buffer.from(match.email).toString("base64url");
		if (userHandle !== accountHandle && userHandle !== legacyHandle)
			throw createHttpError.BadRequest("Couldn't sign in with your passkey.");
	}

	let verification: VerifiedAuthenticationResponse;
	try {
		verification = await verifyAuthenticationResponse({
			response: body,
			expectedChallenge,
			expectedOrigin: ORIGIN,
			expectedRPID: RP_ID,
			credential: {
				id: passkey.credentialId,
				publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64url")),
				counter: passkey.counter,
				transports: passkey.transports as AuthenticatorTransport[],
			},
			requireUserVerification: false,
		});
	} catch (error) {
		console.error("Passkey sign-in failed", error);
		throw createHttpError.BadRequest("Couldn't sign in with your passkey.");
	}

	const { verified, authenticationInfo } = verification;
	if (!verified) {
		throw createHttpError.BadRequest("Couldn't sign in with your passkey.");
	}

	const [updated] = await db
		.update(passkeysTable)
		.set({
			counter: authenticationInfo.newCounter,
			lastUsedAt: new Date(),
		})
		.where(sql`${passkeysTable.id} = ${passkey.id} and (
			${passkeysTable.counter} < ${authenticationInfo.newCounter}
			or (${passkeysTable.counter} = 0 and ${authenticationInfo.newCounter} = 0)
		)`)
		.returning({ id: passkeysTable.id });
	if (!updated)
		throw createHttpError.BadRequest("Start passkey sign-in again.");

	if (email !== undefined) clearChallengeCookies(res);

	const token = await createJWT({ userId: passkey.userId });
	setAuthCookies(res, token);

	return res.status(200).json({ verified });
};

export const generatePasskeyRegistration = async (
	_req: Request,
	res: Response,
) => {
	const { RP_NAME, RP_ID } = getAuthConfig();
	const userId = res.locals.userId;
	if (!userId) throw createHttpError.Unauthorized("Sign in to continue.");

	const [user] = await db
		.select()
		.from(usersTable)
		.where(eq(usersTable.id, userId))
		.limit(1);

	if (!user) throw createHttpError.NotFound("User not found");

	const userPasskeys = await db
		.select()
		.from(passkeysTable)
		.where(eq(passkeysTable.userId, user.id));

	const options = await generateRegistrationOptions({
		rpName: RP_NAME,
		rpID: RP_ID,
		userID: Buffer.from(user.id, "utf-8"),
		userName: user.email,
		userDisplayName: user.name || user.email,
		attestationType: "none",
		excludeCredentials: buildExcludeCredentials(userPasskeys),
		authenticatorSelection: {
			residentKey: "required",
			userVerification: "preferred",
			authenticatorAttachment: "platform",
		},
	});

	await redis.set(`passkey:enroll:${options.challenge}`, userId, "EX", 300);
	res.cookie("passkey_reg_challenge", options.challenge, challengeCookieOpts);

	return res.status(200).json(options);
};

export const verifyPasskeyRegistration = async (
	req: Request,
	res: Response,
) => {
	const { RP_ID, ORIGIN } = getAuthConfig();
	const userId = res.locals.userId;
	if (!userId) throw createHttpError.Unauthorized("Sign in to continue.");

	const body = req.body;
	const expectedChallenge = req.cookies.passkey_reg_challenge;

	if (
		!expectedChallenge ||
		(await redis.getdel(`passkey:enroll:${expectedChallenge}`)) !== userId
	) {
		throw createHttpError.BadRequest("Your passkey setup expired.");
	}

	let verification: VerifiedRegistrationResponse;
	try {
		verification = await verifyRegistrationResponse({
			response: body,
			expectedChallenge,
			expectedOrigin: ORIGIN,
			expectedRPID: RP_ID,
			requireUserVerification: false,
		});
	} catch (error) {
		console.error("Passkey setup failed", error);
		res.clearCookie("passkey_reg_challenge", clearCookieOpts);
		throw createHttpError.BadRequest("Couldn't add your passkey.");
	}

	const { verified, registrationInfo } = verification;
	if (!verified || !registrationInfo) {
		res.clearCookie("passkey_reg_challenge", clearCookieOpts);
		throw createHttpError.BadRequest("Couldn't add your passkey.");
	}

	const { credential } = registrationInfo;
	const publicKeyBase64 = Buffer.from(
		new Uint8Array(credential.publicKey),
	).toString("base64url");

	const passkeyName = generatePasskeyName(req.headers["user-agent"]);

	await db.insert(passkeysTable).values({
		userId,
		name: passkeyName,
		credentialId: credential.id,
		publicKey: publicKeyBase64,
		counter: credential.counter,
		transports: credential.transports,
	});

	res.clearCookie("passkey_reg_challenge", clearCookieOpts);

	return res.status(200).json({ verified });
};
