import type z from "zod";
import type {
	userLoginSchema,
	userSignupSchema,
	verifySignupSchema,
} from "@/schemas/auth.js";

export type userSignup = z.infer<typeof userSignupSchema>;

export type userLogin = z.infer<typeof userLoginSchema>;

export type VerifySignup = z.infer<typeof verifySignupSchema>;

export type User = {
	username?: string;
	id: string;
	email: string;
	name: string;
};
