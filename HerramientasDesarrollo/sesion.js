// Sesión del cliente en el sitio web: guarda el token (JWT) que devuelve el
// login del SGT y muestra el nombre del usuario en la barra de navegación.
// Se carga antes que los demás scripts: expone window.SesionCFBD.
(() => {
  "use strict";

  const API_BASE = "https://sgt-dev.azorweb.dev";
  const CLAVE = "cfbd_sesion";

  // Lee el vencimiento (exp, en segundos) del JWT sin validarlo: la firma
  // la valida el backend en cada petición; aquí solo evita usar un token vencido.
  function vencimiento(token) {
    try {
      const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const datos = JSON.parse(atob(payload));
      return typeof datos.exp === "number" ? datos.exp * 1000 : null;
    } catch {
      return null;
    }
  }

  function obtener() {
    try {
      const sesion = JSON.parse(localStorage.getItem(CLAVE));
      if (!sesion || !sesion.token) return null;
      if (sesion.expira && Date.now() >= sesion.expira) {
        localStorage.removeItem(CLAVE);
        return null;
      }
      return sesion;
    } catch {
      return null;
    }
  }

  // respuesta = AuthResponse del backend: { accessToken, user: { nombres, apellidos, email, role } }
  function guardar(respuesta) {
    const usuario = respuesta.user || {};
    const sesion = {
      token: respuesta.accessToken,
      expira: vencimiento(respuesta.accessToken),
      nombres: usuario.nombres || "",
      apellidos: usuario.apellidos || "",
      email: usuario.email || "",
      rol: usuario.role || "",
    };
    localStorage.setItem(CLAVE, JSON.stringify(sesion));
    return sesion;
  }

  function cerrar() {
    localStorage.removeItem(CLAVE);
    pintarBarra();
  }

  // Mensaje legible de una respuesta de error del backend
  // (ProblemDetail.detail, errores de validación o message).
  async function mensajeError(respuesta, porDefecto) {
    try {
      const cuerpo = await respuesta.json();
      if (cuerpo.errors && typeof cuerpo.errors === "object") {
        const primero = Object.values(cuerpo.errors)[0];
        if (primero) return primero;
      }
      return cuerpo.detail || cuerpo.message || porDefecto;
    } catch {
      return porDefecto;
    }
  }

  function pintarBarra() {
    const sesion = obtener();
    document.querySelectorAll(".botones-nav").forEach((barra) => {
      if (!barra.dataset.original) barra.dataset.original = barra.innerHTML;

      if (!sesion) {
        barra.innerHTML = barra.dataset.original;
        return;
      }

      const saludo = document.createElement("span");
      saludo.className = "sesion-usuario";
      saludo.textContent = `Hola, ${sesion.nombres || sesion.email}`;
      saludo.title = sesion.email;

      const salir = document.createElement("button");
      salir.type = "button";
      salir.className = "btn-ingresar sesion-salir";
      salir.textContent = "Cerrar sesión";
      salir.addEventListener("click", cerrar);

      barra.replaceChildren(saludo, salir);
    });
  }

  // Estilos mínimos del saludo, para no repetirlos en el CSS de cada página.
  const estilo = document.createElement("style");
  estilo.textContent =
    ".sesion-usuario{color:#fff;font-weight:600;margin-right:12px;white-space:nowrap;}" +
    ".sesion-salir{cursor:pointer;font:inherit;}";
  document.head.appendChild(estilo);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", pintarBarra);
  } else {
    pintarBarra();
  }
  // Login o logout en otra pestaña.
  window.addEventListener("storage", (e) => {
    if (e.key === CLAVE) pintarBarra();
  });

  window.SesionCFBD = {
    api: API_BASE,
    obtener,
    guardar,
    cerrar,
    mensajeError,
    token: () => obtener()?.token || null,
  };
})();
