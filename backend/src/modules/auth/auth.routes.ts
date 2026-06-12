import { Router } from "express";
import { authRateLimiter } from "../../shared/middleware/rateLimit";
import { authenticate } from "./auth.middleware";
import * as authController from "./auth.controller";

export const authRouter = Router();

authRouter.post("/login", authRateLimiter, authController.login);
authRouter.post("/refresh", authRateLimiter, authController.refresh);
authRouter.post("/logout", authenticate, authController.logout);
authRouter.get("/me", authenticate, authController.me);
authRouter.put("/change-password", authenticate, authController.changePassword);
