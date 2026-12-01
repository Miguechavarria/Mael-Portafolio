const CONTROL_CHARS_RE = /[\x00-\x1F\x7F-\x9F]/;
const MESSAGE_CONTROL_CHARS_RE = /[\x00-\x08\x0B-\x1F\x7F-\x9F]/;
const EMAIL_RE = /^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]{2,}$/;

export function validate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      ok: false,
      errors: { form: 'Los datos del formulario no son válidos.' },
    };
  }

  const errors = {};

  if (data.website !== undefined) {
    if (typeof data.website !== 'string') {
      errors.website = 'El campo no es válido.';
    } else if (data.website.length > 0) {
      return { ok: false, spam: true };
    }
  }

  let name = '';
  if (typeof data.name !== 'string') {
    errors.name = 'El nombre debe ser texto.';
  } else if (CONTROL_CHARS_RE.test(data.name)) {
    errors.name = 'El nombre contiene caracteres no permitidos.';
  } else {
    name = data.name.trim();
    if (name.length < 2) {
      errors.name = 'El nombre debe tener al menos 2 caracteres.';
    } else if (name.length > 80) {
      errors.name = 'El nombre no puede superar 80 caracteres.';
    }
  }

  let email = '';
  if (typeof data.email !== 'string') {
    errors.email = 'El correo debe ser texto.';
  } else if (CONTROL_CHARS_RE.test(data.email)) {
    errors.email = 'El correo contiene caracteres no permitidos.';
  } else {
    email = data.email.trim();
    if (email.length === 0 || email.length > 254 || !EMAIL_RE.test(email)) {
      errors.email = 'Ingresa un correo electrónico válido.';
    }
  }

  let message = '';
  if (typeof data.message !== 'string') {
    errors.message = 'El mensaje debe ser texto.';
  } else {
    // Normalize CRLF from HTML form submissions while rejecting standalone CR and other control chars.
    const normalized = data.message.replace(/\r\n/g, '\n');
    if (MESSAGE_CONTROL_CHARS_RE.test(normalized)) {
      errors.message = 'El mensaje contiene caracteres no permitidos.';
    } else {
      message = normalized.trim();
      if (message.length < 10) {
        errors.message = 'El mensaje debe tener al menos 10 caracteres.';
      } else if (message.length > 4000) {
        errors.message = 'El mensaje no puede superar 4000 caracteres.';
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: { name, email, message },
  };
}
