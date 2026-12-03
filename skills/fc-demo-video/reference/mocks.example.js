// Plantilla de mocks para videos de demo: TODO inventado, sin credenciales ni datos reales.
// Se conecta con page.setRequestInterception; adapta HOSTS, rutas y datos a la app que vas a grabar.
const BASE = 'http://localhost:4173';                 // la app (Vite) en local
const HOSTS = ['localhost:5000', 'localhost:5667'];   // APIs falsas: identidad y el módulo que grabas

// Sesión ya abierta (se siembra desde DENTRO del iframe en la intro; en las escenas, con page.evaluate)
const SESSION = { accessToken: 'demo', expiresAt: Date.now() + 36e5 };
// Usuario NO administrador, nombre genérico: el saludo del home sale «Buenos días, Farmcorp»
const USER = { id: 1, firstName: 'Farmcorp', lastName: null, email: 'demo@example.com', isAdmin: false };
const PERMS = ['modulo.view' /* …las cadenas de permisos que pida la app para mostrar los módulos… */];

// Retiene respuestas para enseñar «Validando…» / «Descargando…» el tiempo justo
const gate = { hold: false, queue: [], release() { this.hold = false; this.queue.splice(0).forEach(f => f()); } };

// Datos inventados con semilla fija (el mismo video siempre sale igual)
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const page = items => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 10, totalPages: 1, hasNext: false });
// Para un mapa de calor «todo verde» al ordenar: un grupo de filas con valores altos y el resto bajos.

async function installMocks(p, log) {
  await p.setRequestInterception(true);
  p.on('request', req => {
    const u = new URL(req.url());
    if (!HOSTS.includes(u.host)) return req.continue();            // la app y sus archivos pasan tal cual
    const cors = { 'access-control-allow-origin': BASE, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: cors });
    const json = body => req.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    const path = u.pathname;
    if (log) console.log('API', req.method(), u.host + path + u.search);
    if (u.host === 'localhost:5000') return json(path.includes('/identity/profile') ? USER : path.includes('/identity/permissions') ? PERMS : []);
    // …una rama por API del módulo; devolver 204 cuando la app espera «sin contenido»…
    const answer = () => json(page([]));
    if (gate.hold) gate.queue.push(answer); else answer();
  });
}
module.exports = { gate, installMocks, SESSION, BASE };
