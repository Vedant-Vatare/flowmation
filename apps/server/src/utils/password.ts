import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import createHttpError from "http-errors";

let hashing = false;
const fallbackSalt = randomBytes(16).toString("hex");

async function derivePassword(password: string, salt: string): Promise<Buffer> {
	if (hashing) throw createHttpError.TooManyRequests("Try again in a moment.");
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

export async function hashPassword(password: string) {
	const salt = randomBytes(16).toString("hex");
	const hash = await derivePassword(password, salt);
	return `scrypt-v1:${salt}:${hash.toString("hex")}`;
}

export async function passwordMatches(password: string, hash: string | null) {
	const [version, salt, encoded] = hash?.split(":") ?? [];
	const candidate = await derivePassword(password, salt ?? fallbackSalt);
	const expected = Buffer.from(encoded ?? "", "hex");
	return (
		version === "scrypt-v1" &&
		expected.length === candidate.length &&
		timingSafeEqual(expected, candidate)
	);
}
