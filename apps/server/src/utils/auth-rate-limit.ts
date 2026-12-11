import { redis } from "@nodebase/redis";
import createHttpError from "http-errors";

export async function limitRequests(
	key: string,
	limit: number,
	seconds: number,
) {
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
