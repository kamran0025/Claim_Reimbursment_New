import 'dotenv/config';

export function parseEmailJs() {
  const serviceId = process.env.EMAILJS_SERVICE_ID;
  const templateId = process.env.EMAILJS_TEMPLATE_ID;
  const publicKey = process.env.EMAILJS_PUBLIC_KEY;
  const privateKey = process.env.EMAILJS_PRIVATE_KEY;
  if (!serviceId && !templateId && !publicKey && !privateKey) return null;
  if (!serviceId || !templateId || !publicKey || !privateKey) {
    throw new Error('EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY and EMAILJS_PRIVATE_KEY must all be set (or none)');
  }
  return { serviceId, templateId, publicKey, privateKey };
}
