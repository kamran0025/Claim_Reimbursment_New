import 'dotenv/config'
import { ConsoleNotifier } from './consoleNotifier.ts';
import { EmailJsNotifier } from './emailJsNotifier.ts';
import type { Notifier } from './notifier.ts';
import { parseEmailJs } from '../../lib/emailJs.ts';

// EmailJS when its credentials are configured, console logging otherwise (dev/tests).
const emailJsConfig = parseEmailJs();
export const notifier: Notifier = emailJsConfig ? new EmailJsNotifier(emailJsConfig) : new ConsoleNotifier();
export type { EmailMessage, Notifier } from './notifier.ts';
