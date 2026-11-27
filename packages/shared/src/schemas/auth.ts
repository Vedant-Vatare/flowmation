import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(255));
export const userSignupSchema = z.object({ email: emailSchema });
export const userLoginSchema = userSignupSchema.extend({
	password: z.string().min(1).max(256),
});
export const verifySignupSchema = userLoginSchema.extend({
	password: z.string().min(12).max(256),
	code: z.string().regex(/^\d{6}$/),
	challenge: z.uuid(),
});
