const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sendWhatsAppOrderNotification } = require('./whatsapp-notifications');

const config = {
  WHATSAPP_ACCESS_TOKEN: 'test-access-token',
  WHATSAPP_PHONE_NUMBER_ID: '123456789',
  WHATSAPP_OWNER_PHONE: '+923001234567',
  WHATSAPP_ORDER_TEMPLATE_NAME: 'new_order_alert',
};

const order = {
  _id: 'order-123',
  name: 'Customer',
  phone: '+923009876543',
  address: 'Main Road',
  city: 'Lahore',
  paymentMethod: 'cod',
  totalPrice: 1250,
  products: [{ name: 'Linen Shirt', quantity: 2, size: 'M' }],
};

test('sends an approved WhatsApp template to the configured store owner', async () => {
  let request;
  const sent = await sendWhatsAppOrderNotification(order, {
    env: config,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200 };
    },
  });

  assert.equal(sent, true);
  assert.equal(request.url, 'https://graph.facebook.com/v23.0/123456789/messages');
  assert.equal(request.options.headers.Authorization, 'Bearer test-access-token');
  const payload = JSON.parse(request.options.body);
  assert.equal(payload.to, '923001234567');
  assert.equal(payload.template.name, 'new_order_alert');
  assert.deepEqual(
    payload.template.components[0].parameters.map(({ text }) => text),
    [
      'order-123',
      'Customer',
      '+923009876543',
      'Main Road, Lahore',
      'cod',
      '1250.00',
      '2x Linen Shirt (M)',
    ],
  );
});

test('does nothing when WhatsApp notifications are not configured', async () => {
  assert.equal(await sendWhatsAppOrderNotification(order, { env: {} }), false);
});

test('reports incomplete configuration and WhatsApp API failures', async () => {
  await assert.rejects(
    sendWhatsAppOrderNotification(order, { env: { WHATSAPP_ACCESS_TOKEN: 'token' } }),
    /require all four WHATSAPP_\* settings/,
  );
  await assert.rejects(
    sendWhatsAppOrderNotification(order, {
      env: config,
      fetchImpl: async () => ({
        ok: false,
        status: 400,
        text: async () => 'Invalid template',
      }),
    }),
    /WhatsApp API returned 400: Invalid template/,
  );
});
