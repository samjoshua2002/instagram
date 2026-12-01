const { z } = require('zod');

/**
 * Shape check for one Instagram webhook messaging event, before any code reads it.
 * Only the fields the server relies on are checked; everything else passes through untouched, so
 * fields Instagram adds later keep working.
 */
const text = z.string().nullish();
const attachmentSchema = z.looseObject({
  type: text,
  payload: z.looseObject({ url: text, title: text }).nullish(),
});
const messageSchema = z.looseObject({
  mid: text,
  text,
  is_echo: z.boolean().nullish(),
  attachments: z.array(attachmentSchema).nullish(),
});
const idSchema = z.looseObject({ id: z.string().min(1) });
const eventSchema = z.looseObject({
  sender: idSchema,
  recipient: idSchema,
  timestamp: z.union([z.number(), z.string()]).nullish(),
  message: messageSchema.nullish(),
});

/**
 * { ok: true, event } or { ok: false, reason }. The reason names fields only, never their values
 * (message text must not reach the logs).
 */
function checkWebhookEvent(raw) {
  const result = eventSchema.safeParse(raw);
  if (result.success) return { ok: true, event: result.data };
  const reason = result.error.issues
    .slice(0, 3)
    .map(i => `${i.path.join('.') || '(event)'}: ${i.code}`)
    .join('; ');
  return { ok: false, reason };
}

module.exports = { checkWebhookEvent };
