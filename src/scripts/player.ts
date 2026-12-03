// Video con sonido en <dialog>: cualquier [data-play] lo abre; el src se asigna solo al abrir y se libera al cerrar.
// onOpen/onClose pausan y reanudan el scroll suave mientras el diálogo está abierto.
export function initPlayer(onOpen: () => void, onClose: () => void) {
  const dialog = document.querySelector<HTMLDialogElement>('[data-player]');
  const video = dialog?.querySelector('video');
  if (!dialog || !video) return;
  document.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-play]');
    if (!btn) return;
    video.poster = btn.dataset.poster ?? '';
    video.src = btn.dataset.play!;
    dialog.querySelector('[data-player-title]')!.textContent = btn.dataset.title ?? '';
    onOpen();
    dialog.showModal();
    video.play().catch(() => {});
  });
  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    onClose();
  });
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
}
