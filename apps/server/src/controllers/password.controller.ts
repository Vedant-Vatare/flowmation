import { createHmac, randomInt, randomUUID } from "node:crypto";
import { db, eq, localAccountsTable, sql, usersTable } from "@nodebase/db";
import { redis } from "@nodebase/redis";
import type {
	localLoginSchema,
	userLogin,
	userSignup,
	VerifySignup,
} from "@nodebase/shared";
import { createJWT } from "@nodebase/shared/utils";
import type { Request, Response } from "express";
import createHttpError from "http-errors";
import type { z } from "zod";
import { setAuthCookies } from "@/utils/auth.utils.js";
import { localAuth } from "@/utils/auth-mode.js";
import { hashPassword, passwordMatches } from "@/utils/password.js";

async function limitRequests(key: string, limit: number, seconds: number) {
	const count = await redis.eval(
		"local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return n",
		1,
		key,
		seconds,
	);
	if (Number(count) > limit)
		throw createHttpError.TooManyRequests(
			"Too many attempts. Try again later.",
		);
}

function codeDigest(challenge: string, code: string) {
	const secret = process.env.JWT_secret;
	if (!secret)
		throw createHttpError.ServiceUnavailable("Authentication is unavailable");
	return createHmac("sha256", secret)
		.update(`signup:${challenge}:${code}`)
		.digest("hex");
}

async function clearMatchingCode(key: string, digest: string) {
	await redis.eval(
		"if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end; return 0",
		1,
		key,
		digest,
	);
}

export async function startEmailSignup(req: Request, res: Response) {
	const { email } = req.body as userSignup;
	const apiKey = process.env.RESEND_API_KEY;
	if (!apiKey)
		throw createHttpError.ServiceUnavailable(
			"Verification email is unavailable",
		);
	await limitRequests(`signup:send:ip:${req.ip}`, 30, 600);
	await limitRequests(`signup:send:email:${email}`, 1, 60);
	const [existing] = await db
		.select({ id: usersTable.id })
		.from(usersTable)
		.where(sql`lower(${usersTable.email}) = ${email}`)
		.limit(1);

	if (existing)
		throw createHttpError.Conflict(
			"There's already an account with this email.",
		);

	const challenge = randomUUID();
	const code = randomInt(1_000_000).toString().padStart(6, "0");
	const digest = codeDigest(challenge, code);

	const key = `signup:code:${email}`;
	await redis.set(key, digest, "EX", 600);

	try {
		const sent = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${apiKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				from:
					process.env.RESEND_FROM || "Flowmation <no-reply@flowmation.tech>",
				to: [email],
				template: {
					id: process.env.RESEND_SIGNUP_TEMPLATE_ID,
					variables: { OTP: code },
				},
			}),
			signal: AbortSignal.timeout(10000),
		});

		if (!sent.ok)
			throw createHttpError.BadGateway("Couldn't send the verification code.");
	} catch (error) {
		await clearMatchingCode(key, digest);
		throw error;
	}
	return res.status(202).json({ challenge });
}

export async function verifyEmailSignup(req: Request, res: Response) {
	const { email, code, challenge, password } = req.body as VerifySignup;
	await limitRequests(`signup:attempt:${challenge}`, 5, 600);
	await limitRequests(`signup:verify:ip:${req.ip}`, 60, 600);
	const key = `signup:code:${email}`;
	const digest = codeDigest(challenge, code);

	const savedDigest = await redis.get(key);
	if (!savedDigest)
		throw createHttpError.BadRequest("That verification code has expired.");
	if (savedDigest !== digest)
		throw createHttpError.BadRequest("That verification code is incorrect.");

	const passwordHash = await hashPassword(password);
	const [user] = await db
		.insert(usersTable)
		.values({
			email,
			name: email.split("@")[0] || "User",
			passwordHash,
		})
		.onConflictDoNothing()
		.returning({ id: usersTable.id });
	if (!user)
		throw createHttpError.Conflict(
			"There's already an account with this email.",
		);

	await clearMatchingCode(key, digest);

	setAuthCookies(res, await createJWT({ userId: user.id }));

	return res.status(201).json({ verified: true });
}

export async function passwordLogin(req: Request, res: Response) {
	const credentials = req.body as userLogin | z.infer<typeof localLoginSchema>;
	const identifier =
		"username" in credentials ? credentials.username : credentials.email;
	const attemptKey = `password:attempt:${identifier}`;
	await limitRequests(`password:ip:${req.ip}`, 60, 300);
	await limitRequests(attemptKey, 15, 300);
	const users = db
		.select({ id: usersTable.id, hash: usersTable.passwordHash })
		.from(usersTable);
	const [user] = localAuth
		? await users
				.innerJoin(
					localAccountsTable,
					eq(localAccountsTable.userId, usersTable.id),
				)
				.where(eq(localAccountsTable.username, identifier))
				.limit(1)
		: await users.where(eq(usersTable.email, identifier)).limit(1);
	const matches = await passwordMatches(
		credentials.password,
		user?.hash ?? null,
	);
	if (!user || !matches)
		throw createHttpError.Unauthorized(
			localAuth
				? "Incorrect username or password"
				: "Incorrect email or password",
		);
	await redis.del(attemptKey);
	setAuthCookies(res, await createJWT({ userId: user.id }));
	return res.json({ verified: true });
}
