import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import {
	DrizzleQueryError,
	db,
	eq,
	localAccountsTable,
	sql,
	usersTable,
} from "@nodebase/db";
import {
	localUsernameSchema,
	signupPasswordRequirements,
	signupPasswordSchema,
} from "@nodebase/shared";
import { localAuth } from "../utils/auth-mode.js";
import { hashPassword } from "../utils/password.js";

function getPasswordValidationError(password: string) {
	const result = signupPasswordSchema.safeParse(password);
	if (result.success) return;

	const unmetRequirements = signupPasswordRequirements
		.filter(({ check }) => !check.safeParse(password).success)
		.map(({ label }) => `- ${label}`);
	const messages = unmetRequirements.length
		? ["Password still needs", ...unmetRequirements]
		: result.error.issues.map(({ message }) => message);
	return messages.join("\n");
}

async function promptUsername() {
	if (!process.stdin.isTTY)
		throw new Error("Run first-time account setup in an interactive terminal.");

	const input = createInterface({
		input: process.stdin,
		output: process.stdout,
	});
	input.once("SIGINT", () => input.close());
	const cancelled = new AbortController();
	input.once("close", () => cancelled.abort());
	try {
		while (true) {
			const username = localUsernameSchema.safeParse(
				await input.question("Username: ", { signal: cancelled.signal }),
			);
			if (username.success) return username.data;
			for (const { message } of username.error.issues) console.error(message);
		}
	} finally {
		input.close();
	}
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
		while (true) {
			process.stdout.write("Password: ");
			const password = await input.question("", { signal: cancelled.signal });
			const validationError = getPasswordValidationError(password);
			if (validationError) {
				console.error(`\n${validationError}`);
				continue;
			}
			process.stdout.write("\nConfirm password: ");
			if (password === (await input.question("", { signal: cancelled.signal })))
				return password;
			console.error("\nThe passwords did not match. Try again.");
		}
	} finally {
		input.close();
		process.stdout.write("\n");
	}
}

async function readPasswordFromStdin() {
	const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
	try {
		for await (const line of input) {
			const validationError = getPasswordValidationError(line);
			if (validationError) throw new Error(validationError);
			return line;
		}
		throw new Error("Expected a password on standard input.");
	} finally {
		input.close();
	}
}

async function createLocalAccount(
	username: string,
	passwordHash: string,
	firstAccountOnly = false,
) {
	const created = await db.transaction(async (tx) => {
		if (firstAccountOnly) {
			// Recheck after prompting so two setup commands cannot both create an account.
			await tx.execute(
				sql`LOCK TABLE ${localAccountsTable} IN SHARE ROW EXCLUSIVE MODE`,
			);
			const [account] = await tx
				.select({ id: localAccountsTable.userId })
				.from(localAccountsTable)
				.limit(1);
			if (account) return false;
		}

		const userId = randomUUID();
		await tx.insert(usersTable).values({
			id: userId,
			email: `${userId}@local.invalid`,
			name: username,
			passwordHash,
		});
		const [account] = await tx
			.insert(localAccountsTable)
			.values({ username, userId })
			.onConflictDoNothing({ target: localAccountsTable.username })
			.returning({ username: localAccountsTable.username });
		if (!account) throw new Error(`Account "${username}" already exists.`);
		return true;
	});
	if (created) console.log(`Created local account "${username}".`);
	return created;
}

async function setupFirstAccount() {
	const [account] = await db
		.select({ id: localAccountsTable.userId })
		.from(localAccountsTable)
		.limit(1);
	if (account) {
		console.log("A local account already exists.");
	} else {
		console.log("Create your first Flowmation account.");
		const username = await promptUsername();
		const passwordHash = await hashPassword(await promptPassword());
		const created = await createLocalAccount(username, passwordHash, true);
		if (!created) console.log("A local account already exists.");
	}

	const loginUrl = new URL(
		"/local/auth/login",
		process.env.CLIENT_URL ?? "http://localhost:8080",
	);
	console.log(`Open ${loginUrl.href} to sign in.`);
}

async function manageAccount() {
	if (!localAuth)
		throw new Error("Local account commands require local auth mode.");
	const [action, rawUsername, option, ...extra] = process.argv.slice(2);
	if (action === "setup" && rawUsername === undefined) {
		await setupFirstAccount();
		return;
	}
	if (
		(action !== "create" && action !== "reset-password") ||
		!rawUsername ||
		(option !== undefined && option !== "--password-stdin") ||
		extra.length
	) {
		throw new Error(
			"Usage: local-account.js setup | <create|reset-password> <username> [--password-stdin]",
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
			? await readPasswordFromStdin()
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

	await createLocalAccount(username, passwordHash);
}

try {
	await manageAccount();
} catch (error) {
	console.error(
		error instanceof Error && !(error instanceof DrizzleQueryError)
			? error.message
			: "Could not save the local account. Check the database connection and migrations.",
	);
	process.exitCode = 1;
} finally {
	await db.$client.end();
}
