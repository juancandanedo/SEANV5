import { S, esc, $, $$, api, col, cols, idx, invalidate, money, fdate, today, pct, norm, libroLabel, can, toast, modal, formModal, confirmBox, table, bindTables, exportXlsx, imgName, imgUrl, newImgName, compressImage, uploadImage, saldoPorEstudiante, calcRegistro, saldoPill, notaPct, aprobado, resultPill, WA_DEFAULT, WA_VARS, waVars, waTexto, waLink } from "./lib.js";

const head = (title, sub = "", actions = "") => `<div class="head"><div><h1>${esc(title)}</h1>${sub ? `<div class="sub">${sub}</div>` : ""}</div><div class="actions">${actions}</div></div>`;
const kpi = (l, v, n = "") => `<div class="card kpi"><div class="l">${esc(l)}</div><div class="v">${v}</div><div class="n">${n}</div></div>`;
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const mesLabel = (ym) => MESES[+ym.slice(5) - 1] + " " + ym.slice(2, 4);
const sum = (arr, f) => Math.round(arr.reduce((a, x) => a + f(x), 0) * 100) / 100;
const bars = (items, fmt = money) => { const mx = Math.max(1, ...items.map((i) => i.v)); return `<div class="bars">${items.map((i) => `<div class="bar"><span>${esc(i.l)}</span><div class="t"><i style="width:${(i.v / mx) * 100}%"></i></div><b class="num">${fmt(i.v)}</b></div>`).join("")}</div>`; };
const opts = (rows, v, t) => rows.map((r) => ({ v: v(r), t: t(r) }));

/* ======================= DASHBOARD ======================= */
export async function dashboard(root) {
  root.innerHTML = head(`Hola, ${S.user.nombre.split(" ")[0]}`, esc(S.settings.nombre_programa));
  let html = "";
  if (can("admin", "tesoreria")) {
    const { cobros, estudiantes } = await cols("cobros", "estudiantes");
    const sal = saldoPorEstudiante(cobros), eMap = idx(estudiantes);
    const morosos = Object.entries(sal).filter(([, s]) => s.saldo > 0.004).sort((a, b) => b[1].saldo - a[1].saldo);
    const cargado = sum(cobros, (c) => c.debe), cobrado = sum(cobros, (c) => c.pago);
    html += `<div class="cards">${kpi("Cobrado", money(cobrado), `${cobros.filter((c) => c.pago > 0).length} pagos`)}${kpi("Cargado", money(cargado), "total de cargos")}${kpi("Por cobrar", money(sum(morosos, ([, s]) => s.saldo)), `${morosos.length} estudiantes con saldo`)}${kpi("Estudiantes", estudiantes.length, "registrados")}</div>`;
    const porMes = {}; cobros.filter((c) => c.pago > 0).forEach((c) => { const k = c.fecha.slice(0, 7); porMes[k] = (porMes[k] || 0) + c.pago; });
    const meses = Object.keys(porMes).sort().slice(-8).map((k) => ({ l: mesLabel(k), v: Math.round(porMes[k] * 100) / 100 }));
    html += `<div class="grid2"><div class="card"><h2 style="margin-bottom:.8rem">Cobrado por mes</h2>${meses.length ? bars(meses) : '<div class="empty">Sin pagos</div>'}</div>
      <div class="card"><h2 style="margin-bottom:.6rem">Mayores saldos pendientes</h2>${morosos.slice(0, 7).map(([id, s]) => `<div style="display:flex;justify-content:space-between;padding:.3rem 0;border-bottom:1px solid var(--line)"><a href="#/estudiantes/${esc(id)}">${esc(eMap[id]?.nombre || id)}</a><span class="pos">${money(s.saldo)}</span></div>`).join("") || '<div class="empty">Nadie debe 🎉</div>'}</div></div>`;
  }
  if (can("admin", "tutor")) {
    const { notas, cursos } = await cols("notas", "cursos");
    const prom = notas.length ? notas.reduce((a, n) => a + notaPct(n), 0) / notas.length : 0;
    const apr = notas.filter(aprobado).length;
    const sinNota = cursos.filter((c) => !notas.some((n) => n.curso_reg_id === c.id)).length;
    html += `<div class="cards">${kpi("Grupos", new Set(cursos.map((c) => c.grupo)).size, can("tutor") ? "tuyos" : "en total")}${kpi("Notas registradas", notas.length, `${sinNota} inscripciones sin nota`)}${kpi("Promedio", pct(prom), `mínimo para aprobar: ${S.settings.nota_minima}%`)}${kpi("Aprobados", notas.length ? pct(apr / notas.length) : "—", `${apr} de ${notas.length}`)}</div>`;
  }
  root.insertAdjacentHTML("beforeend", html);
}

/* ======================= ESTUDIANTES ======================= */
export async function estudiantes(root, param) {
  const withMoney = can("admin", "tesoreria");
  const data = await cols("estudiantes", ...(withMoney ? ["cobros"] : []));
  const f = { q: "", sede: "" };
  const sedes = [...new Set(data.estudiantes.map((e) => e.sede).filter(Boolean))].sort();
  const sal = withMoney ? saldoPorEstudiante(data.cobros) : {};
  const render = () => {
    const rows = data.estudiantes.filter((e) => (!f.q || norm(e.id + " " + e.nombre + " " + (e.email || "")).includes(norm(f.q))) && (!f.sede || e.sede === f.sede));
    const cs = [
      { k: "id", t: "ID" }, { k: "nombre", t: "Nombre", render: (e) => `<a href="#/estudiantes/${esc(e.id)}">${esc(e.nombre)}</a>` },
      { k: "sede", t: "Sede" }, { k: "telefono", t: "Teléfono" }, { k: "email", t: "Email" },
      ...(withMoney ? [{ k: "saldo", t: "Saldo", num: true, sort: (e) => sal[e.id]?.saldo ?? 0, render: (e) => saldoPill(sal[e.id]?.saldo ?? 0) }] : []),
      { k: "_", t: "", nosort: true, render: (e) => `<button class="btn sm" data-ficha="${esc(e.id)}">Ficha</button>${can("admin") ? ` <button class="btn sm" data-edit="${esc(e.id)}">Editar</button> <button class="btn sm danger" data-del="${esc(e.id)}">✕</button>` : ""}` },
    ];
    $("#tbl", root).innerHTML = table("est", cs, rows, { defaultSort: { k: "id", dir: 1 } });
  };
  root.innerHTML = head("Estudiantes", `${data.estudiantes.length} registrados`, can("admin") ? `<button class="btn primary" id="new">+ Nuevo estudiante</button>` : "") +
    `<div class="filters"><input class="grow" id="q" placeholder="Buscar por nombre, ID o email…"><select id="sede"><option value="">Todas las sedes</option>${sedes.map((s) => `<option>${esc(s)}</option>`).join("")}</select></div><div id="tbl"></div>`;
  render();
  $("#q", root).oninput = (e) => { f.q = e.target.value; render(); };
  $("#sede", root).onchange = (e) => { f.sede = e.target.value; render(); };
  bindTables(root, render);
  const form = (e) => formModal({
    title: e ? "Editar estudiante" : "Nuevo estudiante", values: e || {}, wide: false,
    fields: [{ name: "nombre", label: "Nombre completo", required: true }, { name: "sede", label: "Sede", type: "select", options: opts(sedes, (s) => s, (s) => s) }, { name: "telefono", label: "Teléfono", type: "tel" }, { name: "email", label: "Email", type: "email" }],
    onSubmit: async (d, m) => { e ? await api("data/estudiantes/" + e.id, "PUT", d) : await api("data/estudiantes", "POST", d); invalidate("estudiantes"); m.close(); toast("Guardado"); await estudiantes(root); },
  });
  root.onclick = async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.id === "new") form();
    if (b.dataset.ficha) ficha(b.dataset.ficha);
    if (b.dataset.edit) form(data.estudiantes.find((x) => x.id === b.dataset.edit));
    if (b.dataset.del) { const e = data.estudiantes.find((x) => x.id === b.dataset.del); confirmBox(`¿Eliminar a ${e.nombre}?`, async () => { await api("data/estudiantes/" + e.id, "DELETE"); invalidate("estudiantes"); toast("Eliminado"); await estudiantes(root); }); }
  };
  if (param) ficha(param);
}

async function ficha(id) {
  const need = ["estudiantes", "cursos", "niveles", "tutores", ...(can("admin", "tesoreria") ? ["cobros"] : []), ...(can("admin", "tutor") ? ["notas"] : [])];
  const d = await cols(...need);
  const e = d.estudiantes.find((x) => x.id === id); if (!e) return toast("Estudiante no encontrado", true);
  const nMap = idx(d.niveles), tMap = idx(d.tutores);
  let html = `<div class="cards"><div class="card"><b>${esc(e.nombre)}</b><div class="sub" style="color:var(--muted)">${esc(e.id)} · ${esc(e.sede || "sin sede")}</div><div>${esc(e.telefono || "")} ${e.email ? "· " + esc(e.email) : ""}</div></div>`;
  if (d.cobros) {
    const mine = d.cobros.filter((c) => c.estudiante_id === id).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const s = saldoPorEstudiante(mine)[id] || { debe: 0, pago: 0, saldo: 0 };
    html += `<div class="card kpi"><div class="l">Estado de cuenta</div><div class="v">${money(s.saldo)}</div><div class="n">cargado ${money(s.debe)} · pagado ${money(s.pago)}</div></div></div>
      <h3 style="margin:.6rem 0">Movimientos</h3>${table("ficha-cob", [{ k: "fecha", t: "Fecha", render: (c) => fdate(c.fecha) }, { k: "libro", t: "Libro", render: (c) => (nMap[c.nivel_id] ? `L${c.libro} · ${esc(nMap[c.nivel_id].nombre)}` : c.libro ? "L" + c.libro : "") }, { k: "debe", t: "Cargo", num: true, render: (c) => (c.debe ? money(c.debe) : "") }, { k: "pago", t: "Pago", num: true, render: (c) => (c.pago ? money(c.pago) : "") }, { k: "tipo_pago", t: "Tipo" }, { k: "notas", t: "Notas" }, { k: "img", t: "Comp.", render: (c) => (c.imagen ? `<button class="btn sm" data-fimg="${esc(c.id)}" title="Ver comprobante">📎</button>` : "") }], mine, { pageSize: 500 })}`;
  } else html += "</div>";
  const cur = d.cursos.filter((c) => c.estudiante_id === id).sort((a, b) => b.anio - a.anio || a.curso.localeCompare(b.curso));
  if (cur.length) {
    const nt = d.notas ? idx(d.notas, "curso_reg_id") : null;
    html += `<h3 style="margin:1rem 0 .6rem">Cursos${nt ? " y notas" : ""}</h3>${table("ficha-cur", [{ k: "anio", t: "Año" }, { k: "curso", t: "Curso" }, { k: "grupo", t: "Grupo" }, { k: "tutor", t: "Tutor", render: (c) => esc(tMap[c.tutor_id]?.nombre || c.tutor_id) }, ...(nt ? [{ k: "n", t: "Nota", num: true, render: (c) => (nt[c.id] ? `${nt[c.id].nota}/${nt[c.id].total} · ${pct(notaPct(nt[c.id]))}` : '<span class="pill mute">pendiente</span>') }, { k: "r", t: "", render: (c) => (nt[c.id] ? resultPill(nt[c.id]) : "") }] : [])], cur, { pageSize: 500 })}`;
  }
  const waL = d.cobros ? waLink(e, saldoPorEstudiante(d.cobros.filter((c) => c.estudiante_id === id))[id] || {}) : "";
  const m = modal("Ficha del estudiante", html + `<div class="actions noprint" style="justify-content:flex-end;margin-top:1rem">${waL ? `<a class="btn" target="_blank" rel="noopener" href="${esc(waL)}" title="Enviar estado de cuenta por WhatsApp">Enviar por WhatsApp</a>` : ""}<button class="btn" id="prt">Imprimir / PDF</button></div>`, { wide: true, onClose: () => { if (location.hash.startsWith("#/estudiantes/")) history.replaceState(null, "", "#/estudiantes"); } });
  $("#prt", m.el).onclick = () => { document.body.classList.add("printing"); window.print(); };
  m.el.addEventListener("click", (ev) => {
    const bt = ev.target.closest("[data-fimg]"); if (!bt || !d.cobros) return;
    const c = d.cobros.find((x) => x.id === bt.dataset.fimg); if (!c) return;
    const mm = modal(`Comprobante · ${esc(e.nombre)} · ${fdate(c.fecha)}`, `<div style="text-align:center"><img alt="Comprobante" src="${imgUrl(c.imagen)}" style="max-width:100%;max-height:70vh;border-radius:8px"><p class="empty hidden">Esta imagen aún no se ha cargado. Usa «Importar comprobantes».</p></div><p style="color:var(--muted);font-size:.85rem;margin-top:.6rem">${money(c.pago || c.debe)} · ${esc(imgName(c.imagen))}</p>`, { wide: true });
    const im = $("img", mm.el); im.onerror = () => { im.classList.add("hidden"); $(".empty", mm.el).classList.remove("hidden"); };
  });
  window.addEventListener("afterprint", () => document.body.classList.remove("printing"), { once: true });
}

/* ======================= COBROS ======================= */
export async function cobros(root) {
  const d = await cols("cobros", "estudiantes", "niveles", "tipos_pago");
  const eMap = idx(d.estudiantes), nMap = idx(d.niveles);
  const f = { q: "", libro: "", mov: "", tipo: "", desde: "", hasta: "" };
  const filtered = () => d.cobros.filter((c) => (!f.q || norm(c.estudiante_id + " " + (eMap[c.estudiante_id]?.nombre || "") + " " + (c.notas || "")).includes(norm(f.q))) && (!f.libro || String(c.libro) === f.libro) && (!f.mov || (f.mov === "pago" ? c.pago > 0 : c.debe > 0)) && (!f.tipo || c.tipo_pago === f.tipo) && (!f.desde || c.fecha >= f.desde) && (!f.hasta || c.fecha <= f.hasta));
  const render = () => {
    const rows = filtered();
    const cs = [
      { k: "fecha", t: "Fecha", render: (c) => fdate(c.fecha) },
      { k: "est", t: "Estudiante", sort: (c) => eMap[c.estudiante_id]?.nombre || "", render: (c) => `<a href="#/estudiantes/${esc(c.estudiante_id)}">${esc(eMap[c.estudiante_id]?.nombre || c.estudiante_id)}</a>` },
      { k: "libro", t: "Libro", render: (c) => (c.libro ? "L" + c.libro : "") },
      { k: "debe", t: "Cargo", num: true, render: (c) => (c.debe ? money(c.debe) : "") },
      { k: "pago", t: "Pago", num: true, render: (c) => (c.pago ? `<span class="neg">${money(c.pago)}</span>` : "") },
      { k: "tipo_pago", t: "Tipo" }, { k: "notas", t: "Notas", wrap: true },
      { k: "img", t: "Comp.", sort: (c) => (c.imagen ? 1 : 0), render: (c) => (c.imagen ? `<button class="btn sm" data-img="${esc(c.id)}" title="Ver comprobante">📎</button>` : "") },
      { k: "_", t: "", nosort: true, render: (c) => `<button class="btn sm" data-edit="${esc(c.id)}">Editar</button> <button class="btn sm danger" data-del="${esc(c.id)}">✕</button>` },
    ];
    $("#tbl", root).innerHTML = table("cob", cs, rows, { defaultSort: { k: "fecha", dir: -1 }, footer: `Cargos <b>${money(sum(rows, (c) => c.debe))}</b> · Pagos <b>${money(sum(rows, (c) => c.pago))}</b>` });
  };
  root.innerHTML = head("Cobros", "Cargos por libro y pagos recibidos", `<button class="btn" id="exp">Exportar Excel</button><button class="btn" id="imp">Importar comprobantes</button><button class="btn" id="newc">+ Cargo</button><button class="btn primary" id="newp">+ Registrar pago</button>`) +
    `<div class="filters"><input class="grow" id="q" placeholder="Buscar estudiante o nota…"><select id="libro"><option value="">Todos los libros</option>${[...new Set(d.cobros.map((c) => c.libro).filter(Boolean))].sort((a, b) => a - b).map((l) => `<option value="${l}">Libro ${l}</option>`).join("")}</select><select id="mov"><option value="">Cargos y pagos</option><option value="pago">Solo pagos</option><option value="cargo">Solo cargos</option></select><select id="tipo"><option value="">Todo tipo de pago</option>${d.tipos_pago.map((t) => `<option>${esc(t.id)}</option>`).join("")}</select><label class="dl">Desde <input type="date" id="desde"></label><label class="dl">Hasta <input type="date" id="hasta"></label></div><div id="tbl"></div>`;
  render();
  for (const k of ["q", "libro", "mov", "tipo", "desde", "hasta"]) $("#" + k, root).addEventListener(k === "q" ? "input" : "change", (e) => { f[k] = e.target.value; render(); });
  bindTables(root, render);
  const form = (c, tipo = "pago") => {
    const isPago = c ? c.pago > 0 : tipo === "pago";
    formModal({
      title: c ? "Editar movimiento" : isPago ? "Registrar pago" : "Registrar cargo", values: c ? { ...c, tipo: isPago ? "pago" : "cargo", monto: isPago ? c.pago : c.debe } : { tipo, fecha: today(), monto: isPago ? "" : S.settings.precio_libro },
      fields: [
        { name: "tipo", label: "Movimiento", type: "select", blank: false, options: [{ v: "pago", t: "Pago recibido" }, { v: "cargo", t: "Cargo (deuda del libro)" }] },
        { name: "fecha", label: "Fecha", type: "date", required: true },
        { name: "estudiante_id", label: "Estudiante", type: "select", required: true, blank: "Selecciona…", options: opts([...d.estudiantes].sort((a, b) => a.nombre.localeCompare(b.nombre)), (e) => e.id, (e) => `${e.nombre} (${e.id})`) },
        { name: "nivel_id", label: "Libro", type: "select", required: true, blank: "Selecciona…", options: opts([...d.niveles].sort((a, b) => a.nivel - b.nivel || a.libro - b.libro), (n) => n.id, libroLabel) },
        { name: "monto", label: "Monto ($)", type: "number", step: "0.01", min: "0.01", required: true },
        { name: "tipo_pago", label: "Tipo de pago", type: "select", options: opts(d.tipos_pago, (t) => t.id, (t) => `${t.nombre} — ${t.descripcion || ""}`), hint: "Obligatorio si es un pago" },
        { name: "notas", label: "Notas", type: "textarea" },
        { name: "archivo", label: c?.imagen ? "Reemplazar comprobante (foto)" : "Comprobante (foto)", type: "file", accept: "image/*", hint: "Opcional. Foto del recibo o transferencia; se reduce automáticamente." },
      ],
      onSubmit: async (v, m) => {
        let imagen = c?.imagen;
        if (v.archivo && v.archivo.size > 0) {
          const name = newImgName(); await uploadImage(name, await compressImage(v.archivo)); imagen = "ENTRADAS_Images/" + name;
        }
        const body = { fecha: v.fecha, estudiante_id: v.estudiante_id, nivel_id: v.nivel_id, notas: v.notas, tipo_pago: v.tipo_pago, imagen, debe: v.tipo === "cargo" ? v.monto : 0, pago: v.tipo === "pago" ? v.monto : 0 };
        c ? await api("data/cobros/" + c.id, "PUT", body) : await api("data/cobros", "POST", body);
        invalidate("cobros"); m.close(); toast("Movimiento guardado"); await cobros(root);
      },
    });
  };
  $("#newp", root).onclick = () => form(null, "pago");
  $("#imp", root).onclick = () => importer(d.cobros, "ENTRADAS_Images", "los cobros");
  $("#newc", root).onclick = () => form(null, "cargo");
  $("#exp", root).onclick = () => exportXlsx("cobros", filtered().map((c) => ({ Fecha: c.fecha, ID: c.estudiante_id, Estudiante: eMap[c.estudiante_id]?.nombre, Libro: c.libro, Cargo: c.debe || "", Pago: c.pago || "", "Tipo de pago": c.tipo_pago || "", Notas: c.notas || "" })), "Cobros");
  root.onclick = (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.edit) form(d.cobros.find((x) => x.id === b.dataset.edit));
    if (b.dataset.img) { const c = d.cobros.find((x) => x.id === b.dataset.img); const m = modal(`Comprobante · ${eMap[c.estudiante_id]?.nombre || ""} · ${fdate(c.fecha)}`, `<div style="text-align:center"><img alt="Comprobante" src="${imgUrl(c.imagen)}" style="max-width:100%;max-height:70vh;border-radius:8px"><p class="empty hidden">Esta imagen aún no se ha cargado. Usa «Importar comprobantes».</p></div><p style="color:var(--muted);font-size:.85rem;margin-top:.6rem">${money(c.pago || c.debe)} · ${esc(imgName(c.imagen))}</p>`, { wide: true }); const im = $("img", m.el); im.onerror = () => { im.classList.add("hidden"); $(".empty", m.el).classList.remove("hidden"); }; }
    if (b.dataset.del) { const c = d.cobros.find((x) => x.id === b.dataset.del); confirmBox(`¿Eliminar este movimiento de ${eMap[c.estudiante_id]?.nombre} (${fdate(c.fecha)}, ${money(c.debe || c.pago)})?`, async () => { await api("data/cobros/" + c.id, "DELETE"); invalidate("cobros"); toast("Eliminado"); await cobros(root); }); }
  };
}

/* ======================= DESGLOSES (cuenta con SEAN Internacional) ======================= */
// Pedidos de libros / cargos de SEAN (DEBE) y pagos o créditos a favor (PAGO), con saldo acumulado.
const desgOrden = (a, b) => a.fecha.localeCompare(b.fecha) || (a._i ?? 0) - (b._i ?? 0);
export function saldosDesglose(rows) {
  let s = 0;
  return rows.map((r, i) => ({ ...r, _i: i })).sort(desgOrden).map((r) => { s = Math.round((s + (r.debe || 0) - (r.pago || 0)) * 100) / 100; return { ...r, saldo: s }; });
}
export async function desgloses(root) {
  const d = await cols("desgloses");
  const all = saldosDesglose(d.desgloses);
  const f = { q: "", mov: "", desde: "", hasta: "" };
  const filtered = () => all.filter((r) => (!f.q || norm(r.descripcion).includes(norm(f.q))) && (!f.mov || (f.mov === "pago" ? r.pago > 0 : r.debe > 0)) && (!f.desde || r.fecha >= f.desde) && (!f.hasta || r.fecha <= f.hasta));
  const totDebe = sum(all, (r) => r.debe), totPago = sum(all, (r) => r.pago), saldo = Math.round((totDebe - totPago) * 100) / 100;
  const render = () => {
    const rows = filtered();
    const cs = [
      { k: "fecha", t: "Fecha", sort: (r) => r.fecha + String(r._i).padStart(6, "0"), render: (r) => fdate(r.fecha) },
      { k: "descripcion", t: "Descripción", wrap: true },
      { k: "debe", t: "Debe (pedido)", num: true, render: (r) => (r.debe ? money(r.debe) : "") },
      { k: "pago", t: "Pago / crédito", num: true, render: (r) => (r.pago ? `<span class="neg">${money(r.pago)}</span>` : "") },
      { k: "saldo", t: "Saldo", num: true, sort: (r) => r.fecha + String(r._i).padStart(6, "0"), render: (r) => `<b>${money(r.saldo)}</b>` },
      { k: "img", t: "Imagen", sort: (r) => (r.imagen ? 1 : 0), render: (r) => (r.imagen ? `<button class="btn sm" data-img="${esc(r.id)}" title="Ver imagen">📎</button>` : "") },
      { k: "_", t: "", nosort: true, render: (r) => `<button class="btn sm" data-edit="${esc(r.id)}">Editar</button> <button class="btn sm danger" data-del="${esc(r.id)}">✕</button>` },
    ];
    $("#tbl", root).innerHTML = table("desg", cs, rows, { defaultSort: { k: "fecha", dir: 1 }, footer: `Debe <b>${money(sum(rows, (r) => r.debe))}</b> · Pagos <b>${money(sum(rows, (r) => r.pago))}</b>` });
  };
  root.innerHTML = head("Desgloses", "Pedidos, créditos y pagos a SEAN Internacional", `<button class="btn" id="pdf">Generar PDF</button><button class="btn" id="exp">Exportar Excel</button><button class="btn" id="imp">Importar imágenes</button><button class="btn" id="newd">+ Pedido / cargo</button><button class="btn primary" id="newp">+ Pago a SEAN</button>`) +
    `<div class="cards">${kpi("Total pedidos (debe)", money(totDebe), `${all.filter((r) => r.debe > 0).length} movimientos`)}${kpi("Total pagado / créditos", money(totPago), `${all.filter((r) => r.pago > 0).length} movimientos`)}${kpi("Saldo con SEAN", saldo > 0.004 ? `<span class="pos">${money(saldo)}</span>` : saldo < -0.004 ? `<span class="neg">${money(saldo)}</span>` : money(0), saldo > 0.004 ? "Pendiente por pagar" : saldo < -0.004 ? "A favor" : "Al día")}</div>` +
    `<div class="filters"><input class="grow" id="q" placeholder="Buscar descripción…"><select id="mov"><option value="">Pedidos y pagos</option><option value="pago">Solo pagos / créditos</option><option value="cargo">Solo pedidos</option></select><label class="dl">Desde <input type="date" id="desde"></label><label class="dl">Hasta <input type="date" id="hasta"></label></div><div id="tbl"></div>`;
  render();
  for (const k of ["q", "mov", "desde", "hasta"]) $("#" + k, root).addEventListener(k === "q" ? "input" : "change", (e) => { f[k] = e.target.value; render(); });
  bindTables(root, render);
  const form = (r, tipo = "pago") => {
    const isPago = r ? r.pago > 0 : tipo === "pago";
    formModal({
      title: r ? "Editar movimiento" : isPago ? "Registrar pago a SEAN" : "Registrar pedido / cargo",
      values: r ? { ...r, tipo: isPago ? "pago" : "cargo", monto: isPago ? r.pago : r.debe } : { tipo, fecha: today() },
      fields: [
        { name: "tipo", label: "Movimiento", type: "select", blank: false, options: [{ v: "pago", t: "Pago o crédito a favor (PAGO)" }, { v: "cargo", t: "Pedido de libros / cargo (DEBE)" }] },
        { name: "fecha", label: "Fecha", type: "date", required: true },
        { name: "monto", label: "Monto ($)", type: "number", step: "0.01", min: "0.01", required: true },
        { name: "descripcion", label: "Descripción", type: "textarea", required: true, hint: "Ej.: PEDIDO 5 (40L#3 + 10L#5) @ 20$ C.U. · ABONO PEDIDO 5" },
        { name: "archivo", label: r?.imagen ? "Reemplazar imagen" : "Imagen (factura o comprobante)", type: "file", accept: "image/*", hint: "Opcional; se reduce automáticamente." },
      ],
      onSubmit: async (v, m) => {
        let imagen = r?.imagen;
        if (v.archivo && v.archivo.size > 0) { const name = newImgName(); await uploadImage(name, await compressImage(v.archivo)); imagen = "DESGLOSES_Images/" + name; }
        const body = { fecha: v.fecha, descripcion: v.descripcion, imagen, debe: v.tipo === "cargo" ? v.monto : 0, pago: v.tipo === "pago" ? v.monto : 0 };
        r ? await api("data/desgloses/" + encodeURIComponent(r.id), "PUT", body) : await api("data/desgloses", "POST", body);
        invalidate("desgloses"); m.close(); toast("Movimiento guardado"); await desgloses(root);
      },
    });
  };
  $("#newp", root).onclick = () => form(null, "pago");
  $("#newd", root).onclick = () => form(null, "cargo");
  $("#imp", root).onclick = () => importer(d.desgloses, "DESGLOSES_Images", "los desgloses");
  $("#pdf", root).onclick = () => pdfDesglose(all, filtered(), f);
  $("#exp", root).onclick = () => exportXlsx("desgloses-sean", filtered().map((r) => ({ Fecha: r.fecha, "Descripción": r.descripcion, Debe: r.debe || "", Pago: r.pago || "", Saldo: r.saldo, Imagen: imgName(r.imagen) || "" })), "Desgloses");
  root.onclick = (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    const r = all.find((x) => x.id === (b.dataset.edit || b.dataset.img || b.dataset.del)); if (!r) return;
    if (b.dataset.edit) form(r);
    if (b.dataset.img) { const m = modal(`Desglose · ${fdate(r.fecha)}`, `<div style="text-align:center"><img alt="Imagen del desglose" src="${imgUrl(r.imagen)}" style="max-width:100%;max-height:70vh;border-radius:8px"><p class="empty hidden">Esta imagen aún no se ha cargado. Usa «Importar imágenes».</p></div><p style="color:var(--muted);font-size:.85rem;margin-top:.6rem">${esc(r.descripcion)} · ${money(r.debe || r.pago)} · ${esc(imgName(r.imagen))}</p>`, { wide: true }); const im = $("img", m.el); im.onerror = () => { im.classList.add("hidden"); $(".empty", m.el).classList.remove("hidden"); }; }
    if (b.dataset.del) confirmBox(`¿Eliminar «${r.descripcion}» (${fdate(r.fecha)}, ${money(r.debe || r.pago)})?`, async () => { await api("data/desgloses/" + encodeURIComponent(r.id), "DELETE"); invalidate("desgloses"); toast("Eliminado"); await desgloses(root); });
  };
}

// Documento imprimible (Guardar como PDF) del desglose; respeta los filtros activos.
function pdfDesglose(all, rows, f) {
  if (!rows.length) return toast("No hay movimientos para el PDF", true);
  const ord = [...rows].sort(desgOrden);
  const prev = f.desde ? all.filter((r) => r.fecha < f.desde) : [];
  const saldoIni = prev.length ? prev[prev.length - 1].saldo : null;
  const saldoFin = ord[ord.length - 1].saldo;
  const periodo = f.desde || f.hasta ? `Del ${fdate(f.desde || ord[0].fecha)} al ${fdate(f.hasta || ord[ord.length - 1].fecha)}` : "Historial completo";
  const filtros = [f.mov === "pago" ? "Solo pagos / créditos" : f.mov === "cargo" ? "Solo pedidos" : "", f.q ? `Búsqueda: «${esc(f.q)}»` : ""].filter(Boolean).join(" · ");
  const conImg = ord.filter((r) => r.imagen);
  const td = 'style="padding:.35rem .5rem;border-bottom:1px solid #ddd;text-align:left"', tdn = 'style="padding:.35rem .5rem;border-bottom:1px solid #ddd;text-align:right;white-space:nowrap"';
  const html = `<div class="pdfdoc">
    <div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:.8rem"><div><h2 style="margin:0">Desglose de cuenta · SEAN Internacional</h2><div style="color:var(--muted)">${esc(S.settings.nombre_programa)} · ${periodo}${filtros ? ` · ${filtros}` : ""}</div></div><div style="text-align:right;color:var(--muted);font-size:.85rem">Generado el ${fdate(today())}<br>por ${esc(S.user.nombre)}</div></div>
    <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.9rem"><thead><tr style="border-bottom:2px solid #333"><th ${td}>Fecha</th><th ${td}>Descripción</th><th ${tdn}>Debe (pedido)</th><th ${tdn}>Pago / crédito</th><th ${tdn}>Saldo</th></tr></thead><tbody>
    ${saldoIni != null ? `<tr><td ${td}></td><td ${td}><i>Saldo anterior al ${fdate(f.desde)}</i></td><td ${tdn}></td><td ${tdn}></td><td ${tdn}><b>${money(saldoIni)}</b></td></tr>` : ""}
    ${ord.map((r) => `<tr style="page-break-inside:avoid"><td ${td}>${fdate(r.fecha)}</td><td ${td}>${esc(r.descripcion)}${r.imagen ? " 📎" : ""}</td><td ${tdn}>${r.debe ? money(r.debe) : ""}</td><td ${tdn}>${r.pago ? money(r.pago) : ""}</td><td ${tdn}>${money(r.saldo)}</td></tr>`).join("")}
    </tbody><tfoot><tr style="font-weight:700;border-top:2px solid #333"><td ${td}></td><td ${td}>Totales</td><td ${tdn}>${money(sum(ord, (r) => r.debe))}</td><td ${tdn}>${money(sum(ord, (r) => r.pago))}</td><td ${tdn}>${money(saldoFin)}</td></tr></tfoot></table></div>
    <p style="margin:.9rem 0 0;font-size:1.05rem"><b>Saldo ${f.hasta ? `al ${fdate(f.hasta)}` : "actual"}: ${money(saldoFin)}</b> ${saldoFin > 0.004 ? "pendiente por pagar a SEAN" : saldoFin < -0.004 ? "a favor" : "(al día)"}</p>
    <div id="pdfimgs" class="hidden">${conImg.map((r) => `<div style="page-break-before:always;text-align:center;padding-top:.5rem"><div style="text-align:left;margin-bottom:.5rem"><b>${fdate(r.fecha)} · ${esc(r.descripcion)}</b> · ${money(r.debe || r.pago)}</div><img alt="Imagen del desglose" data-src="${imgUrl(r.imagen)}" style="max-width:100%;max-height:85vh"><p class="empty hidden">Imagen no cargada (${esc(imgName(r.imagen))})</p></div>`).join("")}</div>
  </div>
  <div class="actions noprint" style="justify-content:space-between;align-items:center;margin-top:1rem">${conImg.length ? `<label style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" id="pimg"> Incluir las ${conImg.length} imágenes (una por página)</label>` : "<span></span>"}<button class="btn primary" id="pp">Descargar / imprimir PDF</button></div>
  <p class="noprint" style="color:var(--muted);font-size:.82rem;margin:.4rem 0 0;text-align:right">En la ventana de impresión elige «Guardar como PDF».</p>`;
  const m = modal("PDF del desglose SEAN", html, { wide: true });
  const chk = $("#pimg", m.el);
  if (chk) chk.onchange = () => {
    $("#pdfimgs", m.el).classList.toggle("hidden", !chk.checked);
    if (chk.checked) $$("img[data-src]", m.el).forEach((im) => { im.onerror = () => { im.classList.add("hidden"); im.nextElementSibling.classList.toggle("hidden", false); }; im.src = im.dataset.src; delete im.dataset.src; });
  };
  $("#pp", m.el).onclick = async () => {
    const imgs = $$("#pdfimgs:not(.hidden) img", m.el); // espera a que carguen antes de imprimir
    await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((ok) => { im.onload = ok; im.addEventListener("error", ok); setTimeout(ok, 8000); }))));
    const t = document.title; document.title = `Desglose SEAN ${today()}`;
    document.body.classList.add("printing"); window.print();
    setTimeout(() => (document.title = t), 1000);
  };
  window.addEventListener("afterprint", () => document.body.classList.toggle("printing", false), { once: true });
}

/* ======================= NOTAS ======================= */
export async function notas(root) {
  const d = await cols("notas", "cursos", "estudiantes", "tutores");
  const eMap = idx(d.estudiantes), tMap = idx(d.tutores), cMap = idx(d.cursos);
  const grupos = [...new Set(d.cursos.map((c) => c.grupo))].sort().reverse();
  const f = { tab: S.notasTab || "registro", q: "", anio: "", curso: "", res: "", grupo: grupos[0] || "" };
  const reload = async () => { S.notasTab = f.tab; invalidate("notas"); await notas(root); };
  const rowsAll = () => d.notas.map((n) => ({ ...n, c: cMap[n.curso_reg_id] })).filter((n) => n.c);
  const renderReg = () => {
    const rows = rowsAll().filter((n) => (!f.q || norm(eMap[n.estudiante_id]?.nombre + " " + n.c.grupo).includes(norm(f.q))) && (!f.anio || String(n.c.anio) === f.anio) && (!f.curso || n.c.curso === f.curso) && (!f.res || (f.res === "ok") === aprobado(n)));
    const cs = [
      { k: "est", t: "Estudiante", sort: (n) => eMap[n.estudiante_id]?.nombre || "", render: (n) => `<a href="#/estudiantes/${esc(n.estudiante_id)}">${esc(eMap[n.estudiante_id]?.nombre || n.estudiante_id)}</a>` },
      { k: "grupo", t: "Grupo", sort: (n) => n.c.grupo, render: (n) => esc(n.c.grupo) }, { k: "curso", t: "Curso", sort: (n) => n.c.curso, render: (n) => esc(n.c.curso) },
      { k: "nota", t: "Nota", num: true, render: (n) => `${n.nota}/${n.total}` }, { k: "p", t: "%", num: true, sort: notaPct, render: (n) => pct(notaPct(n)) },
      { k: "r", t: "Resultado", sort: aprobado, render: resultPill }, { k: "modalidad", t: "Modalidad" }, { k: "fecha_examen", t: "Fecha examen", render: (n) => fdate(n.fecha_examen) },
      { k: "_", t: "", nosort: true, render: (n) => `<button class="btn sm" data-edit="${esc(n.id)}">Editar</button> <button class="btn sm danger" data-del="${esc(n.id)}">✕</button>` },
    ];
    $("#pane", root).innerHTML = `<div class="filters"><input class="grow" id="q" placeholder="Buscar estudiante o grupo…" value="${esc(f.q)}"><select id="anio"><option value="">Todos los años</option>${[...new Set(d.cursos.map((c) => c.anio))].sort().reverse().map((a) => `<option ${String(a) === f.anio ? "selected" : ""}>${a}</option>`).join("")}</select><select id="curso"><option value="">Todos los cursos</option>${[...new Set(d.cursos.map((c) => c.curso))].sort().map((c) => `<option ${c === f.curso ? "selected" : ""}>${c}</option>`).join("")}</select><select id="res"><option value="">Aprobados y reprobados</option><option value="ok" ${f.res === "ok" ? "selected" : ""}>Aprobados</option><option value="no" ${f.res === "no" ? "selected" : ""}>Reprobados</option></select></div>` +
      table("notas", cs, rows, { defaultSort: { k: "grupo", dir: -1 }, footer: rows.length ? `Promedio <b>${pct(rows.reduce((a, n) => a + notaPct(n), 0) / rows.length)}</b>` : "" });
    const keep = $("#q", root); keep.oninput = (e) => { f.q = e.target.value; const p = e.target.selectionStart; renderReg(); const q = $("#q", root); q.focus(); q.setSelectionRange(p, p); };
    for (const k of ["anio", "curso", "res"]) $("#" + k, root).onchange = (e) => { f[k] = e.target.value; renderReg(); };
  };
  const renderCap = () => {
    const insc = d.cursos.filter((c) => c.grupo === f.grupo).sort((a, b) => (eMap[a.estudiante_id]?.nombre || "").localeCompare(eMap[b.estudiante_id]?.nombre || ""));
    const nByC = idx(d.notas, "curso_reg_id");
    const tut = tMap[insc[0]?.tutor_id];
    $("#pane", root).innerHTML = `<div class="filters"><select id="grupo" style="max-width:420px;flex:2">${grupos.map((g) => { const k = d.cursos.find((c) => c.grupo === g); return `<option value="${esc(g)}" ${g === f.grupo ? "selected" : ""}>${esc(g)} · ${esc(tMap[k.tutor_id]?.nombre || k.tutor_id)}</option>`; }).join("")}</select></div>
      <p class="sub" style="color:var(--muted)">${insc.length} inscritos${tut ? " · Tutor: " + esc(tut.nombre) : ""}. Completa las notas y guarda; solo se envían las filas que cambiaste.</p>
      <div class="tablewrap cap"><table><thead><tr><th class="nosort">Estudiante</th><th class="nosort">Nota</th><th class="nosort">Total puntos</th><th class="nosort">Modalidad</th><th class="nosort">Fecha examen</th><th class="nosort num">%</th></tr></thead><tbody>${insc.map((c) => { const n = nByC[c.id]; return `<tr data-c="${esc(c.id)}"><td>${esc(eMap[c.estudiante_id]?.nombre || c.estudiante_id)}</td><td><input type="number" step="0.01" min="0" name="nota" value="${n ? n.nota : ""}" aria-label="Nota"></td><td><input type="number" step="0.01" min="1" name="total" value="${n ? n.total : 100}" aria-label="Total"></td><td><select name="modalidad"><option value=""></option>${["PRESENCIAL", "VIRTUAL"].map((m) => `<option ${n?.modalidad === m ? "selected" : ""}>${m}</option>`).join("")}</select></td><td><input type="date" name="fecha_examen" value="${esc(n?.fecha_examen || "")}"></td><td class="num pc">${n ? pct(notaPct(n)) : "—"}</td></tr>`; }).join("")}</tbody></table></div>
      <div class="actions" style="justify-content:flex-end;margin-top:.8rem"><button class="btn primary" id="saveAll">Guardar cambios</button></div>`;
    $("#grupo", root).onchange = (e) => { f.grupo = e.target.value; renderCap(); };
    $$("tr[data-c]", root).forEach((tr) => { const upd = () => { tr.dataset.dirty = "1"; const n = parseFloat($("[name=nota]", tr).value), t = parseFloat($("[name=total]", tr).value); $(".pc", tr).textContent = n >= 0 && t > 0 ? pct(n / t) : "—"; }; $$("input,select", tr).forEach((i) => i.addEventListener("input", upd)); });
    $("#saveAll", root).onclick = async (ev) => {
      const dirty = $$("tr[data-dirty]", root).filter((tr) => $("[name=nota]", tr).value !== "");
      if (!dirty.length) return toast("No hay cambios para guardar");
      ev.target.disabled = true; let ok = 0; const errs = [];
      for (const tr of dirty) {
        const cid = tr.dataset.c, body = { curso_reg_id: cid, nota: $("[name=nota]", tr).value, total: $("[name=total]", tr).value, modalidad: $("[name=modalidad]", tr).value, fecha_examen: $("[name=fecha_examen]", tr).value };
        try { const ex = nByC[cid]; ex ? await api("data/notas/" + ex.id, "PUT", body) : await api("data/notas", "POST", body); ok++; } catch (e) { errs.push(`${eMap[cMap[cid].estudiante_id]?.nombre}: ${e.message}`); }
      }
      toast(`${ok} nota(s) guardada(s)` + (errs.length ? ` · ${errs.length} con error` : ""), errs.length > 0);
      if (errs.length) modal("Notas con error", `<ul>${errs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
      await reload();
    };
  };
  const render = () => { $$(".tabs button", root).forEach((b) => b.classList.toggle("on", b.dataset.tab === f.tab)); f.tab === "registro" ? renderReg() : renderCap(); };
  root.innerHTML = head("Notas", `Mínimo para aprobar: ${S.settings.nota_minima}%`, `<button class="btn" id="exp">Exportar Excel</button>`) + `<div class="tabs"><button data-tab="registro">Registro de notas</button><button data-tab="captura">Captura por grupo</button></div><div id="pane"></div>`;
  $$(".tabs button", root).forEach((b) => (b.onclick = () => { f.tab = b.dataset.tab; render(); }));
  render(); bindTables(root, () => f.tab === "registro" && renderReg());
  $("#exp", root).onclick = () => exportXlsx("notas", rowsAll().map((n) => ({ Estudiante: eMap[n.estudiante_id]?.nombre, ID: n.estudiante_id, Grupo: n.c.grupo, Curso: n.c.curso, Tutor: tMap[n.c.tutor_id]?.nombre || n.c.tutor_id, Nota: n.nota, Total: n.total, Porcentaje: Math.round(notaPct(n) * 1000) / 10, Resultado: aprobado(n) ? "Aprobado" : "Reprobado", Modalidad: n.modalidad, "Fecha examen": n.fecha_examen })), "Notas");
  root.onclick = (ev) => {
    const b = ev.target.closest("button[data-edit],button[data-del]"); if (!b) return;
    const n = d.notas.find((x) => x.id === (b.dataset.edit || b.dataset.del)); const c = cMap[n.curso_reg_id];
    if (b.dataset.del) return confirmBox(`¿Eliminar la nota de ${eMap[n.estudiante_id]?.nombre} (${c.grupo})?`, async () => { await api("data/notas/" + n.id, "DELETE"); toast("Eliminada"); await reload(); });
    formModal({ title: `${eMap[n.estudiante_id]?.nombre} · ${c.grupo}`, values: n, fields: [{ name: "nota", label: "Nota", type: "number", step: "0.01", min: "0", required: true }, { name: "total", label: "Total de puntos", type: "number", step: "0.01", min: "1", required: true }, { name: "modalidad", label: "Modalidad", type: "select", options: opts(["PRESENCIAL", "VIRTUAL"], (x) => x, (x) => x) }, { name: "fecha_examen", label: "Fecha del examen", type: "date" }], onSubmit: async (v, m) => { await api("data/notas/" + n.id, "PUT", v); m.close(); toast("Nota actualizada"); await reload(); } });
  };
}

/* ======================= CATÁLOGOS (admin) ======================= */
export async function catalogos(root) {
  const d = await cols("tutores", "salones", "niveles", "tipos_pago");
  const CFG = {
    tutores: { title: "Tutores", rows: d.tutores, cols: [{ k: "id", t: "ID" }, { k: "nombre", t: "Nombre" }, { k: "nivel", t: "Nivel" }], fields: (e) => [{ name: "id", label: "ID (ej. PAN-114)", required: true, disabled: !!e }, { name: "nombre", label: "Nombre", required: true }, { name: "nivel", label: "Nivel", type: "number", min: 1, required: true }] },
    salones: { title: "Salones", rows: d.salones, cols: [{ k: "id", t: "ID" }, { k: "ubicacion", t: "Ubicación" }, { k: "sede", t: "Sede" }], fields: (e) => [{ name: "id", label: "ID", required: true, disabled: !!e }, { name: "ubicacion", label: "Ubicación", required: true }, { name: "sede", label: "Sede" }] },
    niveles: { title: "Libros", rows: d.niveles, cols: [{ k: "nivel", t: "Nivel" }, { k: "libro", t: "Libro" }, { k: "nombre", t: "Nombre del libro" }], fields: () => [{ name: "nivel", label: "Nivel", type: "number", min: 1, required: true }, { name: "libro", label: "N.º de libro", type: "number", min: 1, required: true }, { name: "nombre", label: "Nombre del libro", required: true }] },
    tipos_pago: { title: "Tipos de pago", rows: d.tipos_pago, cols: [{ k: "nombre", t: "Código" }, { k: "descripcion", t: "Descripción" }], fields: (e) => [{ name: "nombre", label: "Código", required: true, disabled: !!e }, { name: "descripcion", label: "Descripción" }] },
  };
  const f = { tab: "tutores" };
  const render = () => {
    const c = CFG[f.tab];
    $$(".tabs button", root).forEach((b) => b.classList.toggle("on", b.dataset.tab === f.tab));
    const cs = [...c.cols, { k: "_", t: "", nosort: true, render: (r) => `<button class="btn sm" data-edit="${esc(r.id)}">Editar</button> <button class="btn sm danger" data-del="${esc(r.id)}">✕</button>` }];
    $("#pane", root).innerHTML = `<div class="actions" style="margin-bottom:.8rem"><button class="btn primary" id="add">+ Agregar</button></div>` + table("cat-" + f.tab, cs, c.rows, { pageSize: 60 });
  };
  root.innerHTML = head("Catálogos", "Datos maestros del programa") + `<div class="tabs">${Object.entries(CFG).map(([k, v]) => `<button data-tab="${k}">${v.title}</button>`).join("")}</div><div id="pane"></div>`;
  $$(".tabs button", root).forEach((b) => (b.onclick = () => { f.tab = b.dataset.tab; render(); }));
  render(); bindTables(root, render);
  const edit = (rec) => {
    const c = CFG[f.tab], isNew = !rec;
    formModal({ title: (isNew ? "Agregar · " : "Editar · ") + c.title, values: rec || {}, fields: c.fields(rec),
      onSubmit: async (v, m) => {
        let body = { ...v };
        if (f.tab === "tipos_pago" && isNew) body.id = v.nombre;
        isNew ? await api("data/" + f.tab, "POST", body) : await api(`data/${f.tab}/${encodeURIComponent(rec.id)}`, "PUT", body);
        invalidate(f.tab); m.close(); toast("Guardado"); const t = f.tab; await catalogos(root); f.tab = t; $(`.tabs button[data-tab=${t}]`, root).click();
      } });
  };
  root.onclick = (ev) => {
    const b = ev.target.closest("button"); if (!b) return; const c = CFG[f.tab];
    if (b.id === "add") edit();
    if (b.dataset.edit) edit(c.rows.find((r) => r.id === b.dataset.edit));
    if (b.dataset.del) confirmBox("¿Eliminar este registro?", async () => { await api(`data/${f.tab}/${encodeURIComponent(b.dataset.del)}`, "DELETE"); invalidate(f.tab); toast("Eliminado"); const t = f.tab; await catalogos(root); $(`.tabs button[data-tab=${t}]`, root).click(); });
  };
}

/* ======================= REPORTES ======================= */
export async function reportes(root) {
  const tabs = [...(can("admin", "tesoreria") ? [["morosos", "Morosos"], ["ingresos", "Ingresos"], ["secuencial", "Ingresos secuencial"]] : []), ...(can("admin", "tutor") ? [["notas", "Notas por grupo"]] : [])];
  const f = { tab: tabs[0][0] };
  const draw = async () => {
    $$(".tabs button", root).forEach((b) => b.classList.toggle("on", b.dataset.tab === f.tab));
    const pane = $("#pane", root); pane.onclick = null;
    if (f.tab === "morosos") {
      const { cobros, estudiantes } = await cols("cobros", "estudiantes");
      const sal = saldoPorEstudiante(cobros);
      const rows = estudiantes.filter((e) => sal[e.id]?.saldo > 0.004).map((e) => ({ e, ...sal[e.id] })).sort((a, b) => b.saldo - a.saldo);
      const wa = (r) => { const l = waLink(r.e, r); return l ? ` <a class="btn sm" target="_blank" rel="noopener" href="${esc(l)}" title="Enviar estado de cuenta por WhatsApp">WhatsApp</a>` : ""; };
      pane.innerHTML = `<div class="actions" style="margin-bottom:.8rem"><button class="btn" id="exp">Exportar Excel</button></div>` + table("morosos", [{ k: "id", t: "ID", sort: (r) => r.e.id, render: (r) => esc(r.e.id) }, { k: "n", t: "Estudiante", sort: (r) => r.e.nombre, render: (r) => `<a href="#/estudiantes/${esc(r.e.id)}">${esc(r.e.nombre)}</a>` }, { k: "sede", t: "Sede", sort: (r) => r.e.sede || "", render: (r) => esc(r.e.sede || "") }, { k: "debe", t: "Cargado", num: true, render: (r) => money(r.debe) }, { k: "pago", t: "Pagado", num: true, render: (r) => money(r.pago) }, { k: "saldo", t: "Saldo", num: true, render: (r) => `<span class="pos">${money(r.saldo)}</span>` }, { k: "up", t: "Último pago", sort: (r) => r.ultimoPago || "", render: (r) => fdate(r.ultimoPago) || "—" }, { k: "_", t: "", nosort: true, render: (r) => wa(r) }], rows, { defaultSort: { k: "saldo", dir: -1 }, footer: `Total por cobrar <b>${money(sum(rows, (r) => r.saldo))}</b>`, empty: "Nadie tiene saldo pendiente" });
      $("#exp", root).onclick = () => exportXlsx("morosos", rows.map((r) => ({ ID: r.e.id, Estudiante: r.e.nombre, Sede: r.e.sede, Teléfono: r.e.telefono, Email: r.e.email, Cargado: r.debe, Pagado: r.pago, Saldo: r.saldo, "Último pago": r.ultimoPago })), "Morosos");
    } else if (f.tab === "secuencial") {
      await secuencial(pane, f);
    } else if (f.tab === "ingresos") {
      const { cobros, niveles } = await cols("cobros", "niveles");
      const m = {}; cobros.forEach((c) => { const k = c.fecha.slice(0, 7); const x = (m[k] ||= { mes: k, pagos: 0, n: 0, cargos: 0 }); x.pagos += c.pago || 0; x.cargos += c.debe || 0; if (c.pago > 0) x.n++; });
      const meses = Object.values(m).sort((a, b) => b.mes.localeCompare(a.mes)).map((x) => ({ ...x, pagos: Math.round(x.pagos * 100) / 100, cargos: Math.round(x.cargos * 100) / 100 }));
      const tipos = {}; cobros.filter((c) => c.pago > 0).forEach((c) => (tipos[c.tipo_pago || "—"] = (tipos[c.tipo_pago || "—"] || 0) + c.pago));
      const nMap = idx(niveles); const libros = {}; cobros.forEach((c) => { const k = c.libro || 0; const x = (libros[k] ||= { libro: k, debe: 0, pago: 0 }); x.debe += c.debe || 0; x.pago += c.pago || 0; });
      pane.innerHTML = `<div class="actions" style="margin-bottom:.8rem"><button class="btn" id="exp">Exportar Excel</button></div><div class="grid2"><div class="card"><h2 style="margin-bottom:.7rem">Por tipo de pago</h2>${bars(Object.entries(tipos).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v: Math.round(v * 100) / 100 })))}</div><div class="card"><h2 style="margin-bottom:.7rem">Por libro (cobrado / cargado)</h2>${Object.values(libros).sort((a, b) => a.libro - b.libro).map((x) => `<div style="display:flex;justify-content:space-between;padding:.3rem 0;border-bottom:1px solid var(--line)"><span>Libro ${x.libro || "?"}</span><span>${money(x.pago)} / ${money(x.debe)} · <span class="${x.debe - x.pago > 0.004 ? "pos" : "neg"}">${money(x.debe - x.pago)}</span></span></div>`).join("")}</div></div>` +
        table("ingresos", [{ k: "mes", t: "Mes", render: (r) => mesLabel(r.mes) }, { k: "n", t: "N.º pagos", num: true }, { k: "pagos", t: "Cobrado", num: true, render: (r) => money(r.pagos) }, { k: "cargos", t: "Cargado", num: true, render: (r) => money(r.cargos) }], meses, { defaultSort: { k: "mes", dir: -1 } });
      $("#exp", root).onclick = () => exportXlsx("ingresos_por_mes", meses.map((r) => ({ Mes: r.mes, "N.º pagos": r.n, Cobrado: r.pagos, Cargado: r.cargos })), "Ingresos");
    } else {
      const { notas, cursos, tutores, estudiantes } = await cols("notas", "cursos", "tutores", "estudiantes");
      const tMap = idx(tutores), nByC = idx(notas, "curso_reg_id");
      const g = {}; cursos.forEach((c) => { const x = (g[c.grupo] ||= { grupo: c.grupo, tutor: tMap[c.tutor_id]?.nombre || c.tutor_id, insc: 0, con: [] }); x.insc++; const n = nByC[c.id]; if (n) x.con.push(n); });
      const rows = Object.values(g).map((x) => ({ ...x, prom: x.con.length ? x.con.reduce((a, n) => a + notaPct(n), 0) / x.con.length : null, apr: x.con.filter(aprobado).length })).sort((a, b) => b.grupo.localeCompare(a.grupo));
      pane.innerHTML = `<div class="actions" style="margin-bottom:.8rem"><button class="btn" id="exp">Exportar Excel</button></div>` + table("rep-notas", [{ k: "grupo", t: "Grupo" }, { k: "tutor", t: "Tutor" }, { k: "insc", t: "Inscritos", num: true }, { k: "n", t: "Con nota", num: true, sort: (r) => r.con.length, render: (r) => r.con.length }, { k: "prom", t: "Promedio", num: true, render: (r) => (r.prom == null ? "—" : pct(r.prom)) }, { k: "apr", t: "Aprobados", num: true, render: (r) => (r.con.length ? `${r.apr} (${pct(r.apr / r.con.length)})` : "—") }], rows, { defaultSort: { k: "grupo", dir: -1 }, pageSize: 200 });
      $("#exp", root).onclick = () => exportXlsx("notas_por_grupo", rows.map((r) => ({ Grupo: r.grupo, Tutor: r.tutor, Inscritos: r.insc, "Con nota": r.con.length, "Promedio %": r.prom == null ? "" : Math.round(r.prom * 1000) / 10, Aprobados: r.apr })), "Notas por grupo");
    }
  };
  root.innerHTML = head("Reportes") + `<div class="tabs">${tabs.map(([k, t]) => `<button data-tab="${k}">${t}</button>`).join("")}</div><div id="pane"></div>`;
  $$(".tabs button", root).forEach((b) => (b.onclick = () => { f.tab = b.dataset.tab; draw(); }));
  bindTables(root, draw); draw();
}

/* ---------- Reporte secuencial de ingresos (por nombre y por tipo de pago) ---------- */
const addDay = (ymd, n = 1) => { const d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const r2 = (n) => Math.round(n * 100) / 100;
function resumenIngresos(items) {
  const tipos = [...new Set(items.map((i) => i.tipo_pago))].sort();
  const porTipo = {}, porNombre = {};
  for (const i of items) {
    const t = (porTipo[i.tipo_pago] ||= { tipo: i.tipo_pago, n: 0, total: 0 }); t.n++; t.total += i.pago;
    const p = (porNombre[i.estudiante_id] ||= { id: i.estudiante_id, nombre: i.nombre, n: 0, total: 0, t: {} }); p.n++; p.total += i.pago; p.t[i.tipo_pago] = (p.t[i.tipo_pago] || 0) + i.pago;
  }
  Object.values(porTipo).forEach((x) => (x.total = r2(x.total)));
  Object.values(porNombre).forEach((x) => { x.total = r2(x.total); for (const k in x.t) x.t[k] = r2(x.t[k]); });
  return { tipos, porTipo: Object.values(porTipo).sort((a, b) => b.total - a.total), porNombre: Object.values(porNombre).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")), total: r2(items.reduce((a, i) => a + i.pago, 0)) };
}
function corteHtml(items, tid) {
  const R = resumenIngresos(items);
  const th = (t, num) => `<th class="nosort ${num ? "num" : ""}">${esc(t)}</th>`;
  const tipoTbl = `<div class="tablewrap"><table><thead><tr>${th("Tipo de pago")}${th("N.º pagos", 1)}${th("Total", 1)}</tr></thead><tbody>${R.porTipo.map((x) => `<tr><td>${esc(x.tipo)}</td><td class="num">${x.n}</td><td class="num">${money(x.total)}</td></tr>`).join("")}<tr><td><b>Total</b></td><td class="num"><b>${items.length}</b></td><td class="num"><b>${money(R.total)}</b></td></tr></tbody></table></div>`;
  const nomTbl = table(tid, [{ k: "nombre", t: "Nombre", render: (r) => `${esc(r.nombre)} <small style="color:var(--muted)">${esc(r.id)}</small>` }, { k: "n", t: "Pagos", num: true }, ...R.tipos.map((t) => ({ k: "t_" + t, t, num: true, sort: (r) => r.t[t] || 0, render: (r) => (r.t[t] ? money(r.t[t]) : "—") })), { k: "total", t: "Total", num: true, render: (r) => `<b>${money(r.total)}</b>` }], R.porNombre, { pageSize: 500, footer: R.tipos.map((t) => `${esc(t)}: <b>${money(R.porTipo.find((x) => x.tipo === t).total)}</b>`).join(" · ") + ` · Total <b>${money(R.total)}</b>` });
  return `<div class="cards">${kpi("Total ingresos", money(R.total))}${kpi("Pagos", items.length)}${kpi("Personas", R.porNombre.length)}${kpi("Tipos de pago", R.tipos.length)}</div>
    <div class="card" style="margin-bottom:1rem"><h2 style="margin-bottom:.7rem">Por tipo de pago</h2>${tipoTbl}</div>
    <div class="card" style="margin-bottom:1rem"><h2 style="margin-bottom:.7rem">Por nombre y tipo de pago</h2>${nomTbl}</div>`;
}
function exportCorte(items, name) {
  const R = resumenIngresos(items);
  const hojas = [
    ["Por nombre", R.porNombre.map((r) => ({ ID: r.id, Nombre: r.nombre, Pagos: r.n, ...Object.fromEntries(R.tipos.map((t) => [t, r.t[t] || 0])), Total: r.total }))],
    ["Por tipo de pago", [...R.porTipo.map((x) => ({ "Tipo de pago": x.tipo, "N.º pagos": x.n, Total: x.total })), { "Tipo de pago": "TOTAL", "N.º pagos": items.length, Total: R.total }]],
    ["Detalle", items.map((i) => ({ Fecha: i.fecha, ID: i.estudiante_id, Nombre: i.nombre, "Tipo de pago": i.tipo_pago, Libro: i.libro ?? "", Monto: i.pago }))],
  ];
  if (!window.XLSX) return exportXlsx(name, hojas[0][1], hojas[0][0]);
  const wb = XLSX.utils.book_new();
  for (const [n, rows] of hojas) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), n);
  XLSX.writeFile(wb, name + ".xlsx");
}
async function secuencial(pane, f) {
  const [cortes, { cobros, estudiantes }] = await Promise.all([api("cortes"), cols("cobros", "estudiantes")]);
  const eMap = idx(estudiantes);
  const usados = new Set(cortes.flatMap((c) => c.items.map((i) => i.id)));
  const ultimo = cortes.reduce((a, c) => (!a || c.numero > a.numero ? c : a), null);
  const pend = cobros.filter((c) => c.pago > 0 && !usados.has(c.id));
  const minPend = pend.reduce((a, c) => (!a || c.fecha < a ? c.fecha : a), null);
  const st = (f.sec ||= { desde: ultimo ? addDay(ultimo.hasta) : minPend || today(), hasta: today() });
  const prox = (ultimo?.numero || 0) + 1;
  const redraw = () => secuencial(pane, f);
  let items = [];
  // El formulario se dibuja una sola vez: al cambiar una fecha solo se redibuja la parte de abajo,
  // así el campo no pierde el foco mientras el usuario escribe la fecha con el teclado.
  pane.innerHTML = `<div class="card" style="margin-bottom:1rem">
      <h2 style="margin-bottom:.4rem">Próximo reporte: N.º ${prox}</h2>
      <p style="margin:0 0 .7rem;color:var(--muted)">Cada reporte incluye solo los pagos que no salieron en un reporte anterior. ${ultimo ? `El último (N.º ${ultimo.numero}) cubrió del ${fdate(ultimo.desde)} al ${fdate(ultimo.hasta)}.` : "Aún no hay reportes generados."}</p>
      <div class="row"><div class="field"><label>Desde</label><input type="date" id="sq-desde" min="2000-01-01" max="2100-12-31" value="${esc(st.desde)}"></div><div class="field"><label>Hasta</label><input type="date" id="sq-hasta" min="2000-01-01" max="2100-12-31" value="${esc(st.hasta)}"></div><div class="field"><label>Nota (opcional)</label><input id="sq-nota" placeholder="Ej. entregado a tesorería de la iglesia"></div></div>
      <div id="sq-acc"></div>
    </div><div id="sq-dyn"></div>`;
  const body = () => {
    items = pend.filter((c) => c.fecha >= st.desde && c.fecha <= st.hasta).sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((c) => ({ id: c.id, fecha: c.fecha, estudiante_id: c.estudiante_id, nombre: eMap[c.estudiante_id]?.nombre || c.estudiante_id, tipo_pago: c.tipo_pago || "—", pago: c.pago, libro: c.libro ?? null }));
    const atrasados = pend.filter((c) => c.fecha < st.desde);
    $("#sq-acc", pane).innerHTML = `${atrasados.length ? `<div class="err" style="margin:.5rem 0">Hay ${atrasados.length} pago(s) sin reportar con fecha anterior al ${fdate(st.desde)} (${money(sum(atrasados, (c) => c.pago))}), probablemente registrados tarde. <button class="btn sm" id="sq-incl">Incluirlos</button></div>` : ""}
      ${st.desde > st.hasta ? '<div class="err" style="margin:.5rem 0">La fecha desde es posterior a la fecha hasta.</div>' : ""}
      <div class="actions" style="margin-top:.6rem"><button class="btn primary" id="sq-gen" ${items.length ? "" : "disabled"}>Generar reporte N.º ${prox}</button><button class="btn" id="sq-exp">Exportar vista previa</button></div>`;
    $("#sq-dyn", pane).innerHTML = `<h2 style="margin:.4rem 0 .7rem">Vista previa ${items.length ? "" : "· sin pagos nuevos en ese rango"}</h2>
    ${items.length ? corteHtml(items, "sec-prev") : '<div class="empty card">No hay pagos sin reportar entre esas fechas.</div>'}
    <div class="card" style="margin-top:1rem"><h2 style="margin-bottom:.7rem">Reportes generados</h2>
    ${table("sec-hist", [{ k: "numero", t: "N.º", num: true }, { k: "desde", t: "Desde", render: (r) => fdate(r.desde) }, { k: "hasta", t: "Hasta", render: (r) => fdate(r.hasta) }, { k: "n", t: "Pagos", num: true }, { k: "total", t: "Total", num: true, render: (r) => money(r.total) }, { k: "creado_en", t: "Generado", render: (r) => `${fdate(r.creado_en.slice(0, 10))} · ${esc(r.creado_por || "")}` }, { k: "nota", t: "Nota", wrap: true, render: (r) => esc(r.nota || "") }, { k: "_", t: "", nosort: true, render: (r) => `<button class="btn sm" data-ver="${esc(r.id)}">Ver</button>${can("admin") && r.numero === ultimo.numero ? ` <button class="btn sm danger" data-anular="${esc(r.id)}">Anular</button>` : ""}` }], cortes, { defaultSort: { k: "numero", dir: -1 }, empty: "Aún no hay reportes" })}</div>`;
  };
  // Solo se aplica una fecha completa y razonable (mientras se escribe, el año pasa por 0002, 0020, 0202…)
  const okDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "2000-01-01" && v <= "2100-12-31";
  for (const k of ["desde", "hasta"]) {
    const inp = $("#sq-" + k, pane);
    inp.oninput = inp.onchange = () => { if (okDate(inp.value) && inp.value !== st[k]) { st[k] = inp.value; body(); } };
    inp.onblur = () => { if (!okDate(inp.value)) inp.value = st[k]; };
  }
  body();
  $("#sq-acc", pane).onclick = async (e) => {
    if (e.target.id === "sq-incl") { st.desde = minPend; $("#sq-desde", pane).value = minPend; body(); }
    else if (e.target.id === "sq-exp") exportCorte(items, `ingresos_vista_previa_${st.desde}_${st.hasta}`);
    else if (e.target.id === "sq-gen") gen(e);
  };
  const gen = async (e) => {
    if (st.desde > st.hasta) return toast("La fecha desde no puede ser posterior a la fecha hasta", true);
    e.target.disabled = true;
    try {
      const r = await api("cortes", "POST", { desde: st.desde, hasta: st.hasta, nota: $("#sq-nota", pane).value });
      toast(`Reporte N.º ${r.numero} generado: ${r.n} pagos, ${money(r.total)}`);
      f.sec = null; await redraw(); verCorte(r);
    } catch (ex) { toast(ex.message, true); e.target.disabled = false; }
  };
  pane.onclick = (ev) => {
    const v = ev.target.closest("[data-ver]"), a = ev.target.closest("[data-anular]");
    if (v) verCorte(cortes.find((c) => c.id === v.dataset.ver));
    if (a) { const c = cortes.find((x) => x.id === a.dataset.anular); confirmBox(`¿Anular el reporte N.º ${c.numero}? Sus ${c.n} pagos volverán a quedar pendientes para el próximo reporte.`, async () => { await api("cortes/" + c.id, "DELETE"); toast("Reporte anulado"); f.sec = null; await redraw(); }, "Anular"); }
  };
}
function verCorte(c) {
  const m = modal(`Reporte de ingresos N.º ${c.numero}`, `<div class="sub" style="margin-bottom:.8rem"><b>${esc(S.settings.nombre_programa)}</b> · Del ${fdate(c.desde)} al ${fdate(c.hasta)} · Generado el ${fdate(c.creado_en.slice(0, 10))} por ${esc(c.creado_por || "")}${c.nota ? ` · ${esc(c.nota)}` : ""}</div>` + corteHtml(c.items, "sec-ver-" + c.id) +
    `<div class="actions noprint" style="justify-content:flex-end;margin-top:1rem"><button class="btn" id="cx">Exportar Excel</button><button class="btn" id="cp">Imprimir / PDF</button></div>`, { wide: true });
  $("#cx", m.el).onclick = () => exportCorte(c.items, `reporte_ingresos_${String(c.numero).padStart(3, "0")}`);
  $("#cp", m.el).onclick = () => { document.body.classList.add("printing"); window.print(); };
  window.addEventListener("afterprint", () => document.body.classList.remove("printing"), { once: true });
}

/* ======================= USUARIOS Y AJUSTES (admin) ======================= */
export async function usuarios(root) {
  const [users, tutores] = await Promise.all([api("users"), col("tutores")]);
  const ROL = { admin: "Administrador", tesoreria: "Tesorería", tutor: "Tutor" };
  const render = () => {
    $("#tbl", root).innerHTML = table("usr", [{ k: "usuario", t: "Usuario" }, { k: "nombre", t: "Nombre" }, { k: "rol", t: "Rol", render: (u) => `<span class="pill ${u.rol === "admin" ? "warn" : "mute"}">${ROL[u.rol]}</span>` }, { k: "tutor_id", t: "Tutor vinculado", render: (u) => esc(tutores.find((t) => t.id === u.tutor_id)?.nombre || "") }, { k: "activo", t: "Estado", render: (u) => (u.activo ? '<span class="pill ok">Activo</span>' : '<span class="pill bad">Inactivo</span>') }, { k: "_", t: "", nosort: true, render: (u) => `<button class="btn sm" data-edit="${esc(u.id)}">Editar</button> ${u.id !== S.user.id ? `<button class="btn sm danger" data-del="${esc(u.id)}">✕</button>` : ""}` }], users);
  };
  root.innerHTML = head("Usuarios y ajustes", "Quién entra a la aplicación y qué puede hacer", `<button class="btn" id="cfg">Ajustes del programa</button><button class="btn primary" id="new">+ Nuevo usuario</button>`) +
    `<div class="card" style="margin-bottom:1rem"><b>Permisos por rol</b><ul style="margin:.5rem 0 0;padding-left:1.2rem;color:var(--muted)"><li><b>Administrador:</b> todo, incluidos catálogos y usuarios.</li><li><b>Tesorería:</b> cobros, estado de cuenta y reportes de ingresos (incluido el secuencial) y morosos. No ve notas.</li><li><b>Tutor:</b> solo los grupos donde él es tutor; captura y consulta notas. No ve cobros.</li></ul></div><div id="tbl"></div>`;
  render(); bindTables(root, render);
  const form = (u) => formModal({
    title: u ? "Editar usuario" : "Nuevo usuario", values: u ? { ...u, activo: u.activo ? "1" : "0" } : { rol: "tutor", activo: "1" },
    fields: [{ name: "usuario", label: "Usuario", required: true, autocomplete: "off" }, { name: "nombre", label: "Nombre", required: true }, { name: "rol", label: "Rol", type: "select", blank: false, options: Object.entries(ROL).map(([v, t]) => ({ v, t })) }, { name: "tutor_id", label: "Tutor vinculado (solo rol Tutor)", type: "select", options: opts(tutores, (t) => t.id, (t) => `${t.nombre} (${t.id})`) }, { name: "password", label: u ? "Nueva contraseña (opcional)" : "Contraseña", type: "password", required: !u, autocomplete: "new-password", hint: "Mínimo 8 caracteres" }, { name: "activo", label: "Estado", type: "select", blank: false, options: [{ v: "1", t: "Activo" }, { v: "0", t: "Inactivo" }] }],
    onSubmit: async (v, m) => { const body = { ...v, activo: v.activo === "1" }; if (!body.password) delete body.password; u ? await api("users/" + u.id, "PUT", body) : await api("users", "POST", body); m.close(); toast("Usuario guardado"); await usuarios(root); },
  });
  root.onclick = (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.id === "new") form();
    if (b.dataset.edit) form(users.find((x) => x.id === b.dataset.edit));
    if (b.dataset.del) confirmBox("¿Eliminar este usuario?", async () => { await api("users/" + b.dataset.del, "DELETE"); toast("Eliminado"); await usuarios(root); });
    if (b.id === "cfg") ajustes();
  };
  const ajustes = () => {
    const ej = { e: { id: "PAN-001", nombre: "María José Pérez", sede: "PANAMA" }, s: { debe: 75, pago: 25, ultimoPago: today() } };
    const m = formModal({ title: "Ajustes del programa", wide: true, values: { ...S.settings, mensaje_whatsapp: S.settings.mensaje_whatsapp || WA_DEFAULT }, fields: [{ name: "nombre_programa", label: "Nombre del programa", required: true }, { name: "nota_minima", label: "Nota mínima para aprobar (%)", type: "number", min: 0, max: 100, step: "0.1", required: true }, { name: "precio_libro", label: "Precio estándar por libro ($)", type: "number", min: 0, step: "0.01", required: true }, { name: "mensaje_whatsapp", label: "Mensaje de WhatsApp del estado de cuenta", type: "textarea", rows: 5, maxlength: 1500, hint: "Se usa en el botón WhatsApp de Reportes → Morosos y en la ficha del estudiante. Toca una variable para insertarla donde está el cursor." }],
      extra: `<div class="wa-vars">${WA_VARS.map(([k, t]) => `<button type="button" class="btn sm" data-var="${k}" title="${esc(t)}">{${k}}</button>`).join("")}<button type="button" class="btn sm" id="wa-reset">Restaurar mensaje original</button></div><div class="wa-prev"><small>Vista previa (estudiante de ejemplo)</small><div id="wa-prev"></div></div>`,
      onSubmit: async (v, mm) => { S.settings = await api("settings", "PUT", v); mm.close(); toast("Ajustes guardados"); } });
    const ta = $("textarea[name=mensaje_whatsapp]", m.el), prev = $("#wa-prev", m.el), prog = $("input[name=nombre_programa]", m.el);
    const upd = () => { prev.textContent = waTexto({ ...waVars(ej.e, ej.s), programa: prog.value }, ta.value); };
    ta.addEventListener("input", upd); prog.addEventListener("input", upd); upd();
    m.el.addEventListener("click", (ev) => {
      const vb = ev.target.closest("[data-var]");
      if (vb) { const ins = `{${vb.dataset.var}}`, a = ta.selectionStart ?? ta.value.length, z = ta.selectionEnd ?? a; ta.value = ta.value.slice(0, a) + ins + ta.value.slice(z); ta.focus(); ta.setSelectionRange(a + ins.length, a + ins.length); upd(); }
      if (ev.target.closest("#wa-reset")) { ta.value = WA_DEFAULT; upd(); }
    });
  };
}

/* ---- Importador masivo de imágenes de AppSheet (carpetas ENTRADAS_Images / DESGLOSES_Images) ---- */
async function importer(rows, carpeta, donde) {
  const refs = {}; rows.forEach((c) => { if (c.imagen) refs[imgName(c.imagen)] = c; });
  const names = Object.keys(refs);
  const have = new Set(await api("comprobantes"));
  const pend = names.filter((n) => !have.has(n)).length;
  const m = modal("Importar comprobantes", `<p>Hay <b>${names.length}</b> imágenes referenciadas en ${esc(donde)}; <b>${names.length - pend}</b> ya están cargadas y <b>${pend}</b> faltan.</p>
    <p style="color:var(--muted)">Selecciona las fotos de la carpeta <code>${esc(carpeta)}</code> de AppSheet (puedes elegir todas con Ctrl+A). Solo se suben las que coinciden por nombre con un registro y aún no están cargadas.</p>
    <div class="field"><input type="file" id="files" accept="image/*" multiple></div><div id="sum" style="margin:.5rem 0"></div><div class="actions" style="justify-content:flex-end"><button class="btn" data-close2>Cerrar</button><button class="btn primary" id="go" disabled>Subir</button></div>`);
  $("[data-close2]", m.el).onclick = m.close;
  let todo = [];
  $("#files", m.el).onchange = (e) => {
    const sel = [...e.target.files]; const match = sel.filter((f) => refs[f.name]); const nuevos = match.filter((f) => !have.has(f.name));
    todo = nuevos;
    $("#sum", m.el).innerHTML = `${sel.length} archivos elegidos · <b>${nuevos.length}</b> por subir · ${match.length - nuevos.length} ya cargados · ${sel.length - match.length} sin registro asociado (se ignoran)`;
    $("#go", m.el).disabled = !nuevos.length;
  };
  $("#go", m.el).onclick = async (ev) => {
    ev.target.disabled = true; let ok = 0; const errs = [];
    for (const [i, f] of todo.entries()) {
      $("#sum", m.el).innerHTML = `Subiendo ${i + 1} de ${todo.length}… <progress value="${i}" max="${todo.length}" style="width:100%"></progress>`;
      try { await uploadImage(f.name, await compressImage(f)); ok++; } catch (e) { errs.push(`${f.name}: ${e.message}`); }
    }
    $("#sum", m.el).innerHTML = `<b>${ok}</b> subidos${errs.length ? ` · <span class="pos">${errs.length} con error</span><ul>${errs.slice(0, 10).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : " correctamente."}`;
    toast(`${ok} comprobantes cargados`, errs.length > 0);
  };
}

/* ======================= GRUPOS ======================= */
const libroDe = (curso, niveles) => {
  const m = /^N(\d)L(\d)$/.exec(curso || ""); if (!m) return curso || "";
  const n = niveles.find((x) => x.nivel === +m[1] && x.libro === +m[2]);
  return `${curso} · ${n ? n.nombre : `Nivel ${m[1]} Libro ${m[2]}`}`;
};

export async function grupos(root, param) {
  const d = await cols("grupos", "cursos", "tutores", "salones", "niveles", "estudiantes");
  const tMap = idx(d.tutores), sMap = idx(d.salones), eMap = idx(d.estudiantes);
  const admin = can("admin");
  const inscr = {}; d.cursos.forEach((c) => (inscr[c.grupo] ||= []).push(c));
  const f = { q: "", anio: "", tutor: "", salon: "", estado: "" };
  const salonTxt = (g) => (g.salon_id && sMap[g.salon_id] ? `${sMap[g.salon_id].ubicacion} (${sMap[g.salon_id].sede || ""})` : "");
  const filtered = () => d.grupos.filter((g) => (!f.q || norm(g.id + " " + (tMap[g.tutor_id]?.nombre || "") + " " + libroDe(g.curso, d.niveles)).includes(norm(f.q))) && (!f.anio || String(g.anio) === f.anio) && (!f.tutor || g.tutor_id === f.tutor) && (!f.salon || (f.salon === "-" ? !g.salon_id : g.salon_id === f.salon)) && (!f.estado || g.estado === f.estado));
  const estadoPill = (g) => (g.estado === "ACTIVO" ? '<span class="pill ok">Activo</span>' : '<span class="pill mute">Finalizado</span>');
  const render = () => {
    const cs = [
      { k: "id", t: "Grupo", render: (g) => `<a href="#/grupos/${encodeURIComponent(g.id)}">${esc(g.id)}</a>` },
      { k: "anio", t: "Año" },
      { k: "curso", t: "Libro", sort: (g) => g.curso, render: (g) => esc(libroDe(g.curso, d.niveles)) },
      { k: "tutor", t: "Tutor", sort: (g) => tMap[g.tutor_id]?.nombre || g.tutor_id, render: (g) => esc(tMap[g.tutor_id]?.nombre || g.tutor_id) },
      { k: "salon", t: "Salón", sort: (g) => salonTxt(g), render: (g) => (salonTxt(g) ? esc(salonTxt(g)) : '<span class="pill warn">Sin salón</span>') },
      { k: "horario", t: "Horario" },
      { k: "n", t: "Inscritos", num: true, sort: (g) => (inscr[g.id] || []).length, render: (g) => (inscr[g.id] || []).length },
      { k: "estado", t: "Estado", render: estadoPill },
      { k: "_", t: "", nosort: true, render: (g) => `<button class="btn sm" data-ver="${esc(g.id)}">Ver</button>${admin ? ` <button class="btn sm" data-edit="${esc(g.id)}">Editar</button> <button class="btn sm danger" data-del="${esc(g.id)}">✕</button>` : ""}` },
    ];
    $("#tbl", root).innerHTML = table("grp", cs, filtered(), { defaultSort: { k: "anio", dir: -1 }, pageSize: 200 });
  };
  const years = [...new Set(d.grupos.map((g) => g.anio))].sort().reverse();
  root.innerHTML = head("Grupos", "Cada grupo conecta tutor, salón, libro y estudiantes", `<button class="btn" id="exp">Exportar Excel</button>${admin ? '<button class="btn primary" id="new">+ Nuevo grupo</button>' : ""}`) +
    `<div class="filters"><input class="grow" id="q" placeholder="Buscar grupo, tutor o libro…"><select id="anio"><option value="">Todos los años</option>${years.map((a) => `<option>${a}</option>`).join("")}</select><select id="tutor"><option value="">Todos los tutores</option>${d.tutores.map((t) => `<option value="${esc(t.id)}">${esc(t.nombre)}</option>`).join("")}</select><select id="salon"><option value="">Todos los salones</option><option value="-">Sin salón</option>${d.salones.map((s) => `<option value="${esc(s.id)}">${esc(s.ubicacion)} (${esc(s.sede || "")})</option>`).join("")}</select><select id="estado"><option value="">Activos y finalizados</option><option value="ACTIVO">Activos</option><option value="FINALIZADO">Finalizados</option></select></div><div id="tbl"></div>`;
  render(); bindTables(root, render);
  $("#q", root).oninput = (e) => { f.q = e.target.value; render(); };
  for (const k of ["anio", "tutor", "salon", "estado"]) $("#" + k, root).onchange = (e) => { f[k] = e.target.value; render(); };
  $("#exp", root).onclick = () => exportXlsx("grupos", filtered().map((g) => ({ Grupo: g.id, Año: g.anio, Curso: g.curso, Libro: libroDe(g.curso, d.niveles).split(" · ")[1], "ID tutor": g.tutor_id, Tutor: tMap[g.tutor_id]?.nombre, Salón: sMap[g.salon_id]?.ubicacion || "", Sede: sMap[g.salon_id]?.sede || "", Horario: g.horario || "", Estado: g.estado, Inscritos: (inscr[g.id] || []).length })), "Grupos");

  const reload = async (keepId) => { invalidate("grupos", "cursos"); await grupos(root, keepId); };
  const cursoOptions = () => {
    const set = new Map(); d.niveles.forEach((n) => set.set(`N${n.nivel}L${n.libro}`, n.nombre)); d.grupos.forEach((g) => !set.has(g.curso) && set.set(g.curso, ""));
    return [...set.entries()].sort().map(([k, n]) => ({ v: k, t: n ? `${k} · ${n}` : k }));
  };
  const form = (g) => formModal({
    title: g ? `Editar grupo ${g.id}` : "Nuevo grupo", values: g || { anio: new Date().getFullYear(), estado: "ACTIVO" },
    fields: [
      { name: "anio", label: "Año", type: "number", min: 2000, max: 2100, required: true },
      { name: "curso", label: "Libro", type: "select", required: true, blank: "Selecciona…", options: cursoOptions() },
      { name: "tutor_id", label: "Tutor", type: "select", required: true, blank: "Selecciona…", options: opts(d.tutores, (t) => t.id, (t) => `${t.nombre} (nivel ${t.nivel})`) },
      { name: "salon_id", label: "Salón", type: "select", blank: "Sin salón asignado", options: opts(d.salones, (s) => s.id, (s) => `${s.ubicacion} · ${s.sede || ""}`) },
      { name: "horario", label: "Horario", hint: "Ej. Sábados 9:00 am" },
      { name: "estado", label: "Estado", type: "select", blank: false, options: [{ v: "ACTIVO", t: "Activo" }, { v: "FINALIZADO", t: "Finalizado" }] },
    ],
    extra: g ? '<p style="color:var(--muted);font-size:.85rem">El código del grupo no cambia. Si cambias tutor, libro o año, se actualiza en todas sus inscripciones.</p>' : "",
    onSubmit: async (v, m) => { g ? await api("data/grupos/" + encodeURIComponent(g.id), "PUT", v) : await api("data/grupos", "POST", v); m.close(); toast("Grupo guardado"); await reload(); },
  });

  function detalle(id) {
    const g = d.grupos.find((x) => x.id === id); if (!g) return toast("Grupo no encontrado", true);
    const ins = (inscr[id] || []).map((c) => ({ ...c, e: eMap[c.estudiante_id] })).sort((a, b) => (a.e?.nombre || "").localeCompare(b.e?.nombre || ""));
    const libres = d.estudiantes.filter((e) => !ins.some((c) => c.estudiante_id === e.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
    const m = modal(`Grupo ${g.id}`, `<div class="cards"><div class="card kpi"><div class="l">Libro</div><div style="font-weight:650;margin-top:.2rem">${esc(libroDe(g.curso, d.niveles))}</div><div class="n">Año ${g.anio} · ${estadoPill(g)}</div></div>
      <div class="card kpi"><div class="l">Tutor</div><div style="font-weight:650;margin-top:.2rem">${esc(tMap[g.tutor_id]?.nombre || g.tutor_id)}</div><div class="n">${esc(g.tutor_id)}</div></div>
      <div class="card kpi"><div class="l">Salón</div><div style="font-weight:650;margin-top:.2rem">${salonTxt(g) ? esc(salonTxt(g)) : "Sin salón asignado"}</div><div class="n">${esc(g.horario || "Sin horario")}</div></div></div>
      <h3 style="margin:.4rem 0 .6rem">Estudiantes inscritos (${ins.length})</h3>
      ${admin ? `<div class="filters"><select id="addE" class="grow" style="max-width:420px"><option value="">Agregar estudiante…</option>${libres.map((e) => `<option value="${esc(e.id)}">${esc(e.nombre)} (${esc(e.id)})</option>`).join("")}</select><button class="btn primary" id="addB" style="flex:0 0 auto">Inscribir</button></div>` : ""}
      ${table("grp-ins-" + id, [{ k: "n", t: "Estudiante", sort: (c) => c.e?.nombre || "", render: (c) => `<a href="#/estudiantes/${esc(c.estudiante_id)}">${esc(c.e?.nombre || c.estudiante_id)}</a>` }, { k: "sede", t: "Sede", render: (c) => esc(c.e?.sede || "") }, { k: "tel", t: "Teléfono", render: (c) => esc(c.e?.telefono || "") }, ...(admin ? [{ k: "_", t: "", nosort: true, render: (c) => `<button class="btn sm danger" data-quitar="${esc(c.id)}">Quitar</button>` }] : [])], ins, { pageSize: 500, empty: "Aún no hay estudiantes inscritos" })}
      <div class="actions noprint" style="justify-content:flex-end;margin-top:1rem">${can("admin", "tutor") ? '<a class="btn" href="#/notas">Ir a notas</a>' : ""}${admin ? '<button class="btn" id="edG">Editar grupo</button>' : ""}</div>`,
      { wide: true, onClose: () => { if (location.hash.startsWith("#/grupos/")) history.replaceState(null, "", "#/grupos"); } });
    if (admin) {
      $("#edG", m.el).onclick = () => { m.close(); form(g); };
      $("#addB", m.el).onclick = async () => { const e = $("#addE", m.el).value; if (!e) return; try { await api("data/cursos", "POST", { estudiante_id: e, grupo: id }); toast("Estudiante inscrito"); m.close(); await reload(id); } catch (x) { toast(x.message, true); } };
      m.el.addEventListener("click", (ev) => { const b = ev.target.closest("[data-quitar]"); if (!b) return; const c = ins.find((x) => x.id === b.dataset.quitar); confirmBox(`¿Quitar a ${c.e?.nombre} del grupo ${id}?`, async () => { await api("data/cursos/" + c.id, "DELETE"); toast("Inscripción eliminada"); m.close(); await reload(id); }, "Quitar"); });
    }
  }
  root.onclick = (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.id === "new") form();
    if (b.dataset.ver) detalle(b.dataset.ver);
    if (b.dataset.edit) form(d.grupos.find((x) => x.id === b.dataset.edit));
    if (b.dataset.del) confirmBox(`¿Eliminar el grupo ${b.dataset.del}?`, async () => { await api("data/grupos/" + encodeURIComponent(b.dataset.del), "DELETE"); toast("Grupo eliminado"); await reload(); });
  };
  if (param) detalle(param);
}

/* ======================= ASISTENCIA Y PRUEBAS ======================= */
const A_OPT = [["P", "✓ Puntual", "g"], ["T", "✗ Tarde", "y"], ["F", "Falta", "r"]];
const P_OPT = [["C", "✓ Correcta", "g"], ["I", "✗ Incompleta", "y"], ["N", "No hecha", "r"]];
const symA = { P: '<span class="cg">✓</span>', T: '<span class="cy">✗</span>', F: '<span class="cr">○</span>' };
const symP = { C: '<span class="cg">✓</span>', I: '<span class="cy">✗</span>', N: '<span class="cr">○</span>' };
const sg = (key, id, cur, opts) => `<div class="sg" data-id="${esc(id)}" data-k="${key}">${opts.map(([v, t, c]) => `<button type="button" data-v="${v}" class="${c} ${cur === v ? "on" : ""}">${t}</button>`).join("")}</div>`;
const nf1 = (n) => (n == null ? "—" : (Math.round(n * 10) / 10).toFixed(1) + "%");

export async function asistencia(root) {
  const d = await cols("grupos", "cursos", "tutores", "notas", "asistencia", "estudiantes", "niveles");
  const tMap = idx(d.tutores), eMap = idx(d.estudiantes), nByC = idx(d.notas, "curso_reg_id");
  const gl = [...d.grupos].sort((a, b) => (a.estado === b.estado ? 0 : a.estado === "ACTIVO" ? -1 : 1) || b.anio - a.anio || a.id.localeCompare(b.id));
  if (!gl.length) { root.innerHTML = head("Asistencia") + '<div class="card empty">No tienes grupos asignados.</div>'; return; }
  const f = { grupo: S.asisGrupo && gl.some((g) => g.id === S.asisGrupo) ? S.asisGrupo : gl[0].id, tab: "semana", semana: null };
  const insc = () => d.cursos.filter((c) => c.grupo === f.grupo).sort((a, b) => (eMap[a.estudiante_id]?.nombre || "").localeCompare(eMap[b.estudiante_id]?.nombre || ""));
  const rec = (cid) => d.asistencia.find((r) => r.curso_reg_id === cid);
  const examPct = (cid) => (nByC[cid] ? notaPct(nByC[cid]) * 100 : null);
  const g0 = () => d.grupos.find((g) => g.id === f.grupo);
  const defaultWeek = () => { const rs = d.asistencia.filter((r) => r.grupo === f.grupo); for (let w = 1; w <= 12; w++) if (!rs.some((r) => r.semanas[w])) return w; return 12; };

  const draw = () => {
    f.semana ||= defaultWeek(); S.asisGrupo = f.grupo;
    const g = g0(), rows = insc();
    $$(".tabs button", root).forEach((b) => b.classList.toggle("on", b.dataset.tab === f.tab));
    const pane = $("#pane", root);
    if (f.tab === "semana") {
      const sem = (c) => rec(c.id)?.semanas[f.semana] || {};
      pane.innerHTML = `<div class="legend"><span><b>Asistencia:</b> puntual 0 · tarde −5 · falta −10</span><span><b>Pruebas y trabajos:</b> correcta 0 · incompleta −5 · no hecha −10</span></div>
        <div class="filters"><select id="semana" style="max-width:200px">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === f.semana ? "selected" : ""}>Semana ${i + 1}${d.asistencia.some((r) => r.grupo === f.grupo && r.semanas[i + 1]) ? " ✔" : ""}</option>`).join("")}</select><button class="btn" id="allP" style="flex:0 0 auto">Todos puntuales</button><button class="btn" id="allC" style="flex:0 0 auto">Todas las pruebas correctas</button></div>
        ${rows.length ? `<div class="tablewrap"><table><thead><tr><th class="nosort">Estudiante</th><th class="nosort">Asistencia (A)</th><th class="nosort">Pruebas (P)</th></tr></thead><tbody>${rows.map((c) => { const s = sem(c); return `<tr data-c="${esc(c.id)}" data-a="${s.a || ""}" data-p="${s.p || ""}"><td>${esc(eMap[c.estudiante_id]?.nombre || c.estudiante_id)}</td><td>${sg("a", c.id, s.a, A_OPT)}</td><td>${sg("p", c.id, s.p, P_OPT)}</td></tr>`; }).join("")}</tbody></table></div>
        <div class="actions" style="justify-content:flex-end;margin-top:.8rem"><button class="btn primary" id="save">Guardar semana ${f.semana}</button></div>` : '<div class="card empty">Este grupo no tiene estudiantes inscritos.</div>'}`;
      $("#semana", root).onchange = (e) => { f.semana = +e.target.value; draw(); };
      const setAll = (k, v) => $$("tr[data-c]", root).forEach((tr) => { tr.dataset[k] = v; $$(`.sg[data-k=${k}] button`, tr).forEach((b) => b.classList.toggle("on", b.dataset.v === v)); });
      $("#allP", root)?.addEventListener("click", () => setAll("a", "P")); $("#allC", root)?.addEventListener("click", () => setAll("p", "C"));
      $("#save", root)?.addEventListener("click", async (ev) => {
        ev.target.disabled = true;
        try {
          const items = $$("tr[data-c]", root).map((tr) => ({ curso_reg_id: tr.dataset.c, a: tr.dataset.a || null, p: tr.dataset.p || null }));
          const saved = await api("semana", "POST", { grupo: f.grupo, semana: f.semana, items });
          d.asistencia = [...d.asistencia.filter((r) => r.grupo !== f.grupo), ...saved]; invalidate("asistencia");
          toast(`Semana ${f.semana} guardada`); if (f.semana < 12) f.semana++; draw();
        } catch (e) { toast(e.message, true); ev.target.disabled = false; }
      });
    } else {
      const calc = rows.map((c) => ({ c, r: calcRegistro(rec(c.id), examPct(c.id)) }));
      pane.innerHTML = `<div class="legend"><span><span class="cg">✓</span> bien</span><span><span class="cy">✗</span> tarde / incompleta</span><span><span class="cr">○</span> falta / no hecha</span><span>Cada semana: <b>asistencia · prueba</b>. Total = (asistencia + pruebas + examen) ÷ 3. Aprueba con ≥ ${S.settings.nota_minima}%.</span></div>
        <div class="actions" style="margin-bottom:.8rem"><button class="btn" id="exp">Exportar Excel</button><button class="btn" id="prt">Imprimir</button></div>
        <div class="tablewrap"><table class="mx"><thead><tr><th class="nosort">Estudiante</th>${Array.from({ length: 12 }, (_, i) => `<th class="nosort">${i + 1}</th>`).join("")}<th class="nosort">Asist.</th><th class="nosort">Pruebas</th><th class="nosort">Examen</th><th class="nosort noprint">Errores examen</th><th class="nosort">Total</th><th class="nosort">Resultado</th></tr></thead><tbody>${calc.map(({ c, r }) => { const rc = rec(c.id); return `<tr data-c="${esc(c.id)}"><td>${esc(eMap[c.estudiante_id]?.nombre || c.estudiante_id)}</td>${Array.from({ length: 12 }, (_, i) => { const w = rc?.semanas[i + 1]; return `<td class="pair">${w ? (w.a ? symA[w.a] : '<span class="cn">·</span>') + (w.p ? symP[w.p] : '<span class="cn">·</span>') : '<span class="cn">··</span>'}</td>`; }).join("")}<td>${nf1(r.asist)}</td><td>${nf1(r.pru)}</td><td>${nf1(r.examen)}</td><td class="noprint"><input type="number" min="0" max="100" step="1" placeholder="${nByC[c.id] ? "" : "—"}" aria-label="Errores del examen"></td><td><b>${nf1(r.total)}</b></td><td>${r.total == null ? '<span class="pill mute">Incompleto</span>' : r.total >= S.settings.nota_minima ? '<span class="pill ok">Aprobado</span>' : '<span class="pill bad">Reprobado</span>'}</td></tr>`; }).join("")}</tbody></table></div>
        <p class="sub" style="color:var(--muted);margin-top:.6rem">Examen final: escribe los <b>errores</b> (100 menos 1 punto por cada pregunta o parte incorrecta) y pulsa Guardar. Si ya había una nota en el módulo Notas, se muestra aquí como examen.</p>
        <div class="actions noprint" style="justify-content:flex-end;margin-top:.6rem"><button class="btn primary" id="saveEx">Guardar exámenes</button></div>`;
      $("#prt", root).onclick = () => window.print();
      $("#exp", root).onclick = () => exportXlsx("registro_" + f.grupo, calc.map(({ c, r }) => { const rc = rec(c.id); const o = { Estudiante: eMap[c.estudiante_id]?.nombre }; for (let i = 1; i <= 12; i++) { const w = rc?.semanas[i]; o[`S${i} Asist`] = w?.a || ""; o[`S${i} Prueba`] = w?.p || ""; } return { ...o, "Asistencia %": r.asist ?? "", "Pruebas %": r.pru ?? "", "Examen %": r.examen == null ? "" : Math.round(r.examen * 10) / 10, "Total %": r.total == null ? "" : Math.round(r.total * 10) / 10, Resultado: r.total == null ? "Incompleto" : r.total >= S.settings.nota_minima ? "Aprobado" : "Reprobado" }; }), "Registro");
      $("#saveEx", root).onclick = async (ev) => {
        const todo = $$("tr[data-c]", root).map((tr) => ({ cid: tr.dataset.c, v: $("input", tr).value })).filter((x) => x.v !== "");
        if (!todo.length) return toast("Escribe los errores de al menos un estudiante");
        ev.target.disabled = true; let ok = 0; const errs = [];
        for (const { cid, v } of todo) {
          try { const err = Math.min(100, Math.max(0, Number(v))); const body = { curso_reg_id: cid, nota: 100 - err, total: 100 }; const ex = nByC[cid]; ex ? await api("data/notas/" + ex.id, "PUT", body) : await api("data/notas", "POST", { ...body, modalidad: "" }); ok++; } catch (e) { errs.push(e.message); }
        }
        toast(`${ok} examen(es) guardado(s)` + (errs.length ? ` · ${errs.length} con error` : ""), errs.length > 0);
        S.asisTab = "registro"; invalidate("notas"); await asistencia(root);
      };
    }
  };
  root.innerHTML = head("Asistencia y pruebas", "Registro semanal según el Manual del Tutor") +
    `<div class="filters"><select id="grupo" class="grow" style="max-width:520px">${gl.map((g) => `<option value="${esc(g.id)}" ${g.id === f.grupo ? "selected" : ""}>${esc(g.id)} · ${esc(tMap[g.tutor_id]?.nombre || g.tutor_id)}${g.estado === "ACTIVO" ? "" : " (finalizado)"}</option>`).join("")}</select></div>
     <div class="tabs"><button data-tab="semana">Registrar semana</button><button data-tab="registro">Registro del grupo y notas finales</button></div><div id="pane"></div>`;
  if (S.asisTab) { f.tab = S.asisTab; S.asisTab = null; }
  $("#grupo", root).onchange = (e) => { f.grupo = e.target.value; f.semana = null; draw(); };
  $$(".tabs button", root).forEach((b) => (b.onclick = () => { f.tab = b.dataset.tab; draw(); }));
  if (!root._sgBound) root.addEventListener("click", (ev) => {
    const b = ev.target.closest(".sg button"); if (!b) return;
    const box = b.parentElement, tr = b.closest("tr"), k = box.dataset.k, same = b.classList.contains("on");
    $$("button", box).forEach((x) => x.classList.remove("on"));
    if (same) tr.dataset[k] = ""; else { b.classList.add("on"); tr.dataset[k] = b.dataset.v; }
  });
  root._sgBound = true;
  draw();
}
