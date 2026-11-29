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

  const CLAVE_VENDIDOS = "cfbd_vendidos";
  let vendidos = leer(CLAVE_VENDIDOS, {});
  const stockRestante = (clave, total) =>
    Math.max(total - (vendidos[clave] || 0), 0);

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

  async function evaluarCupon(subtotal) {
    if (!codigoCupon || subtotal <= 0) return { ok: false, descuento: 0, mensaje: "" };

    if (typeof api.validarCupon !== "function") {
      return { ok: false, descuento: 0, mensaje: "Los cupones estarán disponibles pronto." };
    }

    try {
      const r = await api.validarCupon(codigoCupon, subtotal, obtenerItems());
      const monto = Number(r?.descuento) || 0;
      return {
        ok: Boolean(r?.ok),
        descuento: r?.ok ? redondear(Math.min(Math.max(monto, 0), subtotal)) : 0,
        mensaje: r?.mensaje || (r?.ok ? "Cupón aplicado." : "Cupón no válido.")
      };
    } catch (e) {
      console.error(e);
      return { ok: false, descuento: 0, mensaje: "No se pudo validar el cupón." };
    }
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
    $("cfbd-fila-desc").hidden = cupon.descuento <= 0;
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
    const stock = stockTotal === null ? null : stockRestante(clave, stockTotal);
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
    return Math.max(stockRestante(clave, Number(total) || 0) - enCarrito, 0);
  }

  function finalizarCompra() {
    if (!items.length) return;


    let ajustado = false;
    items.forEach(i => {
      if (i.stockTotal === undefined || i.stockTotal === null) return;
      i.stock = stockRestante(i.clave, i.stockTotal);
      if (i.cantidad > i.stock) {
        i.cantidad = i.stock;
        ajustado = true;
      }
    });
    if (ajustado) {
      items = items.filter(i => i.cantidad > 0);
      actualizar();
      avisar("El stock cambió. Revisa tu carrito antes de comprar.");
      return;
    }

    const resumen = obtenerResumen();

    items.forEach(i => {
      vendidos[i.clave] = (vendidos[i.clave] || 0) + i.cantidad;
    });
    try {
      localStorage.setItem(CLAVE_VENDIDOS, JSON.stringify(vendidos));
    } catch (e) {
      console.warn("No se pudo guardar el stock.", e);
    }

    vaciar();

    const unidades = resumen.items.reduce((s, i) => s + i.cantidad, 0);
    $("cfbd-exito-detalle").textContent =
      `Unidades: ${unidades} · Total: ${soles(resumen.total)}`;
    $("cfbd-exito").hidden = false;
    $("cfbd-exito-ok").focus();

    document.dispatchEvent(new CustomEvent("carrito:finalizar", { detail: resumen }));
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
    validarCupon: null 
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
    if (![CLAVE, CLAVE_CUPON, CLAVE_VENDIDOS].includes(e.key)) return;
    vendidos = leer(CLAVE_VENDIDOS, {});
    items = leer(CLAVE, []);
    codigoCupon = leer(CLAVE_CUPON, "");
    pintar();
  });

  window.addEventListener("pageshow", e => {
    if (!e.persisted) return;
    items = leer(CLAVE, []);
    codigoCupon = leer(CLAVE_CUPON, "");
    vendidos = leer(CLAVE_VENDIDOS, {});
    pintar();
  });

  pintar();
})();
