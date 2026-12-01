import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../functions/api/_validate.js';
import { onRequestPost, onRequest } from '../functions/api/contact.js';

const BASE_URL = 'https://miguel.example/api/contact';
const VALID_PAYLOAD = {
  name: '  Ana Gómez  ',
  email: ' ana@example.com ',
  message: 'Hola Miguel,\n\tQuiero conversar sobre un proyecto web.',
  website: '',
};
const VALID_ENV = {
  RESEND_API_KEY: 're_test_key',
  CONTACT_TO: 'miguel@example.com',
};

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function makeJsonRequest(body, headers = {}) {
  return new Request(BASE_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://miguel.example',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('validate()', () => {
  it('acepta datos válidos y recorta espacios', () => {
    const res = validate(VALID_PAYLOAD);
    assert.deepEqual(res, {
      ok: true,
      value: {
        name: 'Ana Gómez',
        email: 'ana@example.com',
        message: 'Hola Miguel,\n\tQuiero conversar sobre un proyecto web.',
      },
    });
  });

  it('rechaza nombre corto', () => {
    const res = validate({ ...VALID_PAYLOAD, name: 'A' });
    assert.equal(res.ok, false);
    assert.equal(typeof res.errors.name, 'string');
  });

  it('rechaza correo con saltos de línea \\r\\n', () => {
    const res = validate({
      ...VALID_PAYLOAD,
      email: 'ana@example.com\r\nBcc: evil@example.com',
    });
    assert.equal(res.ok, false);
    assert.equal(typeof res.errors.email, 'string');

    const trailing = validate({
      ...VALID_PAYLOAD,
      email: 'ana@example.com\r\n',
    });
    assert.equal(trailing.ok, false);
    assert.equal(typeof trailing.errors.email, 'string');
  });

  it('rechaza mensaje mayor a 4000 caracteres', () => {
    const res = validate({ ...VALID_PAYLOAD, message: 'x'.repeat(4001) });
    assert.equal(res.ok, false);
    assert.equal(typeof res.errors.message, 'string');
  });

  it('detecta honeypot con spam: true', () => {
    const res = validate({
      ...VALID_PAYLOAD,
      website: 'https://spam.example',
    });
    assert.deepEqual(res, { ok: false, spam: true });
  });

  it('rechaza campos que no son string', () => {
    const res = validate({
      name: 123,
      email: ['ana@example.com'],
      message: { text: 'hola mundo largo' },
    });
    assert.equal(res.ok, false);
    assert.equal(typeof res.errors.name, 'string');
    assert.equal(typeof res.errors.email, 'string');
    assert.equal(typeof res.errors.message, 'string');
  });

  it('rechaza caracteres de control prohibidos', () => {
    const res = validate({
      ...VALID_PAYLOAD,
      message: 'Hola mundo con byte nulo\x00aquí.',
    });
    assert.equal(res.ok, false);
    assert.equal(typeof res.errors.message, 'string');
  });
});

describe('onRequestPost() y onRequest()', () => {
  it('devuelve 503 cuando faltan variables de entorno', async () => {
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    };

    const res = await onRequestPost({
      request: makeJsonRequest(VALID_PAYLOAD),
      env: {},
    });

    assert.equal(res.status, 503);
    assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), {
      ok: false,
      error: 'Formulario no configurado; escribe al correo.',
    });
    assert.equal(fetchCalled, false);
  });

  it('devuelve 422 cuando la validación falla', async () => {
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    };

    const res = await onRequestPost({
      request: makeJsonRequest({ name: 'A', email: 'mal', message: 'corto' }),
      env: VALID_ENV,
    });

    assert.equal(res.status, 422);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const data = await res.json();
    assert.equal(data.ok, false);
    assert.ok(data.errors.name);
    assert.ok(data.errors.email);
    assert.ok(data.errors.message);
    assert.equal(fetchCalled, false);
  });

  it('devuelve 403 si el header Origin no coincide', async () => {
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    };

    const res = await onRequestPost({
      request: makeJsonRequest(VALID_PAYLOAD, {
        origin: 'https://atacante.example',
      }),
      env: VALID_ENV,
    });

    assert.equal(res.status, 403);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal((await res.json()).ok, false);
    assert.equal(fetchCalled, false);
  });

  it('devuelve 413 si el cuerpo supera 10 KB (tamaño real y content-length)', async () => {
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    };

    const bigBody = JSON.stringify({
      ...VALID_PAYLOAD,
      message: 'a'.repeat(11 * 1024),
    });

    const resReal = await onRequestPost({
      request: makeJsonRequest(bigBody),
      env: VALID_ENV,
    });
    assert.equal(resReal.status, 413);

    const resHeader = await onRequestPost({
      request: makeJsonRequest(VALID_PAYLOAD, {
        'content-length': String(11 * 1024),
      }),
      env: VALID_ENV,
    });
    assert.equal(resHeader.status, 413);
    assert.equal(fetchCalled, false);
  });

  it('devuelve 200 y envía a Resend con reply_to y solo texto plano (sin HTML)', async () => {
    const calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 });
    };

    const res = await onRequestPost({
      request: makeJsonRequest(VALID_PAYLOAD),
      env: VALID_ENV,
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { ok: true });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.resend.com/emails');
    assert.equal(calls[0].init.method, 'POST');
    assert.equal(calls[0].init.headers.authorization, 'Bearer re_test_key');

    const sent = JSON.parse(calls[0].init.body);
    assert.equal(sent.from, 'Portafolio <onboarding@resend.dev>');
    assert.equal(sent.to, 'miguel@example.com');
    assert.equal(sent.reply_to, 'ana@example.com');
    assert.equal(sent.subject, 'Portafolio: Ana Gómez');
    assert.equal(typeof sent.text, 'string');
    assert.ok(sent.text.includes('Ana Gómez'));
    assert.ok(sent.text.includes('ana@example.com'));
    assert.ok(sent.text.includes('Quiero conversar sobre un proyecto web.'));
    assert.equal('html' in sent, false);
  });

  it('acepta form-urlencoded y descarta spam con 200 sin llamar a Resend', async () => {
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    };

    const params = new URLSearchParams({
      name: 'Bot',
      email: 'bot@example.com',
      message: 'Mensaje automático suficientemente largo.',
      website: 'https://bot.example',
    });

    const req = new Request(BASE_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://miguel.example',
      },
      body: params.toString(),
    });

    const res = await onRequestPost({ request: req, env: VALID_ENV });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(fetchCalled, false);
  });

  it('devuelve 502 si Resend falla sin filtrar detalles internos', async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: 'secret internal detail' }), {
        status: 500,
      });

    const res = await onRequestPost({
      request: makeJsonRequest(VALID_PAYLOAD),
      env: VALID_ENV,
    });

    assert.equal(res.status, 502);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(JSON.stringify(body).includes('secret internal detail'), false);
  });

  it('devuelve 405 con Allow: POST para otros métodos en onRequest', async () => {
    const req = new Request(BASE_URL, { method: 'GET' });
    const res = await onRequest({ request: req, env: VALID_ENV });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'POST');
    assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });
});
