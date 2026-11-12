import { Router } from "express";
import { loginSchema } from "../validation/authValidation.ts";
import { validateBody } from "../middleware/validate.ts";
import { login, signToken } from "../services/authService.ts";
import { clearAuthCookie, setAuthCookie } from "../lib/cookies.ts";
import { serializeUser } from "../services/serializers.ts";
import { ok } from "../types/api.ts";
import { authenticate } from "../middleware/authenticate.ts";

export const authRouter = Router();

authRouter.post("/login", validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body;
  const user = await login(email, password);
  const token = signToken(user.id);
  setAuthCookie(res, token);
  res.json(ok(serializeUser(user)));
});

authRouter.post("/logout", (_req, res) => {
  clearAuthCookie(res); // Clear the cookie by setting it to an empty string
  res.json(ok(null));
});

authRouter.get("/me", authenticate, async (req, res) => {
  res.json(ok(serializeUser(req.user!)));
});