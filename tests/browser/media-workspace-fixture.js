// Match the Worker route: the shell keeps usage links only on /admin/media.
export function serveMediaWorkspace(url, res) {
  if (url.pathname === '/admin/media') url.pathname = '/admin-media.html';
  const session = url.pathname === '/api/auth/session';
  if (!session && url.pathname !== '/api/admin/ui-preferences') return false;
  const data = session
    ? {authenticated:true,user:{id:'media-fixture',role:'admin'}}
    : {ownerUserId:'media-fixture',theme:'light',experience:'advanced',focusModules:['media'],recentRoutes:[],revision:1};
  res.writeHead(200, {'content-type':'application/json'});
  res.end(JSON.stringify({ok:true,data}));
  return true;
}
