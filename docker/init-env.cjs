const { randomBytes, randomUUID } = require("node:crypto");
const {
	link,
	lstat,
	readFile,
	unlink,
	writeFile,
} = require("node:fs/promises");

const templatePath = ".env.self-host.example";
const envPath = ".env.self-host.local";
const secretNames = [
	"FLOWMATION_DB_PASSWORD",
	"FLOWMATION_JWT_SECRET",
	"FLOWMATION_ENCRYPTION_KEY",
];

async function initializeEnvironment() {
	const existing = await lstat(envPath).catch((error) => {
		if (error.code !== "ENOENT") throw error;
		return undefined;
	});
	if (existing) {
		console.log(`Kept existing ${envPath}.`);
		return;
	}

	let config = await readFile(templatePath, "utf8");
	for (const name of secretNames) {
		const placeholder = new RegExp(`^${name}=$`, "gm");
		if (!placeholder.test(config)) {
			throw new Error(`Missing empty ${name} in ${templatePath}.`);
		}
		const secret = randomBytes(32).toString("hex");
		config = config.replace(placeholder, `${name}=${secret}`);
	}

	const temporaryPath = `.env.self-host.${randomUUID()}.local`;
	try {
		await writeFile(temporaryPath, config, { flag: "wx", mode: 0o600 });
		try {
			// Publish the completed file without replacing a concurrent install.
			await link(temporaryPath, envPath);
			console.log(`Created ${envPath}.`);
		} catch (error) {
			if (error.code !== "EEXIST") throw error;
			console.log(`Kept existing ${envPath}.`);
		}
	} finally {
		await unlink(temporaryPath).catch((error) => {
			if (error.code !== "ENOENT") throw error;
		});
	}
}

initializeEnvironment().catch((error) => {
	console.error(
		`Self-host setup could not initialize ${envPath}. ${error.message}`,
	);
	process.exitCode = 1;
});
