import {
	userLoginSchema,
	userSignupSchema,
	verifySignupSchema,
} from "@nodebase/shared";
import { Router, type Router as routerType } from "express";
import {
	generatePasskeyRegistration,
	getCurrentUser,
	googleCallback,
	googleLogin,
	logout,
	passkeyInitiate,
	passkeyVerify,
	verifyPasskeyRegistration,
} from "@/controllers/auth.controller.js";
import {
	passwordLogin,
	startEmailSignup,
	verifyEmailSignup,
} from "@/controllers/password.controller.js";
import { asyncHandler, validateRequest } from "@/utils/api.utils.js";
import { authenticateUser } from "@/utils/auth.utils.js";

const router = Router() as routerType;

router.post(
	"/signup",
	validateRequest(userSignupSchema, "body", { useIssueMessage: true }),
	asyncHandler(startEmailSignup),
);
router.post(
	"/signup/verify",
	validateRequest(verifySignupSchema, "body", { useIssueMessage: true }),
	asyncHandler(verifyEmailSignup),
);
router.post(
	"/login",
	validateRequest(userLoginSchema, "body", { useIssueMessage: true }),
	asyncHandler(passwordLogin),
);

router.get("/me", authenticateUser, asyncHandler(getCurrentUser));
router.get("/google", asyncHandler(googleLogin));
router.get("/google/callback", asyncHandler(googleCallback));
router.post("/logout", asyncHandler(logout));

router.post("/passkey/initiate", asyncHandler(passkeyInitiate));
router.post("/passkey/verify", asyncHandler(passkeyVerify));

router.post(
	"/passkey/generate-registration",
	authenticateUser,
	asyncHandler(generatePasskeyRegistration),
);
router.post(
	"/passkey/verify-registration",
	authenticateUser,
	asyncHandler(verifyPasskeyRegistration),
);

export default router;
