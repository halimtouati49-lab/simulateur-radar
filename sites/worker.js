/**
 * Worker de publication : application 100 % statique, les fichiers du build
 * Vite sont servis tels quels depuis le binding ASSETS.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // une requête sur un chemin sans extension retombe sur index.html (SPA)
    if (!url.pathname.includes('.') && url.pathname !== '/') {
      const index = new URL('/index.html', url);
      return env.ASSETS.fetch(new Request(index, request));
    }
    return env.ASSETS.fetch(request);
  },
};
