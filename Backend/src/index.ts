import express from 'express';
import 'dotenv/config';
import cors from 'cors';
import logger from "../src/utils/logger.ts";
import { pinoHttp } from 'pino-http';
import { errorMiddleware } from './middleware/errorMiddleware.ts';
import cookieParser from 'cookie-parser';
import { authRouter } from './routes/auth.ts';

const app = express();
const PORT = process.env.PORT || 8080;
app.use(pinoHttp({ logger }));
app.use(express.json());
// Cookie auth needs an explicit origin + credentials; a wildcard origin is rejected by browsers.
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? 'http://localhost:5173', credentials: true }));
app.use(errorMiddleware);
app.use(cookieParser());

app.get('/healthcheck', (req, res) => {
  res.send('Hello, World!').status(200);
});

app.use('/auth', authRouter);

app.listen(PORT, () => {
  logger.info(`Server is running on port ${PORT}`);
});
