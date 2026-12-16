import { redis } from "@nodebase/redis";
import type { Catalog } from "@/controllers/templates.controller.js";

const catalogKey = "flowmation:templates:catalog:v2";
let pending: Promise<Catalog> | undefined;
let needsInvalidation = false;

// A failed cache write should never turn a committed workflow into a failed import.
export async function invalidateCatalog() {
	pending = undefined;
	needsInvalidation = true;
	if (redis.status !== "ready") return;
	try {
		await redis.del(catalogKey);
		needsInvalidation = false;
	} catch (error) {
		console.warn("Could not clear template cache", error);
	}
}

redis.on("ready", () => {
	if (needsInvalidation) void invalidateCatalog();
});

export async function updateCatalogPopularity(id: string, count: number) {
	if (redis.status !== "ready") return invalidateCatalog();
	try {
		// Concurrent imports can finish out of order. Keep the highest committed count.
		await redis.eval(
			`if redis.call('EXISTS', KEYS[1]) == 1 then
      local previous = redis.call('HGET', KEYS[1], ARGV[1]) or '0'
      if tonumber(ARGV[2]) > tonumber(previous) then
        return redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
      end
    end
    return 0`,
			1,
			catalogKey,
			id,
			count,
		);
	} catch {
		await invalidateCatalog();
	}
}

async function loadCatalog(
	readCatalog: () => Promise<Catalog>,
): Promise<Catalog> {
	if (redis.status !== "ready") return readCatalog();
	if (needsInvalidation) await invalidateCatalog();
	if (needsInvalidation) return readCatalog();
	let generation: string;
	try {
		const cached = await redis.hgetall(catalogKey);
		if (cached.templates) {
			const templates: Catalog = JSON.parse(cached.templates);
			for (const template of templates) {
				if (template.createdAt)
					template.createdAt = new Date(template.createdAt);
				template.useCount = Math.max(
					template.useCount,
					Number(cached[template.id] ?? 0),
				);
			}
			return templates.sort((a, b) => b.useCount - a.useCount);
		}
		generation = cached.generation ?? crypto.randomUUID();
		if (!cached.generation)
			await redis.hsetnx(catalogKey, "generation", generation);
	} catch (error) {
		console.warn("Could not read template cache", error);
		return readCatalog();
	}
	const templates = await readCatalog();
	try {
		// A template edit deletes the generation too, preventing a stale refill.
		await redis.eval(
			`if redis.call('HGET', KEYS[1], 'generation') == ARGV[1] then
      return redis.call('HSET', KEYS[1], 'templates', ARGV[2])
    end
    return 0`,
			1,
			catalogKey,
			generation,
			JSON.stringify(templates),
		);
	} catch (error) {
		console.warn("Could not populate template cache", error);
	}
	return templates;
}

export function getCachedCatalog(
	readCatalog: () => Promise<Catalog>,
): Promise<Catalog> {
	if (pending) return pending;
	const request = loadCatalog(readCatalog).finally(() => {
		if (pending === request) pending = undefined;
	});
	pending = request;
	return request;
}
