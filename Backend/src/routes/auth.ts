import {Router} from 'express';
import { loginSchema } from '../validation/authValidation.ts';
import { validateBody } from '../middleware/validate.ts';

export const authRouter = Router();

authRouter.post('/login', validateBody(loginSchema), async (req, res) => {
  const {email, password} = req.body;
  const user = await login(email, password); // Assuming you have a login function that handles authentication
  res.send('Login endpoint');
});