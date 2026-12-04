const panel = document.querySelector('.pass-twitch-stage');
if (panel && location.protocol === 'https:') {
  const button = panel.querySelector('[data-load-twitch]');
  const frames = panel.querySelector('.pass-twitch-frames');
  const available = () => panel.clientWidth >= 436;
  function fit() {
    button.hidden = !available();
    if (button.hidden && !frames.hidden) {
      frames.replaceChildren();
      frames.hidden = true;
      button.setAttribute('aria-expanded','false');
      button.textContent = 'Lejátszó és chat betöltése';
    }
  }
  const parent = location.hostname;
  const frame = (site, query, title) => {
    const url = new URL(site);
    url.search = new URLSearchParams({parent, ...query});
    const element = document.createElement('iframe');
    element.src = url.href;
    element.title = title;
    element.referrerPolicy = 'strict-origin-when-cross-origin';
    return element;
  };
  button.addEventListener('click', () => {
    if (!available()) return;
    if (!frames.hidden) {
      frames.replaceChildren();
      frames.hidden = true;
      button.setAttribute('aria-expanded','false');
      button.textContent = 'Lejátszó és chat betöltése';
      return;
    }
    const player = frame('https://player.twitch.tv/', {channel:'sanci9517', autoplay:'false'}, 'SANCI élő Twitch-adás');
    player.allowFullscreen = true;
    const chat = frame('https://www.twitch.tv/embed/sanci9517/chat', {darkpopout:''}, 'SANCI Twitch-chat');
    frames.append(player, chat);
    frames.hidden = false;
    button.setAttribute('aria-expanded','true');
    button.textContent = 'Lejátszó és chat bezárása';
  });
  const observer = new ResizeObserver(fit);
  observer.observe(panel);
  fit();
}
