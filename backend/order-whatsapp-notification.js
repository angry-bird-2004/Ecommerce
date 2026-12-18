const normalizeRecipientPhone = (value) => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0')) {
    digits = `92${digits.slice(1)}`;
  }
  return /^\d{8,15}$/.test(digits) ? digits : null;
};

const truncate = (value, limit) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > limit ? `${text.slice(0, limit - 3)}...` : text;
};

const getWhatsAppConfig = (env) => {
  const accessToken = String(env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = String(env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const recipientPhone = normalizeRecipientPhone(env.WHATSAPP_RECIPIENT_PHONE);
  const templateName = String(env.WHATSAPP_ORDER_TEMPLATE_NAME || '').trim();
  const language = String(env.WHATSAPP_ORDER_TEMPLATE_LANGUAGE || 'en').trim();
  const graphApiVersion = String(env.WHATSAPP_GRAPH_API_VERSION || '').trim();
  const missing = [];

  if (!accessToken) missing.push('WHATSAPP_ACCESS_TOKEN');
  if (!/^\d+$/.test(phoneNumberId)) missing.push('WHATSAPP_PHONE_NUMBER_ID');
  if (!recipientPhone) missing.push('WHATSAPP_RECIPIENT_PHONE');
  if (!/^[a-z0-9_]+$/.test(templateName)) missing.push('WHATSAPP_ORDER_TEMPLATE_NAME');
  if (!/^v\d+\.\d+$/.test(graphApiVersion)) missing.push('WHATSAPP_GRAPH_API_VERSION');
  if (!language) missing.push('WHATSAPP_ORDER_TEMPLATE_LANGUAGE');

  if (missing.length) {
    return { error: `Invalid or missing WhatsApp configuration: ${missing.join(', ')}` };
  }

  return {
    accessToken,
    phoneNumberId,
    recipientPhone,
    templateName,
    language,
    graphApiVersion,
  };
};

const buildOrderTemplatePayload = (order, config) => {
  const orderId = String(order?._id || '');
  const totalPrice = Number(order?.totalPrice);
  if (!orderId || !Number.isFinite(totalPrice) || totalPrice < 0) {
    throw new Error('A saved order ID and valid total are required for WhatsApp notification');
  }

  const itemSummary = (Array.isArray(order.products) ? order.products : [])
    .map((item) => {
      const name = truncate(item.name || 'Item', 70);
      const option = item.variant || item.size;
      const quantity = Number(item.quantity) || 0;
      return `${name}${option ? ` (${truncate(option, 40)})` : ''} x ${quantity}`;
    })
    .join('; ');

  const parameters = [
    String(orderId.slice(-8)).toUpperCase(),
    truncate(order.name || 'Customer', 80),
    Math.round(totalPrice).toLocaleString('en-US'),
    truncate(itemSummary || 'No item details', 900),
  ];

  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: config.recipientPhone,
    type: 'template',
    template: {
      name: config.templateName,
      language: { code: config.language },
      components: [{
        type: 'body',
        parameters: parameters.map((text) => ({ type: 'text', text })),
      }],
    },
  };
};

const sendNewOrderWhatsAppNotification = async (
  order,
  { env = process.env, fetchImpl = globalThis.fetch, timeoutMs = 5000 } = {}
) => {
  const config = getWhatsAppConfig(env);
  if (config.error) return { sent: false, reason: config.error };
  if (typeof fetchImpl !== 'function') {
    return { sent: false, reason: 'WhatsApp notification requires a Node.js runtime with fetch support' };
  }

  const payload = buildOrderTemplatePayload(order, config);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(
      `https://graph.facebook.com/${config.graphApiVersion}/${config.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      }
    );
    const responseText = await response.text();
    let responseBody;
    try {
      responseBody = responseText ? JSON.parse(responseText) : null;
    } catch {
      responseBody = null;
    }

    if (!response.ok) {
      const detail = responseBody?.error?.message || `HTTP ${response.status}`;
      return { sent: false, reason: `WhatsApp API rejected the message: ${detail}` };
    }

    return { sent: true };
  } catch (error) {
    const reason = error.name === 'AbortError'
      ? 'WhatsApp API request timed out'
      : `WhatsApp API request failed: ${error.message}`;
    return { sent: false, reason };
  } finally {
    clearTimeout(timeout);
  }
};

module.exports = {
  buildOrderTemplatePayload,
  normalizeRecipientPhone,
  sendNewOrderWhatsAppNotification,
};
