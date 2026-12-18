const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildOrderTemplatePayload,
  normalizeRecipientPhone,
  sendNewOrderWhatsAppNotification,
} = require('./order-whatsapp-notification');

const env = {
  WHATSAPP_ACCESS_TOKEN: 'test-access-token',
  WHATSAPP_PHONE_NUMBER_ID: '123456789012345',
  WHATSAPP_RECIPIENT_PHONE: '0309 4840711',
  WHATSAPP_ORDER_TEMPLATE_NAME: 'new_order_alert',
  WHATSAPP_ORDER_TEMPLATE_LANGUAGE: 'en',
  WHATSAPP_GRAPH_API_VERSION: 'v23.0',
};

const order = {
  _id: '507f1f77bcf86cd799439011',
  name: 'Test Customer',
  totalPrice: 1250,
  products: [{ name: 'Everyday Shirt', size: 'M', quantity: 2 }],
};

test('normalizes the store phone number to WhatsApp international format', () => {
  assert.equal(normalizeRecipientPhone('03094840711'), '923094840711');
  assert.equal(normalizeRecipientPhone('+92 309 4840711'), '923094840711');
  assert.equal(normalizeRecipientPhone('invalid'), null);
});

test('builds the approved order template parameters without address or customer phone', () => {
  const payload = buildOrderTemplatePayload(order, {
    recipientPhone: '923094840711',
    templateName: 'new_order_alert',
    language: 'en',
  });

  assert.equal(payload.to, '923094840711');
  assert.equal(payload.template.name, 'new_order_alert');
  assert.deepEqual(
    payload.template.components[0].parameters.map((parameter) => parameter.text),
    ['99439011', 'Test Customer', '1,250', 'Everyday Shirt (M) x 2']
  );
  assert.equal('address' in payload, false);
});

test('does not make a provider request when WhatsApp is not configured', async () => {
  let requested = false;
  const result = await sendNewOrderWhatsAppNotification(order, {
    env: {},
    fetchImpl: async () => {
      requested = true;
    },
  });

  assert.equal(result.sent, false);
  assert.match(result.reason, /WHATSAPP_ACCESS_TOKEN/);
  assert.equal(requested, false);
});

test('sends a template notification and reports provider rejection', async () => {
  let request;
  const sent = await sendNewOrderWhatsAppNotification(order, {
    env,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, text: async () => '{"messages":[{"id":"wamid.test"}]}' };
    },
  });

  assert.equal(sent.sent, true);
  assert.match(request.url, /v23\.0\/123456789012345\/messages$/);
  assert.equal(request.options.headers.Authorization, 'Bearer test-access-token');

  const rejected = await sendNewOrderWhatsAppNotification(order, {
    env,
    fetchImpl: async () => ({
      ok: false,
      status: 400,
      text: async () => '{"error":{"message":"Template is not approved"}}',
    }),
  });
  assert.equal(rejected.sent, false);
  assert.match(rejected.reason, /Template is not approved/);
});
