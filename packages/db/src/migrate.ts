import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "./index.js";
import { seedNodes } from "./seed-nodes.js";

if (!process.env.DATABASE_URL) {
	throw new Error("DATABASE_URL is required to run migrations.");
}

try {
	await migrate(db, {
		migrationsFolder: fileURLToPath(new URL("../drizzle/", import.meta.url)),
	});
	console.log("Database migrations applied.");
	if (process.argv.includes("--seed-nodes")) await seedNodes();
} finally {
	await db.$client.end();
}
