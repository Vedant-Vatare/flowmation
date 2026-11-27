import {
	createHmac,
	randomBytes,
	randomInt,
	randomUUID,
	scrypt,
	timingSafeEqual,
} from "node:crypto";
import { db, sql, usersTable } from "@nodebase/db";
import { redis } from "@nodebase/redis";
import {
	userLoginSchema,
	userSignupSchema,
	verifySignupSchema,
} from "@nodebase/shared";
import { createJWT } from "@nodebase/shared/utils";
import type { Request, Response } from "express";
import createHttpError from "http-errors";
import { setAuthCookies } from "@/utils/auth.utils.js";

let hashing = false;
const fallbackSalt = randomBytes(16).toString("hex");

async function derivePassword(password: string, salt: string): Promise<Buffer> {
	if (hashing)
		throw createHttpError.TooManyRequests(
			"Sign-in is busy. Please try again shortly.",
		);
	hashing = true;
	try {
		return await new Promise<Buffer>((resolve, reject) => {
			scrypt(
				password,
				salt,
				64,
				{ N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
				(error, hash) => {
					if (error) reject(error);
					else resolve(hash);
				},
			);
		});
	} finally {
		hashing = false;
	}
}

async function limitRequests(key: string, limit: number, seconds: number) {
	const count = await redis.eval(
		"local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return n",
		1,
		key,
		seconds,
	);
	if (Number(count) > limit)
		throw createHttpError.TooManyRequests(
			"Too many attempts. Please try again later.",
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
	const input = userSignupSchema.safeParse(req.body);
	if (!input.success)
		throw createHttpError.BadRequest("Enter a valid email address");
	const { email } = input.data;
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
			"An account already uses this email. Sign in to continue.",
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
			throw createHttpError.BadGateway(
				"Could not send the verification email. Try again in a minute.",
			);
	} catch (error) {
		await clearMatchingCode(key, digest);
		throw error;
	}
	return res.status(202).json({ challenge });
}

export async function verifyEmailSignup(req: Request, res: Response) {
	const input = verifySignupSchema.safeParse(req.body);
	if (!input.success)
		throw createHttpError.BadRequest(
			"Enter the six-digit code and a password of 12 to 256 characters.",
		);
	const { email, code, challenge, password } = input.data;
	await limitRequests(`signup:attempt:${challenge}`, 5, 600);
	await limitRequests(`signup:verify:ip:${req.ip}`, 60, 600);
	const key = `signup:code:${email}`;
	const digest = codeDigest(challenge, code);

	if ((await redis.get(key)) !== digest)
		throw createHttpError.BadRequest(
			"Invalid or expired code. Use the most recent email or request a new code.",
		);

	const salt = randomBytes(16).toString("hex");
	const hash = await derivePassword(password, salt);
	const [user] = await db
		.insert(usersTable)
		.values({
			email,
			name: email.split("@")[0] || "User",
			passwordHash: `scrypt-v1:${salt}:${hash.toString("hex")}`,
		})
		.onConflictDoNothing()
		.returning({ id: usersTable.id });
	if (!user)
		throw createHttpError.Conflict(
			"Account already exists. Sign in to continue.",
		);

	await clearMatchingCode(key, digest);

	setAuthCookies(res, await createJWT({ userId: user.id }));

	return res.status(201).json({ verified: true });
}

export async function passwordLogin(req: Request, res: Response) {
	const input = userLoginSchema.safeParse(req.body);
	if (!input.success)
		throw createHttpError.BadRequest("Enter your email and password");
	const { email, password } = input.data;
	await limitRequests(`password:ip:${req.ip}`, 60, 300);
	await limitRequests(`password:attempt:${email}`, 15, 300);
	const [user] = await db
		.select({ id: usersTable.id, hash: usersTable.passwordHash })
		.from(usersTable)
		.where(sql`${usersTable.email} = ${email}`)
		.limit(1);
	const [version, salt, encoded] = user?.hash?.split(":") ?? [];
	const candidate = await derivePassword(password, salt ?? fallbackSalt);
	const expected = Buffer.from(encoded ?? "", "hex");
	if (
		!user ||
		version !== "scrypt-v1" ||
		expected.length !== candidate.length ||
		!timingSafeEqual(expected, candidate)
	)
		throw createHttpError.Unauthorized("Incorrect email or password");
	await redis.del(`password:attempt:${email}`);
	setAuthCookies(res, await createJWT({ userId: user.id }));
	return res.json({ verified: true });
}
