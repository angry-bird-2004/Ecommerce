const formatOrderItems = (products = []) => {
  const items = products.map((product) => {
    const option = product.variant || product.size;
    return `${product.quantity}x ${product.name}${option ? ` (${option})` : ''}`;
  });
  const summary = items.join(', ');
  return summary.length > 900 ? `${summary.slice(0, 897)}...` : summary;
};

const sendWhatsAppOrderNotification = async (
  order,
  { env = process.env, fetchImpl = globalThis.fetch } = {},
) => {
  const config = {
    accessToken: env.WHATSAPP_ACCESS_TOKEN,
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
    ownerPhone: env.WHATSAPP_OWNER_PHONE,
    templateName: env.WHATSAPP_ORDER_TEMPLATE_NAME,
  };
  const configuredValues = Object.values(config).filter(Boolean).length;

  if (configuredValues === 0) {
    return false;
  }
  if (configuredValues !== Object.keys(config).length) {
    throw new Error('WhatsApp order notifications require all four WHATSAPP_* settings.');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('WhatsApp order notifications require a fetch implementation.');
  }
  if (!/^\+?[1-9]\d{7,14}$/.test(config.ownerPhone)) {
    throw new Error('WHATSAPP_OWNER_PHONE must be an international phone number.');
  }

  const apiVersion = env.WHATSAPP_GRAPH_API_VERSION || 'v23.0';
  if (!/^v\d+\.\d+$/.test(apiVersion)) {
    throw new Error('WHATSAPP_GRAPH_API_VERSION must look like v23.0.');
  }

  const location = [order.address, order.city].filter(Boolean).join(', ');
  const parameters = [
    String(order._id),
    order.name || 'Not provided',
    order.phone || 'Not provided',
    location || 'Not provided',
    order.paymentMethod || 'Not provided',
    Number(order.totalPrice).toFixed(2),
    formatOrderItems(order.products),
  ];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetchImpl(
      `https://graph.facebook.com/${apiVersion}/${config.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: config.ownerPhone.replace(/^\+/, ''),
          type: 'template',
          template: {
            name: config.templateName,
            language: { code: env.WHATSAPP_ORDER_TEMPLATE_LANGUAGE || 'en_US' },
            components: [{
              type: 'body',
              parameters: parameters.map((text) => ({ type: 'text', text })),
            }],
          },
        }),
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      const details = (await response.text()).slice(0, 500);
      throw new Error(`WhatsApp API returned ${response.status}: ${details}`);
    }

    return true;
  } finally {
    clearTimeout(timeout);
  }
};

module.exports = { sendWhatsAppOrderNotification };
