import express from 'express';
import 'dotenv/config';
import cors from 'cors';
import logger, { httpLogger } from "./utils/logger.ts";
import { errorMiddleware, notFoundHandler } from './middleware/errorMiddleware.ts';
import cookieParser from 'cookie-parser';
import { authRouter } from './routes/auth.ts';
import { usersRouter } from './routes/users.ts';
import { claimsRouter } from './routes/claims.ts';
import { dashboardsRouter } from './routes/dashboards.ts';
import { categoriesRouter } from './routes/categories.ts';
import { auditRouter } from './routes/audit.ts';
import { financeRouter } from './routes/finance.ts';
import { startScheduler } from './jobs/scheduler.ts';

const app = express();
const PORT = process.env.PORT || 8080;
app.use(httpLogger);
app.use(express.json());
// Cookie auth needs an explicit origin + credentials; a wildcard origin is rejected by browsers.
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? 'http://localhost:5173', credentials: true }));
app.use(errorMiddleware);
app.use(cookieParser());

app.get('/healthcheck', (req, res) => {
  res.send('Hello, World!').status(200);
});

app.use('/auth', authRouter);
app.use('/users', usersRouter);
app.use('/claims', claimsRouter);
app.use('/dashboards', dashboardsRouter);
app.use('/categories', categoriesRouter);
app.use('/audit', auditRouter);
app.use('/finance', financeRouter);

app.use(notFoundHandler);


app.listen(PORT, () => {
  logger.info(`Server is running on port ${PORT}`);
  startScheduler();
});
