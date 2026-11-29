import { z } from "zod";

const invalidEmail = "Enter a valid email address.";
const passwordTooLong = "That password is too long.";
const emailSchema = z
	.string({ error: invalidEmail })
	.trim()
	.toLowerCase()
	.max(255, { error: invalidEmail })
	.pipe(z.email({ error: invalidEmail }));
export const userSignupSchema = z.object(
	{ email: emailSchema },
	{ error: "Check your details." },
);
export const userLoginSchema = userSignupSchema.extend({
	password: z
		.string({ error: "Enter your password." })
		.min(1, { error: "Enter your password." })
		.max(256, { error: passwordTooLong }),
});

export const localUsernameSchema = z
	.string()
	.trim()
	.toLowerCase()
	.regex(/^[a-z0-9][a-z0-9._-]{0,63}$/, {
		error:
			"Use up to 64 letters, numbers, dots, underscores or hyphens, starting with a letter or number.",
	});

export const localLoginSchema = z.object({
	username: localUsernameSchema,
	password: userLoginSchema.shape.password,
});

export const signupPasswordRequirements = [
	{ label: "At least 12 characters", check: z.string().min(12) },
	{ label: "A letter", check: z.string().regex(/\p{L}/u) },
	{ label: "A number", check: z.string().regex(/\p{Nd}/u) },
	{
		label: "A symbol, like ! or @",
		check: z.string().regex(/[\p{P}\p{S}]/u),
	},
] as const;

export const signupPasswordSchema = z
	.string({ error: "Enter your password." })
	.max(256, { error: passwordTooLong })
	.refine(
		(password) =>
			signupPasswordRequirements.every(
				({ check }) => check.safeParse(password).success,
			),
		{ error: "Your password doesn't meet the requirements." },
	);

export const verifySignupSchema = userLoginSchema.extend({
	password: signupPasswordSchema,
	code: z
		.string({ error: "Enter your verification code." })
		.regex(/^\d{6}$/, { error: "Check your verification code." }),
	challenge: z.uuid({ error: "Request a new verification code." }),
});
