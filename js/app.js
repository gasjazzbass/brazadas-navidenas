'use strict';

/* ============================================================
   CONFIGURACIÓN
   CSV_URL es el CSV público de la pestaña Datos_landing
   (Archivo → Compartir → Publicar en la web → CSV).
   No es una clave: cualquiera puede leerlo.

   Un solo CSV, sin &range=: las dos tablas se detectan por el
   encabezado. El detalle está en el README.

   Los números de muestra se ven solo con ?demo=1.

   META_METROS: meta opcional, en metros, para la pileta.
   null compara contra la sede que va primera.
   Ejemplo: const META_METROS = 20000;
   ============================================================ */
const CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vSygG7g9wElRQiVBMa8GdCB8EJOdTl5j8Bsb69cTkGcV8bo1GvRBAWbKGLGHfSBBrnO_4i3QmA9xrea/pub?gid=1086998956&single=true&output=csv";
const META_METROS = null;
const REFRESH_MS = 2 * 60 * 1000;
const ZONA_CORDOBA = 'America/Argentina/Cordoba';

const CLAVE_CACHE = 'brazadas-solidarias-2026';

const SEDES = [
  { id: 'arguello', nombre: 'Argüello' },
  { id: 'cerro', nombre: 'Cerro' },
  { id: 'dean-funes', nombre: 'Deán Funes' },
  { id: 'ruta-20', nombre: 'Ruta 20' },
];

const DIAS_EVENTO = [
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
  '2026-12-18',
  '2026-12-19',
];

const NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/* DATOS DE EJEMPLO — no son el evento real.
   Misma historia que ejemplo/datos_landing.csv, con números pelados. */
const CSV_EJEMPLO = [
  'Sede,Metros_acumulados,Participantes,Promedio_por_participante,Ultima_actualizacion',
  'Argüello,12000,48,250,2026-12-16 19:30',
  'Cerro,9000,36,250,2026-12-16 19:30',
  'Deán Funes,10800,40,270,2026-12-16 19:30',
  'Ruta 20,8400,30,280,2026-12-16 19:30',
  'Total general,40200,154,261,2026-12-16 19:30',
  '',
  'Fecha,Sede,Metros_dia,Metros_acumulado',
  '2026-12-14,Argüello,4000,4000',
  '2026-12-14,Cerro,2800,2800',
  '2026-12-14,Deán Funes,3600,3600',
  '2026-12-14,Ruta 20,2600,2600',
  '2026-12-15,Argüello,3500,7500',
  '2026-12-15,Cerro,3000,5800',
  '2026-12-15,Deán Funes,4200,7800',
  '2026-12-15,Ruta 20,2900,5500',
  '2026-12-16,Argüello,4500,12000',
  '2026-12-16,Cerro,3200,9000',
  '2026-12-16,Deán Funes,3000,10800',
  '2026-12-16,Ruta 20,2900,8400',
  '2026-12-17,Argüello,,',
  '2026-12-17,Cerro,,',
  '2026-12-17,Deán Funes,,',
  '2026-12-17,Ruta 20,,',
  '2026-12-18,Argüello,,',
  '2026-12-18,Cerro,,',
  '2026-12-18,Deán Funes,,',
  '2026-12-18,Ruta 20,,',
  '2026-12-19,Argüello,,',
  '2026-12-19,Cerro,,',
  '2026-12-19,Deán Funes,,',
  '2026-12-19,Ruta 20,,',
].join('\n');

const estado = {
  modelo: null,
  firma: '',
  error: false,
};

let enCurso = false;
let ultimoIntento = 0;

function normalizar(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function idSede(valor) {
  const n = normalizar(valor);
  if (!n) return null;
  if (n === 'total' || n.startsWith('total_')) return 'total';
  const alias = {
    arguello: 'arguello',
    cerro: 'cerro',
    dean_funes: 'dean-funes',
    deanfunes: 'dean-funes',
    ruta_20: 'ruta-20',
    ruta20: 'ruta-20',
  };
  if (alias[n]) return alias[n];
  if (n.includes('arguello')) return 'arguello';
  if (n.includes('dean') && n.includes('funes')) return 'dean-funes';
  if (n.includes('ruta') && n.includes('20')) return 'ruta-20';
  if (n.startsWith('cerro')) return 'cerro';
  return null;
}

/* Miles con punto y decimal con coma: 12.000 / 261,4 / 1.234,5.
   Si aparecen los dos, el último es el decimal.
   Un punto y exactamente 3 dígitos cuenta como miles (4.200 → 4200),
   salvo 0.500, que es decimal. Un punto con 1 o 2 dígitos es decimal (12.5). */
function parsearNumero(valor) {
  if (valor == null) return null;
  let s = String(valor).trim();
  if (!s) return null;
  const bajo = s.toLowerCase();
  if (bajo === '-' || bajo === '—' || bajo === '–' || bajo === 's/d' || bajo === 'n/a' || bajo === 'sd') {
    return null;
  }
  s = s.replace(/[\s\u00a0\u202f]/g, '');
  s = s.replace(/metros?$/i, '');
  s = s.replace(/m$/i, '');
  s = s.replace(/[^\d,.\-]/g, '');
  if (!s || s === '-' || s === ',' || s === '.') return null;
  if (s.indexOf('-') > 0 || s.startsWith('-')) return null;

  const tieneComa = s.includes(',');
  const tienePunto = s.includes('.');
  let normal = s;

  if (tieneComa && tienePunto) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) normal = s.replace(/\./g, '').replace(',', '.');
    else normal = s.replace(/,/g, '');
  } else if (tieneComa) {
    const partes = s.split(',');
    if (partes.length > 2 && partes.slice(1).every((p) => p.length === 3)) normal = partes.join('');
    else if (partes.length === 2) normal = `${partes[0]}.${partes[1]}`;
    else return null;
  } else if (tienePunto) {
    const partes = s.split('.');
    if (partes.length > 2 && partes.slice(1).every((p) => p.length === 3)) normal = partes.join('');
    else if (partes.length === 2 && partes[1].length === 3 && partes[0] !== '0') normal = partes.join('');
    else if (partes.length === 2) normal = s;
    else return null;
  }

  if (/^\d+\.$/.test(normal)) normal = normal.slice(0, -1);
  if (!/^\d+(\.\d+)?$/.test(normal)) return null;
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

function parsearFecha(valor) {
  const s = String(valor ?? '').trim();
  if (!s) return null;
  let iso = null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) iso = `${m[1]}-${m[2]}-${m[3]}`;
  if (!iso) {
    m = s.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})/);
    if (m) iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  if (!iso && /^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n >= 20000 && n <= 80000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
      const y = dt.getUTCFullYear();
      const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      iso = `${y}-${mo}-${d}`;
    }
  }
  if (!iso || !fechaValida(iso)) return null;
  return iso;
}

function fechaValida(iso) {
  const partes = iso.split('-').map(Number);
  const dt = new Date(partes[0], partes[1] - 1, partes[2]);
  return dt.getFullYear() === partes[0] && dt.getMonth() === partes[1] - 1 && dt.getDate() === partes[2];
}

function parsearCsv(texto) {
  let src = String(texto ?? '');
  if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
  const filas = [];
  let fila = [];
  let celda = '';
  let entreComillas = false;

  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (entreComillas) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          celda += '"';
          i += 1;
        } else {
          entreComillas = false;
        }
      } else if (c !== '\r') {
        celda += c;
      }
    } else if (c === '"') {
      entreComillas = true;
    } else if (c === ',') {
      fila.push(celda);
      celda = '';
    } else if (c === '\n') {
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = '';
    } else if (c !== '\r') {
      celda += c;
    }
  }

  if (celda.length || fila.length) {
    fila.push(celda);
    filas.push(fila);
  }
  return filas;
}

function indiceColumna(norms, nombres) {
  for (let i = 0; i < nombres.length; i += 1) {
    const pos = norms.indexOf(nombres[i]);
    if (pos !== -1) return pos;
  }
  return -1;
}

function detectarEncabezado(fila) {
  const norms = fila.map(normalizar);
  const sede = indiceColumna(norms, ['sede']);
  const fecha = indiceColumna(norms, ['fecha']);
  const metrosDia = indiceColumna(norms, ['metros_dia', 'metros_del_dia']);
  if (fecha !== -1 && sede !== -1 && metrosDia !== -1) {
    return {
      tipo: 'diario',
      cols: {
        fecha,
        sede,
        dia: metrosDia,
        acum: indiceColumna(norms, ['metros_acumulado', 'metros_acumulados']),
      },
    };
  }
  const metros = indiceColumna(norms, ['metros_acumulados', 'metros_acumulado']);
  const participantes = indiceColumna(norms, ['participantes']);
  if (sede !== -1 && metros !== -1 && participantes !== -1) {
    return {
      tipo: 'resumen',
      cols: {
        sede,
        metros,
        participantes,
        promedio: indiceColumna(norms, ['promedio_por_participante', 'promedio']),
        actualizacion: indiceColumna(norms, ['ultima_actualizacion']),
      },
    };
  }
  return null;
}

function esFilaVacia(fila) {
  return fila.every((c) => String(c).trim() === '');
}

function celdaEn(fila, idx) {
  if (idx == null || idx < 0) return '';
  return String(fila[idx] ?? '').trim();
}

function ultimoAcumulado(diario, id) {
  const fechas = Object.keys(diario).sort();
  let ultimo = null;
  let suma = 0;
  let huboDia = false;
  for (let i = 0; i < fechas.length; i += 1) {
    const celda = diario[fechas[i]] && diario[fechas[i]][id];
    if (!celda) continue;
    if (celda.acum != null) ultimo = celda.acum;
    if (celda.dia != null) {
      suma += celda.dia;
      huboDia = true;
    }
  }
  if (ultimo != null) return ultimo;
  if (huboDia) return suma;
  return null;
}

function interpretar(texto) {
  const filas = parsearCsv(texto);
  let modo = null;
  let cols = null;
  let encontradoResumen = false;
  let encontradoDiario = false;
  let cuentaResumen = 0;
  let cuentaDiario = 0;
  const resumen = {};
  const diario = {};

  for (let i = 0; i < filas.length; i += 1) {
    const fila = filas[i];
    if (esFilaVacia(fila)) continue;
    const enc = detectarEncabezado(fila);
    if (enc) {
      modo = enc.tipo;
      cols = enc.cols;
      if (enc.tipo === 'resumen') encontradoResumen = true;
      if (enc.tipo === 'diario') encontradoDiario = true;
      continue;
    }
    if (modo === 'resumen' && cuentaResumen < 50) {
      cuentaResumen += 1;
      const id = idSede(celdaEn(fila, cols.sede));
      if (!id) continue;
      resumen[id] = {
        metros: parsearNumero(celdaEn(fila, cols.metros)),
        participantes: parsearNumero(celdaEn(fila, cols.participantes)),
        promedio: cols.promedio >= 0 ? parsearNumero(celdaEn(fila, cols.promedio)) : null,
        actualizacion: cols.actualizacion >= 0 ? celdaEn(fila, cols.actualizacion) : '',
      };
    } else if (modo === 'diario' && cuentaDiario < 500) {
      cuentaDiario += 1;
      const fecha = parsearFecha(celdaEn(fila, cols.fecha));
      const id = idSede(celdaEn(fila, cols.sede));
      if (!fecha || !id || id === 'total') continue;
      if (!diario[fecha]) diario[fecha] = {};
      diario[fecha][id] = {
        dia: parsearNumero(celdaEn(fila, cols.dia)),
        acum: cols.acum >= 0 ? parsearNumero(celdaEn(fila, cols.acum)) : null,
      };
    }
  }

  if (!encontradoResumen && !encontradoDiario) return { ok: false };

  const sedes = SEDES.map((sede) => {
    const fila = resumen[sede.id] || {};
    let metros = fila.metros != null ? fila.metros : null;
    if (metros == null && !resumen[sede.id]) metros = ultimoAcumulado(diario, sede.id);
    else if (metros == null && resumen[sede.id] && fila.metros == null) {
      const derivado = ultimoAcumulado(diario, sede.id);
      if (derivado != null) metros = derivado;
    }
    const participantes = fila.participantes != null ? fila.participantes : null;
    let promedio = fila.promedio != null ? fila.promedio : null;
    if (promedio == null && metros != null && participantes > 0) promedio = metros / participantes;
    return {
      id: sede.id,
      nombre: sede.nombre,
      metros,
      participantes,
      promedio,
    };
  });

  const filaTotal = resumen.total || {};
  const hayMetros = sedes.some((s) => s.metros != null);
  const hayPart = sedes.some((s) => s.participantes != null);
  const metrosTotal = filaTotal.metros != null
    ? filaTotal.metros
    : (hayMetros ? sedes.reduce((acc, s) => acc + (s.metros || 0), 0) : null);
  const participantesTotal = filaTotal.participantes != null
    ? filaTotal.participantes
    : (hayPart ? sedes.reduce((acc, s) => acc + (s.participantes || 0), 0) : null);
  let promedioTotal = filaTotal.promedio != null ? filaTotal.promedio : null;
  if (promedioTotal == null && metrosTotal != null && participantesTotal > 0) {
    promedioTotal = metrosTotal / participantesTotal;
  }

  let actualizacion = filaTotal.actualizacion || '';
  if (!actualizacion) {
    for (let i = 0; i < SEDES.length; i += 1) {
      const fila = resumen[SEDES[i].id];
      if (fila && fila.actualizacion) {
        actualizacion = fila.actualizacion;
        break;
      }
    }
  }

  const fechas = new Set(DIAS_EVENTO);
  Object.keys(diario).forEach((fecha) => fechas.add(fecha));
  const dias = Array.from(fechas).sort().map((fecha) => ({
    fecha,
    porSede: Object.fromEntries(SEDES.map((sede) => {
      const celda = (diario[fecha] && diario[fecha][sede.id]) || { dia: null, acum: null };
      return [sede.id, {
        dia: celda.dia != null ? celda.dia : null,
        acum: celda.acum != null ? celda.acum : null,
      }];
    })),
  }));

  return {
    ok: true,
    actualizacion: actualizacion || null,
    total: {
      metros: metrosTotal,
      participantes: participantesTotal,
      promedio: promedioTotal,
    },
    sedes,
    dias,
  };
}

function formatearMetros(n) {
  if (n == null || Number.isNaN(n)) return '—';
  const redondo = Math.abs(n - Math.round(n)) < 0.05;
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: redondo ? 0 : 1,
  }).format(redondo ? Math.round(n) : n);
}

function formatearEntero(n) {
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(Math.round(n));
}

function formatearHora(fecha) {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return '';
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: ZONA_CORDOBA,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(fecha);
}

function formatearLectura(fecha) {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return '';
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: ZONA_CORDOBA,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(fecha);
}

function formatearMomento(valor) {
  if (valor == null || String(valor).trim() === '') return null;
  const s = String(valor).trim();
  let y;
  let mo;
  let d;
  let hh;
  let mm;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) {
    y = Number(m[1]);
    mo = Number(m[2]);
    d = Number(m[3]);
    hh = m[4];
    mm = m[5];
  } else {
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (m) {
      d = Number(m[1]);
      mo = Number(m[2]);
      y = Number(m[3]);
      hh = m[4];
      mm = m[5];
    } else if (/^\d+(\.\d+)?$/.test(s)) {
      const n = Number(s);
      if (n > 20000 && n < 80000) {
        const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
        y = dt.getUTCFullYear();
        mo = dt.getUTCMonth() + 1;
        d = dt.getUTCDate();
        const frac = n - Math.floor(n);
        if (frac > 0.0001) {
          const minutos = Math.round(frac * 24 * 60);
          hh = String(Math.floor(minutos / 60));
          mm = String(minutos % 60);
        }
      }
    }
  }
  if (!y || !fechaValida(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`)) return s;
  const fechaTxt = new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, mo - 1, d));
  if (hh != null && mm != null) {
    return `${fechaTxt}, ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  return fechaTxt;
}

function fechaHoyCordoba(ahora) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_CORDOBA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora || new Date());
}

/* Un día se muestra como sin carga si todavía no llegó (hora de Córdoba),
   si ninguna sede tiene metros, o si es un día pasado y las cuatro están en 0. */
function diaSinCarga(fecha, valores, hoy) {
  const referencia = hoy || fechaHoyCordoba();
  const hayMetros = valores.some((valor) => valor != null && valor > 0);
  if (hayMetros) return false;
  if (fecha > referencia) return true;
  if (valores.every((valor) => valor == null)) return true;
  if (fecha < referencia && valores.length > 0 && valores.every((valor) => valor === 0)) return true;
  return false;
}

function promedioParaMostrar(promedio, participantes) {
  if (participantes == null || participantes <= 0) return null;
  return promedio;
}

function etiquetaDia(iso) {
  const partes = iso.split('-').map(Number);
  const dt = new Date(partes[0], partes[1] - 1, partes[2]);
  const nombre = NOMBRES_DIA[dt.getDay()] || '';
  const cap = nombre.charAt(0).toUpperCase() + nombre.slice(1);
  return `${cap} ${partes[2]}/${String(partes[1]).padStart(2, '0')}`;
}

function conCacheBust(url) {
  const sep = String(url).includes('?') ? '&' : '?';
  return `${url}${sep}t=${Date.now()}`;
}

function esDemo() {
  try {
    return new URLSearchParams(location.search).get('demo') === '1';
  } catch (e) {
    return false;
  }
}

function firmar(modelo) {
  return JSON.stringify({
    actualizacion: modelo.actualizacion,
    total: modelo.total,
    sedes: modelo.sedes.map((s) => [s.id, s.metros, s.participantes, s.promedio]),
    dias: modelo.dias.map((dia) => [
      dia.fecha,
      SEDES.map((s) => [dia.porSede[s.id].dia, dia.porSede[s.id].acum]),
    ]),
  });
}

function referenciaPileta(modelo) {
  if (typeof META_METROS === 'number' && META_METROS > 0) {
    return { tipo: 'meta', metros: META_METROS };
  }
  const maximo = Math.max(0, ...modelo.sedes.map((s) => s.metros || 0));
  return { tipo: 'lider', metros: maximo };
}

function textoPileta(ref) {
  const base = 'Vista desde arriba, un carril por sede.';
  if (ref.tipo === 'meta') {
    return `${base} Cada nadador avanza según los metros acumulados de su sede, en relación con la meta de ${formatearMetros(ref.metros)} m.`;
  }
  if (!ref.metros) {
    return `${base} Los nadadores esperan en la largada.`;
  }
  return `${base} Cada nadador avanza según los metros acumulados de su sede, en relación con la sede que va primera.`;
}

function etiquetaFin(ref) {
  if (ref.tipo === 'meta') return `Meta ${formatearMetros(ref.metros)} m`;
  if (!ref.metros) return 'En la largada';
  return `Primera: ${formatearMetros(ref.metros)} m`;
}

function maximoDiario(modelo, hoy) {
  const referencia = hoy || fechaHoyCordoba();
  let maximo = 0;
  modelo.dias.forEach((dia) => {
    const valores = SEDES.map((sede) => dia.porSede[sede.id].dia);
    if (diaSinCarga(dia.fecha, valores, referencia)) return;
    valores.forEach((valor) => {
      if (valor != null && valor > maximo) maximo = valor;
    });
  });
  return maximo;
}

function maximoAcumulado(modelo) {
  let maximo = 0;
  modelo.sedes.forEach((sede) => {
    if (sede.metros != null && sede.metros > maximo) maximo = sede.metros;
  });
  return maximo;
}

function reduceMovimiento() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function el(tag, clase, texto) {
  const nodo = document.createElement(tag);
  if (clase) nodo.className = clase;
  if (texto != null) nodo.textContent = texto;
  return nodo;
}

function marca(id) {
  const nodo = el('span', `marca marca-${id}`);
  nodo.setAttribute('aria-hidden', 'true');
  return nodo;
}

function setTexto(id, texto) {
  const nodo = document.getElementById(id);
  if (!nodo || nodo.textContent === texto) return;
  nodo.textContent = texto;
}

function leerCache() {
  try {
    const crudo = localStorage.getItem(CLAVE_CACHE);
    if (!crudo) return null;
    const dato = JSON.parse(crudo);
    if (!dato || dato.v !== 1 || !dato.datos || !Array.isArray(dato.datos.sedes)) return null;
    return dato;
  } catch (e) {
    return null;
  }
}

function guardarCache(modelo) {
  try {
    localStorage.setItem(CLAVE_CACHE, JSON.stringify({
      v: 1,
      guardado: new Date().toISOString(),
      datos: modelo,
    }));
  } catch (e) {
    /* el navegador puede bloquear el almacenamiento */
  }
}

function pintarAvisos(meta) {
  const avisoEjemplo = document.getElementById('aviso-ejemplo');
  const avisoError = document.getElementById('aviso-error');
  avisoEjemplo.hidden = meta.fuente !== 'ejemplo';
  if (meta.error && meta.fuente !== 'cache') {
    avisoError.hidden = false;
    setTexto('aviso-error', 'No se pudo leer el CSV.');
  } else if (meta.error) {
    avisoError.hidden = false;
    setTexto('aviso-error', 'No se pudo actualizar. Seguimos con los últimos datos guardados.');
  } else {
    avisoError.hidden = true;
    setTexto('aviso-error', '');
  }
}

function pintarLineas(modelo, meta) {
  const hoja = formatearMomento(modelo.actualizacion);
  const lectura = meta.consultado ? formatearLectura(meta.consultado) : '';
  let principal = '';
  if (meta.fuente === 'ejemplo') {
    principal = hoja ? `Actualización de muestra: ${hoja}.` : 'Actualización de muestra.';
  } else if (hoja) {
    principal = `Última actualización: ${hoja}.`;
  } else if (lectura) {
    principal = `Última actualización: ${lectura}.`;
  } else if (meta.fuente === 'cache') {
    principal = 'Datos guardados en este dispositivo.';
  } else {
    principal = 'Datos cargados.';
  }
  setTexto('linea-actualizacion', principal);

  let consulta = '';
  if (meta.precarga) consulta = 'Actualizando…';
  else if (hoja && meta.fuente === 'remoto' && meta.consultado) consulta = `Consultado a las ${formatearHora(meta.consultado)}.`;
  else if (hoja && meta.fuente === 'cache' && meta.consultado) consulta = `Guardado en este dispositivo a las ${formatearHora(meta.consultado)}.`;
  setTexto('linea-consulta', consulta);

  const largada = document.getElementById('mensaje-largada');
  if (largada) largada.hidden = modelo.total.metros !== 0;
}

function anunciar(modelo, meta, cambio, errorCambio) {
  if (!cambio && !errorCambio) return;
  const partes = [];
  if (meta.error && meta.fuente !== 'cache') partes.push('No se pudo leer el CSV.');
  else if (meta.error) partes.push('No se pudo actualizar. Seguimos con los últimos datos guardados.');
  else if (meta.fuente === 'ejemplo') partes.push('Datos de ejemplo.');
  if (modelo.total.metros === 0) partes.push('Arrancamos el lunes 14 de diciembre.');
  partes.push(modelo.total.metros == null
    ? 'Sin metros cargados.'
    : `Total general: ${formatearMetros(modelo.total.metros)} metros.`);
  setTexto('anuncio', partes.join(' '));
}

function pintarResumen(modelo) {
  const total = document.getElementById('tarjeta-total');
  total.replaceChildren();
  total.append(el('p', 'kicker', 'Total general'));
  const cifra = el('p', 'cifra');
  cifra.append(el('span', 'numero', modelo.total.metros == null ? 'Sin datos' : formatearMetros(modelo.total.metros)));
  if (modelo.total.metros != null) cifra.append(el('span', 'unidad', 'metros'));
  total.append(cifra);

  const sub = el('ul', 'subcifras');
  const part = el('li');
  part.append(el('span', 'subnum', modelo.total.participantes == null ? '—' : formatearEntero(modelo.total.participantes)));
  part.append(document.createTextNode(' participantes'));
  sub.append(part);
  const promTotal = promedioParaMostrar(modelo.total.promedio, modelo.total.participantes);
  if (promTotal != null) {
    const prom = el('li');
    prom.append(el('span', 'subnum', formatearMetros(promTotal)));
    prom.append(document.createTextNode(' m de promedio por participante'));
    sub.append(prom);
  }
  total.append(sub);

  const grilla = document.getElementById('grilla-sedes');
  grilla.replaceChildren();
  modelo.sedes.forEach((sede) => {
    const card = el('article', 'tarjeta-sede');
    card.dataset.sede = sede.id;
    const titulo = el('h3', 'nombre-sede');
    titulo.append(marca(sede.id), document.createTextNode(sede.nombre));
    const cifraSede = el('p', 'cifra-sede');
    cifraSede.append(el('span', 'numero', sede.metros == null ? '—' : formatearMetros(sede.metros)));
    if (sede.metros != null) cifraSede.append(el('span', 'unidad', 'm'));
    const detalle = el('p', 'detalle-sede');
    const textoPart = sede.participantes == null
      ? 'Sin datos de participantes'
      : `${formatearEntero(sede.participantes)} participantes`;
    const promSede = promedioParaMostrar(sede.promedio, sede.participantes);
    detalle.textContent = promSede == null ? textoPart : `${textoPart} · promedio ${formatearMetros(promSede)} m`;
    card.append(titulo, cifraSede, detalle);
    grilla.append(card);
  });
}

function filaBarra(sede, valor, maximo, etiquetaVacio) {
  const item = el('li', 'fila-barra');
  const top = el('div', 'fila-barra-top');
  const nombre = el('span', 'nombre-barra');
  nombre.append(marca(sede.id), document.createTextNode(sede.nombre));
  const texto = valor == null ? etiquetaVacio : `${formatearMetros(valor)} m`;
  top.append(nombre, el('span', 'valor-barra', texto));
  const pista = el('div', 'pista');
  pista.setAttribute('aria-hidden', 'true');
  const relleno = el('div', 'relleno');
  relleno.dataset.sede = sede.id;
  const pct = valor == null || valor <= 0 || !maximo ? 0 : Math.max(0, (valor / maximo) * 100);
  relleno.dataset.ancho = `${pct}%`;
  relleno.style.width = '0%';
  pista.append(relleno);
  item.append(top, pista);
  return item;
}

function pintarBarras(modelo) {
  const lista = document.getElementById('barras-total');
  lista.replaceChildren();
  const maximo = maximoAcumulado(modelo);
  modelo.sedes.forEach((sede) => {
    lista.append(filaBarra(sede, sede.metros, maximo, 'Sin datos'));
  });
}

function pintarDias(contenedor, modelo) {
  if (!contenedor) return;
  const hoy = fechaHoyCordoba();
  contenedor.replaceChildren();
  const maximo = maximoDiario(modelo, hoy);
  const grilla = el('div', 'grilla-dias');
  modelo.dias.forEach((dia) => {
    const valores = SEDES.map((sede) => dia.porSede[sede.id].dia);
    const vacio = diaSinCarga(dia.fecha, valores, hoy);
    const visibles = vacio ? valores.map(() => null) : valores;
    const hayNumero = visibles.some((valor) => valor != null);
    const card = el('article', hayNumero ? 'tarjeta-dia' : 'tarjeta-dia dia-vacio');
    const cabeza = el('div', 'dia-encabezado');
    cabeza.append(el('h3', 'dia-titulo', etiquetaDia(dia.fecha)));
    const suma = visibles.reduce((acc, valor) => acc + (valor || 0), 0);
    cabeza.append(el('p', 'dia-suma', hayNumero ? `${formatearMetros(suma)} m` : 'Sin carga'));
    const lista = el('ul', 'barras barras-dia');
    SEDES.forEach((sede, indice) => {
      lista.append(filaBarra(sede, visibles[indice], maximo, 'Sin carga'));
    });
    card.append(cabeza, lista);
    grilla.append(card);
  });
  contenedor.append(grilla);
}

function animarRellenos(raiz) {
  const barras = raiz.querySelectorAll('.relleno');
  const reducir = reduceMovimiento();
  barras.forEach((barra) => {
    barra.style.width = '0%';
  });
  const aplicar = () => {
    barras.forEach((barra) => {
      barra.style.width = barra.dataset.ancho || '0%';
    });
  };
  if (reducir) aplicar();
  else requestAnimationFrame(() => requestAnimationFrame(aplicar));
}

function pintarPileta(modelo) {
  const root = document.getElementById('pileta');
  const ref = referenciaPileta(modelo);
  setTexto('nota-pileta', textoPileta(ref));
  root.replaceChildren();

  const marco = el('div', 'pileta-marco');
  const luces = el('div', 'pileta-luces');
  luces.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 12; i += 1) {
    const foco = el('span', 'foquito');
    foco.style.setProperty('--i', String(i));
    luces.append(foco);
  }

  const carriles = el('ol', 'carriles');
  carriles.setAttribute('aria-label', 'Carriles por sede');
  const plantilla = document.getElementById('tpl-nadador');

  modelo.sedes.forEach((sede) => {
    const item = el('li', 'carril');
    item.dataset.sede = sede.id;
    const linea = el('div', 'carril-linea');
    const nombre = el('span', 'carril-nombre');
    nombre.append(marca(sede.id), document.createTextNode(sede.nombre));
    const pct = !ref.metros || sede.metros == null ? 0 : Math.max(0, Math.min(1, sede.metros / ref.metros));
    if (ref.metros && sede.metros != null) {
      const extra = el('span', 'sr-only', `, ${Math.round(pct * 100)}% de la referencia`);
      nombre.append(extra);
    }
    if (ref.tipo === 'lider' && ref.metros > 0 && sede.metros === ref.metros) {
      nombre.append(el('span', 'badge-lider', 'Va primera'));
    } else if (ref.tipo === 'meta' && sede.metros != null && sede.metros >= ref.metros) {
      nombre.append(el('span', 'badge-lider', 'Llegó'));
    }

    const metros = el('span', 'carril-metros', sede.metros == null ? 'Sin datos' : `${formatearMetros(sede.metros)} m`);
    const pista = el('div', 'carril-pista');
    pista.setAttribute('aria-hidden', 'true');
    const nadador = el('div', 'nadador');
    nadador.dataset.sede = sede.id;
    nadador.dataset.pct = String(pct);
    if (plantilla) nadador.append(plantilla.content.cloneNode(true));
    pista.append(nadador, el('span', 'llegada'));
    linea.append(nombre, metros, pista);
    item.append(linea);
    carriles.append(item);
  });

  const escala = el('div', 'escala');
  escala.setAttribute('aria-hidden', 'true');
  escala.append(el('span', '', '0 m'), el('span', '', etiquetaFin(ref)));
  marco.append(luces, carriles, escala);
  root.append(marco);

  if (document.documentElement.dataset.vista === 'pileta') {
    requestAnimationFrame(() => posicionarNadadores(true));
  }
}

function posicionarNadadores(animar) {
  const reducir = reduceMovimiento();
  document.querySelectorAll('.nadador').forEach((nodo) => {
    const pista = nodo.parentElement;
    if (!pista || pista.clientWidth === 0) return;
    const pct = Math.max(0, Math.min(1, Number(nodo.dataset.pct) || 0));
    const util = Math.max(0, pista.clientWidth - nodo.offsetWidth - 8);
    const x = Math.round(util * pct);
    if (!animar || reducir) {
      nodo.style.transition = 'none';
      nodo.style.transform = `translate(${x}px, -50%)`;
      return;
    }
    nodo.style.transition = 'none';
    nodo.style.transform = 'translate(0px, -50%)';
    nodo.getBoundingClientRect();
    requestAnimationFrame(() => {
      nodo.style.transition = 'transform 1.15s cubic-bezier(.16, .84, .32, 1)';
      nodo.style.transform = `translate(${x}px, -50%)`;
    });
  });
}

function aplicar(modelo, meta) {
  if (!modelo || !modelo.ok) return;
  const firma = firmar(modelo);
  const cambio = firma !== estado.firma;
  const errorNuevo = !!meta.error;
  const errorCambio = errorNuevo !== estado.error;
  estado.modelo = modelo;
  estado.firma = firma;
  estado.error = errorNuevo;
  pintarAvisos(meta);
  pintarLineas(modelo, meta);
  if (cambio) {
    pintarResumen(modelo);
    pintarBarras(modelo);
    pintarPileta(modelo);
    pintarDias(document.getElementById('dias-barras'), modelo);
    pintarDias(document.getElementById('dias-pileta'), modelo);
    animarRellenos(document);
  }
  anunciar(modelo, meta, cambio, errorCambio);
  document.body.dataset.fuente = meta.fuente;
  document.body.dataset.error = errorNuevo ? '1' : '0';
  document.body.dataset.listo = '1';
  document.body.dataset.total = modelo.total.metros == null ? '' : String(modelo.total.metros);
}

function aplicarVista(vista, opciones) {
  const opts = opciones || {};
  const esPileta = vista === 'pileta';
  document.documentElement.dataset.vista = esPileta ? 'pileta' : 'barras';
  const tabBarras = document.getElementById('tab-barras');
  const tabPileta = document.getElementById('tab-pileta');
  tabBarras.setAttribute('aria-selected', esPileta ? 'false' : 'true');
  tabPileta.setAttribute('aria-selected', esPileta ? 'true' : 'false');
  tabBarras.tabIndex = esPileta ? -1 : 0;
  tabPileta.tabIndex = esPileta ? 0 : -1;
  if (opts.hash !== false) {
    const hash = esPileta ? '#pileta' : '#barras';
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }
  if (esPileta && estado.modelo) {
    document.getElementById('pileta').getBoundingClientRect();
    posicionarNadadores(!!opts.animar);
  }
}

function configurarTeclado() {
  const tabs = [document.getElementById('tab-barras'), document.getElementById('tab-pileta')];
  tabs.forEach((tab, i) => {
    tab.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft' && ev.key !== 'Home' && ev.key !== 'End') return;
      ev.preventDefault();
      let siguiente = i;
      if (ev.key === 'ArrowRight') siguiente = (i + 1) % tabs.length;
      if (ev.key === 'ArrowLeft') siguiente = (i - 1 + tabs.length) % tabs.length;
      if (ev.key === 'Home') siguiente = 0;
      if (ev.key === 'End') siguiente = tabs.length - 1;
      tabs[siguiente].focus();
      aplicarVista(tabs[siguiente].dataset.vista, { hash: true, animar: true });
    });
  });
}

function modeloSinDatos() {
  return interpretar([
    'Sede,Metros_acumulados,Participantes,Promedio_por_participante,Ultima_actualizacion',
    'Fecha,Sede,Metros_dia,Metros_acumulado',
  ].join('\n'));
}

async function cargar() {
  if (esDemo()) {
    aplicar(interpretar(CSV_EJEMPLO), { fuente: 'ejemplo', error: false });
    return;
  }
  const url = String(CSV_URL || '').trim();
  if (!url) {
    aplicar(modeloSinDatos(), { fuente: 'vacio', error: true });
    return;
  }
  if (enCurso) return;
  enCurso = true;
  ultimoIntento = Date.now();
  try {
    const respuesta = await fetch(conCacheBust(url), {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'follow',
    });
    if (!respuesta.ok) throw new Error('respuesta');
    const texto = await respuesta.text();
    const datos = interpretar(texto);
    if (!datos.ok) throw new Error('formato');
    guardarCache(datos);
    aplicar(datos, { fuente: 'remoto', error: false, consultado: new Date() });
  } catch (e) {
    const cache = leerCache();
    if (cache) {
      aplicar(cache.datos, {
        fuente: 'cache',
        error: true,
        consultado: cache.guardado ? new Date(cache.guardado) : null,
      });
    } else {
      aplicar(modeloSinDatos(), { fuente: 'vacio', error: true });
    }
  } finally {
    enCurso = false;
  }
}

function iniciar() {
  const tabs = [document.getElementById('tab-barras'), document.getElementById('tab-pileta')];
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => aplicarVista(tab.dataset.vista, { hash: true, animar: true }));
  });
  configurarTeclado();
  window.addEventListener('hashchange', () => {
    aplicarVista(location.hash === '#pileta' ? 'pileta' : 'barras', { hash: false, animar: true });
  });
  window.addEventListener('resize', () => {
    if (document.documentElement.dataset.vista === 'pileta') posicionarNadadores(false);
  });

  const inicial = location.hash === '#pileta' ? 'pileta' : 'barras';
  aplicarVista(inicial, { hash: false, animar: false });

  if (esDemo()) {
    aplicar(interpretar(CSV_EJEMPLO), { fuente: 'ejemplo', error: false });
    return;
  }

  const cache = leerCache();
  if (cache) {
    aplicar(cache.datos, {
      fuente: 'cache',
      error: false,
      precarga: true,
      consultado: cache.guardado ? new Date(cache.guardado) : null,
    });
  } else {
    setTexto('linea-consulta', 'Cargando datos…');
  }
  cargar();

  setInterval(() => {
    if (!esDemo()) cargar();
  }, REFRESH_MS);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (esDemo()) return;
    if (Date.now() - ultimoIntento > 30000) cargar();
  });
}

globalThis.Brazadas = {
  CSV_URL,
  META_METROS,
  REFRESH_MS,
  CSV_EJEMPLO,
  interpretar,
  parsearCsv,
  parsearNumero,
  parsearFecha,
  normalizar,
  idSede,
  formatearMetros,
  formatearMomento,
  formatearLectura,
  fechaHoyCordoba,
  diaSinCarga,
  promedioParaMostrar,
  conCacheBust,
};

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
}
