// Se carga bloqueante en <head> para aplicar el tema elegido antes del primer pintado (sin script inline, por la CSP).
try { if (localStorage.getItem('theme') === 'dark') document.documentElement.classList.add('dark'); } catch {}
