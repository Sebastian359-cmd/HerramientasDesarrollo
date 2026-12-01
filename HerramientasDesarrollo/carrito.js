(() => {
  "use strict";

  const CLAVE = "cfbd_carrito";
  const CLAVE_CUPON = "cfbd_cupon";
  const MAX_SIN_STOCK = 999;

  function leer(clave, defecto) {
    try {
      return JSON.parse(localStorage.getItem(clave)) ?? defecto;
    } catch {
      return defecto;
    }
  }

  function guardar() {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(items));
      localStorage.setItem(CLAVE_CUPON, JSON.stringify(codigoCupon));
    } catch (e) {
      console.warn("No se pudo guardar el carrito.", e);
    }
  }

  let items = leer(CLAVE, []);
  if (!Array.isArray(items)) items = [];
  let codigoCupon = leer(CLAVE_CUPON, "");

  try { localStorage.removeItem("cfbd_vendidos"); } catch { /* sin storage */ }

  const soles = n => `S/ ${n.toFixed(2)}`;
  const redondear = n => Math.round(n * 100) / 100;
  const maximo = item => item.stock ?? MAX_SIN_STOCK;

  function numeroONull(valor) {
    if (valor === undefined || valor === null || valor === "") return null;
    const n = Number(valor);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  const calcularSubtotal = () =>
    redondear(items.reduce((s, i) => s + (i.precio ?? 0) * i.cantidad, 0));

  const $ = id => document.getElementById(id);
  let resumenCupon = { descuento: 0, mensaje: "", ok: false };
  let turno = 0;
  let temporizador;

  function avisar(texto) {
    const toast = $("cfbd-toast");
    toast.textContent = texto;
    toast.classList.add("visible");
    clearTimeout(temporizador);
    temporizador = setTimeout(() => toast.classList.remove("visible"), 2800);
  }

  function crear(etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
  }

  function boton(texto, accion, clave, etiqueta) {
    const b = crear("button", "", texto);
    b.type = "button";
    b.dataset.accion = accion;
    b.dataset.clave = clave;
    b.setAttribute("aria-label", etiqueta);
    return b;
  }

  function crearFila(item) {
    const fila = crear("article", "cfbd-item");

    const foto = crear("div", "cfbd-foto");
    if (item.imagen) {
      const img = crear("img");
      img.src = item.imagen;
      img.alt = "";
      img.onerror = () => img.remove();
      foto.appendChild(img);
    }

    const info = crear("div", "cfbd-info");
    info.appendChild(crear("h3", "", item.nombre));
    info.appendChild(crear("span", "cfbd-precio",
      item.precio === null ? "A cotizar" : `${soles(item.precio)} c/u`));

    const controles = crear("div", "cfbd-cantidad");
    const menos = boton("−", "menos", item.clave, "Disminuir cantidad");
    const mas = boton("+", "mas", item.clave, "Aumentar cantidad");
    menos.disabled = item.cantidad <= 1;
    mas.disabled = item.cantidad >= maximo(item);
    controles.append(menos, crear("span", "", item.cantidad), mas);
    info.appendChild(controles);

    const lado = crear("div", "cfbd-lado");
    lado.appendChild(boton("Eliminar", "eliminar", item.clave, `Eliminar ${item.nombre}`));
    lado.appendChild(crear("strong", "",
      item.precio === null ? "—" : soles(item.precio * item.cantidad)));

    fila.append(foto, info, lado);
    return fila;
  }

  const CUPONES = {
    "JOJOJO10": { porcentaje: 0.10, etiqueta: "10%" },
    "NAVIDAD15": { porcentaje: 0.15, etiqueta: "15%" },
    "RENITO5": { porcentaje: 0.05, etiqueta: "5%" }
  };

  async function evaluarCupon(subtotal) {
    if (!codigoCupon || subtotal <= 0) return { ok: false, descuento: 0, mensaje: "" };
    const r = await api.validarCupon(codigoCupon, subtotal, obtenerItems());
    const monto = Number(r?.descuento) || 0;
    return {
      ok: Boolean(r?.ok),
      descuento: r?.ok ? redondear(Math.min(Math.max(monto, 0), subtotal)) : 0,
      mensaje: r?.mensaje || (r?.ok ? "Cupón aplicado." : "Cupón no válido.")
    };
  }

  async function pintar() {
    const miTurno = ++turno;
    const unidades = items.reduce((s, i) => s + i.cantidad, 0);

    $("cfbd-contador").textContent = unidades;
    if (!$("cfbd-lista")) return;
    $("cfbd-pie").hidden = items.length === 0;

    if (items.length === 0) {
      $("cfbd-lista").replaceChildren(
        crear("p", "cfbd-vacio", "Tu carrito está vacío. Agrega productos o servicios desde la página de Productos."));
    } else {
      $("cfbd-lista").replaceChildren(...items.map(crearFila));
    }

    const subtotal = calcularSubtotal();
    $("cfbd-finalizar").disabled = true;
    const cupon = await evaluarCupon(subtotal);
    if (miTurno !== turno) return;
    resumenCupon = cupon;

    $("cfbd-subtotal").textContent = soles(subtotal);
    $("cfbd-fila-desc").hidden = false;
    $("cfbd-desc").textContent = `− ${soles(cupon.descuento)}`;
    $("cfbd-total").textContent = soles(subtotal - cupon.descuento);
    $("cfbd-nota").hidden = !items.some(i => i.precio === null);
    $("cfbd-input-cupon").value = codigoCupon;
    $("cfbd-cupon-msg").textContent = cupon.mensaje;
    $("cfbd-cupon-msg").classList.toggle("ok", cupon.ok);
    $("cfbd-quitar-cupon").hidden = !codigoCupon;
    $("cfbd-finalizar").disabled = false;
  }

  function actualizar() {
    guardar();
    pintar();
  }

  function agregar(datos, cantidad = 1) {
    const clave = `${datos.tipo}:${datos.slug}`;
    const stockTotal = numeroONull(datos.stock);
    const stock = stockTotal;
    const existente = items.find(i => i.clave === clave);
    const actual = existente ? existente.cantidad : 0;
    const disponible = Math.max((stock ?? MAX_SIN_STOCK) - actual, 0);
    const agregado = Math.min(cantidad, disponible);

    if (agregado <= 0) {
      avisar(stock === 0 ? "Sin stock disponible." : "Ya tienes el máximo disponible en el carrito.");
      return false;
    }

    const nuevo = {
      clave,
      tipo: datos.tipo,
      slug: datos.slug,
      nombre: datos.nombre,
      imagen: datos.imagen || "",
      precio: numeroONull(datos.precio),
      stock,
      stockTotal,
      cantidad: actual + agregado
    };

    if (existente) Object.assign(existente, nuevo);
    else items.push(nuevo);

    actualizar();
    avisar(agregado < cantidad
      ? `Solo se agregaron ${agregado} (límite disponible).`
      : `Agregado al carrito: ${datos.nombre}`);
    return true;
  }

  const obtenerItems = () => items.map(i => ({ ...i }));

  function obtenerResumen() {
    const subtotal = calcularSubtotal();
    return {
      items: obtenerItems(),
      subtotal,
      cupon: resumenCupon.ok ? codigoCupon : null,
      descuento: resumenCupon.descuento,
      total: redondear(subtotal - resumenCupon.descuento)
    };
  }

  function disponible(tipo, slug, total) {
    const clave = `${tipo}:${slug}`;
    const enCarrito = items.find(i => i.clave === clave)?.cantidad || 0;
    return Math.max((Number(total) || 0) - enCarrito, 0);
  }

  let comprando = false;

  function mostrarModalCupon() {
    return new Promise(resolve => {
      const modal = $("cfbd-modal-cupon");
      modal.hidden = false;

      $("cfbd-modal-si").onclick = () => {
        modal.hidden = true;
        $("cfbd-input-cupon").focus();
        resolve(false);
      };

      $("cfbd-modal-no").onclick = () => {
        modal.hidden = true;
        resolve(true);
      };
    });
  }

  function imprimirComprobante(r) {
    const filas = r.items.map(i => `
      <tr>
        <td>${i.nombre}</td>
        <td style="text-align:center">${i.cantidad}</td>
        <td style="text-align:right">${i.precio === null ? "A cotizar" : soles(i.precio)}</td>
        <td style="text-align:right">${i.precio === null ? "—" : soles(i.precio * i.cantidad)}</td>
      </tr>`).join("");

    const descuentoFila = r.descuento > 0 ? `
      <tr>
        <td colspan="3" style="text-align:right;color:#16a34a">Descuento (${r.cupon})</td>
        <td style="text-align:right;color:#16a34a">− ${soles(r.descuento)}</td>
      </tr>` : "";

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8"/>
  <title>Comprobante CFBD</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: Arial, sans-serif; padding: 40px; color: #111; font-size: 14px; }
    .logo { font-size: 22px; font-weight: 800; color: #2563eb; letter-spacing: -0.5px; }
    .subtitulo { font-size: 12px; color: #666; margin-top: 2px; }
    .encabezado { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; padding-bottom: 16px; border-bottom: 2px solid #2563eb; }
    .num-fecha { text-align: right; font-size: 12px; color: #555; }
    .num-fecha strong { display: block; font-size: 16px; color: #111; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th { background: #2563eb; color: white; padding: 8px 10px; text-align: left; font-size: 12px; }
    th:last-child, th:nth-child(3) { text-align: right; }
    th:nth-child(2) { text-align: center; }
    td { padding: 8px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; }
    .totales { width: 260px; margin-left: auto; }
    .totales tr td { border: none; padding: 4px 10px; }
    .totales .fila-total td { font-weight: 800; font-size: 15px; border-top: 2px solid #111; padding-top: 8px; }
    .pie { margin-top: 36px; text-align: center; color: #888; font-size: 11px; border-top: 1px solid #e5e7eb; padding-top: 14px; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <div class="encabezado">
    <div>
      <img src="img/LOGO CFBD.png" alt="CFBD" style="height:60px;object-fit:contain;margin-bottom:4px;background:#0a0f1e;padding:8px 14px;border-radius:8px;" />      <div class="subtitulo">Comprobante de Compra</div>
    </div>
    <div class="num-fecha">
      <strong>#${String(r.numero).padStart(5, "0")}</strong>
      ${r.fecha}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Producto / Servicio</th>
        <th style="text-align:center">Cant.</th>
        <th style="text-align:right">P. Unit.</th>
        <th style="text-align:right">Subtotal</th>
      </tr>
    </thead>
    <tbody>${filas}</tbody>
  </table>

  <table class="totales">
    <tr><td>Subtotal</td><td style="text-align:right">${soles(r.subtotal)}</td></tr>
    ${descuentoFila}
    <tr class="fila-total"><td>TOTAL</td><td style="text-align:right">${soles(r.total)}</td></tr>
  </table>

  <div class="pie">¡Gracias por confiar en CFBD!</div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`;

    const ventana = window.open("", "_blank", "width=700,height=600");
    ventana.document.write(html);
    ventana.document.close();
  }

  async function finalizarCompra() {
    if (!items.length || comprando) return;

    if (!resumenCupon.ok) {
      const continuar = await mostrarModalCupon();
      if (!continuar) return;
    }

    const sesion = window.SesionCFBD?.obtener();
    if (!sesion) {
      avisar("Inicia sesión para confirmar tu compra.");
      setTimeout(() => { window.location.href = "login.html?volver=carrito.html"; }, 900);
      return;
    }

    comprando = true;
    const btn = $("cfbd-finalizar");
    btn.disabled = true;
    btn.textContent = "Registrando compra…";

    try {
      const respuesta = await fetch(window.SesionCFBD.api + "/api/ventas", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sesion.token}`
        },
        body: JSON.stringify({
          items: items.map(i => ({ tipo: i.tipo, slug: i.slug, cantidad: i.cantidad }))
        })
      });

      if (respuesta.status === 401) {
        window.SesionCFBD.cerrar();
        avisar("Tu sesión expiró. Inicia sesión de nuevo.");
        setTimeout(() => { window.location.href = "login.html?volver=carrito.html"; }, 900);
        return;
      }
      if (respuesta.status === 403) {
        avisar("Tu cuenta no tiene permiso para comprar. Cierra sesión y vuelve a ingresar.");
        return;
      }
      if (!respuesta.ok) {
        avisar(await window.SesionCFBD.mensajeError(respuesta, "No se pudo registrar la compra."));
        return;
      }

      const compra = await respuesta.json();

      // guardar datos para el comprobante ANTES de vaciar
      const resumenComprobante = {
        items: items.map(i => ({ ...i })),
        subtotal: calcularSubtotal(),
        cupon: resumenCupon.ok ? codigoCupon : null,
        descuento: resumenCupon.descuento,
        total: redondear(calcularSubtotal() - resumenCupon.descuento),
        fecha: new Date().toLocaleString("es-PE", { timeZone: "America/Lima" }),
        numero: compra.id || compra.numero || Math.floor(Math.random() * 90000 + 10000)
      };

      vaciar();

      $("cfbd-exito-detalle").textContent =
        `Unidades: ${compra.unidades} · Total: ${soles(resumenComprobante.total)}`;
      $("cfbd-exito").hidden = false;
      $("cfbd-exito-ok").focus();

      $("cfbd-exito-comprobante").onclick = () => imprimirComprobante(resumenComprobante);

      document.dispatchEvent(new CustomEvent("carrito:finalizar", { detail: compra }));
    } catch (e) {
      console.error("Error al registrar la compra:", e);
      avisar("No se pudo conectar con el servidor. Inténtalo de nuevo.");
    } finally {
      comprando = false;
      btn.textContent = "Finalizar compra";
      btn.disabled = items.length === 0;
    }
  }

  function vaciar() {
    items = [];
    codigoCupon = "";
    actualizar();
  }

  const api = {
    agregar,
    vaciar,
    obtenerResumen,
    disponible,
    actualizar: pintar,
    validarCupon: async function (codigo, subtotal) {
      const cupon = CUPONES[codigo.toUpperCase()];
      if (!cupon) return { ok: false, descuento: 0, mensaje: "Cupón no válido." };
      const descuento = redondear(subtotal * cupon.porcentaje);
      return {
        ok: true,
        descuento,
        mensaje: `Cupón aplicado: ${cupon.etiqueta} de descuento.`
      };
    }
  };
  window.CarritoCFBD = api;

  if ($("cfbd-lista")) {
    $("cfbd-lista").addEventListener("click", e => {
      const b = e.target.closest("button[data-accion]");
      if (!b) return;
      const item = items.find(i => i.clave === b.dataset.clave);
      if (!item) return;

      if (b.dataset.accion === "mas" && item.cantidad < maximo(item)) item.cantidad++;
      if (b.dataset.accion === "menos" && item.cantidad > 1) item.cantidad--;
      if (b.dataset.accion === "eliminar") items = items.filter(i => i !== item);
      if (!items.length) codigoCupon = "";
      actualizar();
    });

    $("cfbd-form-cupon").addEventListener("submit", e => {
      e.preventDefault();
      codigoCupon = $("cfbd-input-cupon").value.trim().toUpperCase();
      actualizar();
    });

    $("cfbd-quitar-cupon").addEventListener("click", () => {
      codigoCupon = "";
      actualizar();
    });

    $("cfbd-vaciar").addEventListener("click", () => {
      if (confirm("¿Seguro que quieres vaciar el carrito?")) vaciar();
    });

    $("cfbd-finalizar").addEventListener("click", finalizarCompra);

    $("cfbd-exito-ok").addEventListener("click", () => {
      $("cfbd-exito").hidden = true;
    });
  }

  window.addEventListener("storage", e => {
    if (![CLAVE, CLAVE_CUPON].includes(e.key)) return;
    items = leer(CLAVE, []);
    codigoCupon = leer(CLAVE_CUPON, "");
    pintar();
  });

  window.addEventListener("pageshow", e => {
    if (!e.persisted) return;
    items = leer(CLAVE, []);
    codigoCupon = leer(CLAVE_CUPON, "");
    pintar();
  });

  pintar();
})();