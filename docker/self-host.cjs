const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");

const cwd = resolve(__dirname, "..");
const compose = [
	"compose",
	"--project-name",
	"flowmation-self-host",
	"--env-file",
	".env.self-host.local",
	"-f",
	"compose.self-host.yaml",
];

function run(command, args, step) {
	const result = spawnSync(command, args, { cwd, stdio: "inherit" });
	if (result.error?.code === "ENOENT" && command === "docker") {
		throw new Error("Install Docker with the Compose plugin and start Docker.");
	}
	if (result.error) throw result.error;
	if (result.status !== 0) {
		throw new Error(`${step} failed (${result.signal ?? result.status}).`);
	}
}

try {
	run("docker", ["compose", "version", "--short"], "Checking Docker Compose");
	run(
		process.execPath,
		["docker/init-env.cjs"],
		"Initializing instance secrets",
	);
	run("docker", [...compose, "up", "--build", "--wait"], "Starting Flowmation");
	run(
		"docker",
		[
			...compose,
			"exec",
			...(process.stdin.isTTY ? [] : ["-T"]),
			"api",
			"node",
			"apps/server/dist/scripts/local-account.js",
			"setup",
		],
		"Setting up the local account",
	);
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
