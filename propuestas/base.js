// Datos compartidos por las cinco propuestas. Todas las personas son inventadas.
const TEMAS = [
  { id:'inversion', n:'Inversión', hace:'invierte', algo:'inversión', haces:'invertís' },
  { id:'clientes', n:'Clientes', hace:'presenta clientes', algo:'clientes', haces:'presentás clientes' },
  { id:'socios', n:'Socios', hace:'se asocia', algo:'un socio o una socia', haces:'te asociás' },
  { id:'equipo', n:'Equipo', hace:'se suma a un equipo', algo:'gente para el equipo', haces:'te sumás a un equipo' },
  { id:'producto', n:'Producto', hace:'construye producto', algo:'quien construya', haces:'construís producto' },
  { id:'consejo', n:'Consejo', hace:'da una mano', algo:'consejo', haces:'das una mano' },
];
const T = Object.fromEntries(TEMAS.map(t => [t.id, t]));
const DIAS = [[6,'Miércoles'],[7,'Jueves'],[8,'Viernes'],[9,'Sábado'],[10,'Domingo'],[11,'Lunes'],[12,'Martes']].map(([n,d]) => ({ n, d }));
const YO = { busco:['inversion','equipo'], ofrezco:['producto','consejo'], dias:[9,10,11] };
const escritas = [
  ['Agustina Ferro','Invierto en etapas tempranas, sobre todo software para industrias aburridas.','producto,socios','inversion,consejo','7,8,9,10,11'],
  ['Rodrigo Paz','Software para depósitos en Uruguay y Paraguay.','inversion,clientes','producto','9,10,11,12'],
  ['María José Luna','Diseño productos financieros. Dejé mi trabajo en noviembre.','socios,producto','equipo','6,7,8,9'],
  ['Ignacio Roca','Abogado de startups: sociedades, rondas y contratos.','clientes','consejo','10,11,12'],
  ['Tomás Arbol','Llevé una marca de cero a tres países.','consejo,equipo','clientes','8,9,10,11'],
  ['Lucía Marea','Hacemos agentes de IA para clínicas.','equipo,inversion','producto,socios','6,7,8,9,10,11,12'],
  ['Federico Campo','Tengo tres restaurantes y quiero abrir el cuarto en Brasil.','producto,consejo','clientes,inversion','9,10,11'],
  ['Valentina Sur','Fondo familiar de Montevideo. Miramos agro y energía.','consejo,socios','inversion','9,10,11,12'],
  ['Joaquín Puerto','Ingeniero de datos. Busco un proyecto para meterme de lleno.','consejo','equipo,producto','8,9,10'],
  ['Carla Norte','Vendí mi empresa de logística en 2025.','socios','consejo,inversion','10,11'],
];
const NOM = 'Ana Bruno Clara Diego Elena Franco Gala Hugo Inés Juan Kiara Leo Mora Nico Olga Pedro Renata Simón Tania Ulises Vera Walter Ximena Yago Zoe'.split(' ');
const APE = 'Arroyo Barco Cerro Duna Estero Faro Grillo Huerta Isla Jardín Lago Molino Nube Olmo Prado Quinta Río Sauce Trigo Valle'.split(' ');
let sem = 27; const az = n => (sem = (sem * 48271) % 2147483647) % n;
const GENTE = [...escritas.map(([nombre,hace,b,o,d]) => ({ nombre, hace, busco:b.split(','), ofrezco:o.split(','), dias:d.split(',').map(Number) }))];
const HACE = { inversion:'Invierto en compañías chicas de la región.', clientes:'Conozco a los que compran software en el retail.', socios:'Tengo una idea avanzada y me falta la otra mitad.', equipo:'Vengo de cinco años en una fintech.', producto:'Armo productos de punta a punta.', consejo:'Fundé dos empresas y cerré una.' };
while (GENTE.length < 84) {
  const o = TEMAS[[0,1,1,2,3,3,3,4,4,4,4,5,5][az(13)]].id; let b = TEMAS[az(6)].id; if (b === o) b = TEMAS[(TEMAS.findIndex(t => t.id === o) + 1 + az(4)) % 6].id;
  const de = 6 + az(4), nombre = NOM[(GENTE.length * 7) % 25] + ' ' + APE[(GENTE.length * 3 + az(3)) % 20];
  GENTE.push({ nombre, hace: HACE[o], busco:[b], ofrezco:[o], dias: DIAS.map(d => d.n).filter(n => n >= de && n <= de + 2 + az(3)) });
}
GENTE.forEach((p, i) => { p.id = i; p.pila = p.nombre.startsWith('María José') ? 'María José' : p.nombre.split(' ')[0]; p.ini = p.nombre.split(' ')[0][0] + p.nombre.split(' ').at(-1)[0]; });
const cruce = (p, yo = YO) => { const s = yo.busco.filter(t => p.ofrezco.includes(t)), l = yo.ofrezco.filter(t => p.busco.includes(t)), d = p.dias.filter(x => yo.dias.includes(x)); return { s, l, d, pts: s.length * 2 + l.length + (s.length && l.length ? 3 : 0) }; };
const orden = (g = GENTE, yo = YO) => [...g].sort((a, b) => cruce(b, yo).pts - cruce(a, yo).pts || a.id - b.id);
const lista = a => new Intl.ListFormat('es').format(a.map(String));
const May = s => s[0].toUpperCase() + s.slice(1);
const razones = (p, yo = YO) => { const c = cruce(p, yo), r = []; if (c.s.length) r.push(`${May(lista(c.s.map(t => T[t].hace)))}, y vos buscás ${lista(c.s.map(t => T[t].algo))}.`); if (c.l.length) r.push(`Busca ${lista(c.l.map(t => T[t].algo))}, y vos ${lista(c.l.map(t => T[t].haces))}.`); return r; };
const cuantos = (t, lado) => GENTE.filter(p => p[lado].includes(t)).length;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const ancho = () => matchMedia('(min-width: 52rem)').matches;
const HORAS = Array.from({ length: 24 }, (_, i) => `${String(9 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

// Paleta: la elige la página que compara.
const PALETAS = ['cruce', 'pt', 'maiz'];
const pintar = p => { document.documentElement.dataset.pal = p; };
pintar(PALETAS.includes(new URLSearchParams(location.search).get('pal')) ? new URLSearchParams(location.search).get('pal') : 'cruce');
addEventListener('message', e => { if (PALETAS.includes(e.data?.pal)) pintar(e.data.pal); });
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (!/^[1-5c]$/.test(k) || e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName)) return; if (parent !== window) parent.postMessage({ tecla: k }, '*'); else if (k === 'c') pintar(PALETAS[(PALETAS.indexOf(document.documentElement.dataset.pal) + 1) % 3]); });

// Rutas con #: '' es la portada, 'p/3' una persona.
function rutas(pantallas) {
  const app = document.getElementById('app');
  const ver = () => { const [r, x] = location.hash.slice(1).split('/'); const f = pantallas[r] ?? pantallas['']; app.innerHTML = ''; f(app, x); scrollTo(0, 0); };
  addEventListener('hashchange', ver); let a = ancho(); addEventListener('resize', () => { if (ancho() !== a) { a = ancho(); ver(); } }); ver();
}
