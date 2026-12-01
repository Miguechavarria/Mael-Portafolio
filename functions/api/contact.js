import { validate } from './_validate.js';

const MAX_BODY_BYTES = 10 * 1024;
const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Portafolio <onboarding@resend.dev>';

function jsonResponse(body, status, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extraHeaders,
    },
  });
}

async function readBodyLimited(request, maxBytes) {
  if (!request.body) {
    return new Uint8Array(0);
  }

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function onRequestPost({ request, env = {} }) {
  const origin = request.headers.get('origin');
  if (origin !== null) {
    let expectedOrigin;
    try {
      expectedOrigin = new URL(request.url).origin;
    } catch {
      return jsonResponse({ ok: false, error: 'Origen no permitido.' }, 403);
    }
    if (origin !== expectedOrigin) {
      return jsonResponse({ ok: false, error: 'Origen no permitido.' }, 403);
    }
  }

  const rawContentType = request.headers.get('content-type') ?? '';
  const mediaType = rawContentType.split(';', 1)[0].trim().toLowerCase();
  const isJson = mediaType === 'application/json';
  const isForm =
    mediaType === 'application/x-www-form-urlencoded' ||
    mediaType === 'multipart/form-data';

  if (!isJson && !isForm) {
    return jsonResponse(
      { ok: false, error: 'Tipo de contenido no soportado.' },
      415,
    );
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const declaredLength = Number(contentLengthHeader);
    if (!Number.isFinite(declaredLength) || declaredLength < 0) {
      return jsonResponse(
        { ok: false, error: 'Encabezado Content-Length inválido.' },
        400,
      );
    }
    if (declaredLength > MAX_BODY_BYTES) {
      return jsonResponse(
        { ok: false, error: 'El cuerpo supera el límite permitido.' },
        413,
      );
    }
  }

  const bodyBytes = await readBodyLimited(request, MAX_BODY_BYTES);
  if (bodyBytes === null) {
    return jsonResponse(
      { ok: false, error: 'El cuerpo supera el límite permitido.' },
      413,
    );
  }

  const bounded = new Response(bodyBytes, {
    headers: { 'content-type': rawContentType },
  });

  let payload;
  try {
    if (isJson) {
      payload = await bounded.json();
    } else {
      const formData = await bounded.formData();
      payload = {
        name: formData.get('name') ?? undefined,
        email: formData.get('email') ?? undefined,
        message: formData.get('message') ?? undefined,
        website: formData.get('website') ?? undefined,
      };
    }
  } catch {
    return jsonResponse(
      { ok: false, error: 'Cuerpo de la solicitud inválido.' },
      400,
    );
  }

  const result = validate(payload);
  if (!result.ok) {
    if (result.spam) {
      return jsonResponse({ ok: true }, 200);
    }
    return jsonResponse({ ok: false, errors: result.errors }, 422);
  }

  const apiKey =
    typeof env.RESEND_API_KEY === 'string' ? env.RESEND_API_KEY.trim() : '';
  const contactTo =
    typeof env.CONTACT_TO === 'string' ? env.CONTACT_TO.trim() : '';

  if (!apiKey || !contactTo) {
    return jsonResponse(
      { ok: false, error: 'Formulario no configurado; escribe al correo.' },
      503,
    );
  }

  const { name, email, message } = result.value;
  const from =
    typeof env.CONTACT_FROM === 'string' && env.CONTACT_FROM.trim().length > 0
      ? env.CONTACT_FROM.trim()
      : DEFAULT_FROM;

  let resendResponse;
  try {
    resendResponse = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: contactTo,
        reply_to: email,
        subject: `Portafolio: ${name}`,
        text: `Nombre: ${name}\nCorreo: ${email}\n\nMensaje:\n${message}`,
      }),
    });
  } catch {
    return jsonResponse(
      { ok: false, error: 'No se pudo enviar el mensaje. Intenta más tarde.' },
      502,
    );
  }

  if (!resendResponse.ok) {
    return jsonResponse(
      { ok: false, error: 'No se pudo enviar el mensaje. Intenta más tarde.' },
      502,
    );
  }

  return jsonResponse({ ok: true }, 200);
}

export async function onRequest(context) {
  if (context?.request?.method === 'POST') {
    return onRequestPost(context);
  }
  return jsonResponse(
    { ok: false, error: 'Método no permitido.' },
    405,
    { allow: 'POST' },
  );
}
