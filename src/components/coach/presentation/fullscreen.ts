/**
 * Tela cheia do navegador. Sem suporte (ou negada), a apresentação segue
 * ocupando a janela inteira. Pede-se no próprio clique: fora dele o navegador recusa.
 */
export function enterPresentationFullscreen() {
  const request = document.documentElement.requestFullscreen?.bind(document.documentElement);
  if (request && !document.fullscreenElement) void Promise.resolve(request()).catch(() => undefined);
}

export function exitPresentationFullscreen() {
  if (document.fullscreenElement) void Promise.resolve(document.exitFullscreen?.()).catch(() => undefined);
}

export function togglePresentationFullscreen() {
  if (document.fullscreenElement) exitPresentationFullscreen();
  else enterPresentationFullscreen();
}
