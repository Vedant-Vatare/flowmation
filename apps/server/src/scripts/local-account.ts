import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import {
	DrizzleQueryError,
	db,
	eq,
	localAccountsTable,
	usersTable,
} from "@nodebase/db";
import {
	localUsernameSchema,
	signupPasswordRequirements,
	signupPasswordSchema,
} from "@nodebase/shared";
import { localAuth } from "../utils/auth-mode.js";
import { hashPassword } from "../utils/password.js";

function validatePassword(password: string) {
	const result = signupPasswordSchema.safeParse(password);
	if (result.success) return result.data;

	const unmetRequirements = signupPasswordRequirements
		.filter(({ check }) => !check.safeParse(password).success)
		.map(({ label }) => `- ${label}`);
	const messages = unmetRequirements.length
		? ["Password still needs", ...unmetRequirements]
		: result.error.issues.map(({ message }) => message);
	throw new Error(messages.join("\n"));
}

async function promptPassword() {
	if (!process.stdin.isTTY)
		throw new Error("Use an interactive terminal or pass --password-stdin.");

	const hiddenOutput = new Writable({
		write(_chunk, _encoding, done) {
			done();
		},
	});
	const input = createInterface({
		input: process.stdin,
		output: hiddenOutput,
		terminal: true,
	});
	input.once("SIGINT", () => input.close());
	const cancelled = new AbortController();
	input.once("close", () => cancelled.abort());
	try {
		console.log("Password requirements");
		for (const { label } of signupPasswordRequirements)
			console.log(`- ${label}`);
		process.stdout.write("Password: ");
		const password = validatePassword(
			await input.question("", { signal: cancelled.signal }),
		);
		process.stdout.write("\nConfirm password: ");
		if (password !== (await input.question("", { signal: cancelled.signal })))
			throw new Error("The passwords did not match.");
		return password;
	} finally {
		input.close();
		process.stdout.write("\n");
	}
}

async function readPasswordFromStdin() {
	const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
	try {
		for await (const line of input) return line;
		throw new Error("Expected a password on standard input.");
	} finally {
		input.close();
	}
}

async function manageAccount() {
	if (!localAuth)
		throw new Error("Local account commands require local auth mode.");
	const [action, rawUsername, option, ...extra] = process.argv.slice(2);
	if (
		(action !== "create" && action !== "reset-password") ||
		!rawUsername ||
		(option !== undefined && option !== "--password-stdin") ||
		extra.length
	) {
		throw new Error(
			"Usage: local-account.js <create|reset-password> <username> [--password-stdin]",
		);
	}
	const username = localUsernameSchema.parse(rawUsername);
	const [account] = await db
		.select({ id: localAccountsTable.userId })
		.from(localAccountsTable)
		.where(eq(localAccountsTable.username, username));
	if (action === "create" && account)
		throw new Error(`Account "${username}" already exists.`);
	if (action === "reset-password" && !account)
		throw new Error(`Account "${username}" was not found.`);

	const password =
		option === "--password-stdin"
			? validatePassword(await readPasswordFromStdin())
			: await promptPassword();
	const passwordHash = await hashPassword(password);
	if (account) {
		await db
			.update(usersTable)
			.set({ passwordHash })
			.where(eq(usersTable.id, account.id));
		console.log(`Password reset for "${username}".`);
		return;
	}

	await db.transaction(async (tx) => {
		const userId = randomUUID();
		await tx.insert(usersTable).values({
			id: userId,
			// Shared user records require an email. Local sign-in uses the username.
			email: `${userId}@local.invalid`,
			name: username,
			passwordHash,
		});
		const [created] = await tx
			.insert(localAccountsTable)
			.values({ username, userId })
			.onConflictDoNothing({ target: localAccountsTable.username })
			.returning({ username: localAccountsTable.username });
		if (!created) throw new Error(`Account "${username}" already exists.`);
	});
	console.log(`Created local account "${username}".`);
}

try {
	await manageAccount();
} catch (error) {
	// Database errors may contain SQL parameters. Report the underlying error safely.
	console.error(
		error instanceof Error && !(error instanceof DrizzleQueryError)
			? error.message
			: "Could not save the local account. Check the database connection and migrations.",
	);
	process.exitCode = 1;
} finally {
	await db.$client.end();
}
