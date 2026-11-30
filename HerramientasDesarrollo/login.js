function mostrarRegistro() {
  document.getElementById("formLogin").classList.remove("activo");

  document.getElementById("formRegistro").classList.add("activo");
}

function mostrarLogin() {
  document.getElementById("formRegistro").classList.remove("activo");

  document.getElementById("formLogin").classList.add("activo");
}

function mostrarPassword(id, boton) {
  const input = document.getElementById(id);
  const icono = boton.querySelector("i");

  if (input.type === "password") {
    input.type = "text";

    icono.classList.remove("fa-eye");
    icono.classList.add("fa-eye-slash");
  } else {
    input.type = "password";

    icono.classList.remove("fa-eye-slash");
    icono.classList.add("fa-eye");
  }
}

const parametros = new URLSearchParams(window.location.search);

if (parametros.get("registro") === "true") {
  mostrarRegistro();
}

// Página a la que se vuelve después del login (p. ej. ?volver=carrito.html).
// Solo se aceptan páginas de este mismo sitio.
function paginaDeVuelta() {
  const volver = parametros.get("volver");
  return volver && /^[a-z0-9_-]+\.html$/i.test(volver) ? volver : "index.html";
}

function mostrarMensaje(id, texto, ok = false) {
  const mensaje = document.getElementById(id);
  mensaje.textContent = texto;
  mensaje.classList.toggle("ok", ok);
  mensaje.hidden = !texto;
}

function ocupado(idBoton, estaOcupado) {
  document.getElementById(idBoton).disabled = estaOcupado;
}

async function enviarJSON(ruta, datos) {
  return fetch(window.SesionCFBD.api + ruta, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
}

// ---------- Registro de cliente: POST /api/auth/registro-cliente ----------

document
  .getElementById("formularioRegistro")
  .addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const datos = {
      nombres: document.getElementById("nombre").value.trim(),
      apellidos: document.getElementById("apellido").value.trim(),
      email: document.getElementById("correoRegistro").value.trim(),
      password: document.getElementById("passwordRegistro").value,
    };

    if (!datos.nombres || !datos.apellidos || !datos.email || !datos.password) {
      mostrarMensaje("mensajeRegistro", "Completa todos los campos.");
      return;
    }
    if (datos.password.length < 8) {
      mostrarMensaje("mensajeRegistro", "La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    mostrarMensaje("mensajeRegistro", "");
    ocupado("btnRegistro", true);

    try {
      const respuesta = await enviarJSON("/api/auth/registro-cliente", datos);

      if (!respuesta.ok) {
        const texto = respuesta.status === 429
          ? "Demasiados intentos. Espera un minuto y vuelve a intentarlo."
          : await window.SesionCFBD.mensajeError(respuesta, "No se pudo completar el registro.");
        mostrarMensaje("mensajeRegistro", texto);
        return;
      }

      // Registro correcto: se pasa al login con el correo ya escrito.
      evento.target.reset();
      document.getElementById("correoLogin").value = datos.email;
      document.getElementById("passwordLogin").value = "";
      mostrarLogin();
      mostrarMensaje("mensajeLogin", "Cuenta creada. Ingresa tu contraseña para iniciar sesión.", true);
      document.getElementById("passwordLogin").focus();
    } catch (error) {
      console.error("Error de red en el registro:", error);
      mostrarMensaje("mensajeRegistro", "No se pudo conectar con el servidor. Inténtalo de nuevo.");
    } finally {
      ocupado("btnRegistro", false);
    }
  });

// ---------- Inicio de sesión: POST /api/auth/login ----------

document
  .getElementById("formularioLogin")
  .addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const email = document.getElementById("correoLogin").value.trim();
    const password = document.getElementById("passwordLogin").value;

    if (!email || !password) {
      mostrarMensaje("mensajeLogin", "Ingresa tu correo y tu contraseña.");
      return;
    }

    mostrarMensaje("mensajeLogin", "");
    ocupado("btnLogin", true);

    try {
      const respuesta = await enviarJSON("/api/auth/login", { email, password });

      if (!respuesta.ok) {
        let texto;
        if (respuesta.status === 401) texto = "Correo o contraseña incorrectos.";
        else if (respuesta.status === 429) texto = "Demasiados intentos. Espera un minuto y vuelve a intentarlo.";
        else texto = await window.SesionCFBD.mensajeError(respuesta, "No se pudo iniciar sesión.");
        mostrarMensaje("mensajeLogin", texto);
        return;
      }

      // Guarda el token para las compras del carrito y vuelve al sitio.
      window.SesionCFBD.guardar(await respuesta.json());
      window.location.href = paginaDeVuelta();
    } catch (error) {
      console.error("Error de red en el login:", error);
      mostrarMensaje("mensajeLogin", "No se pudo conectar con el servidor. Inténtalo de nuevo.");
    } finally {
      ocupado("btnLogin", false);
    }
  });

// Viene del carrito sin sesión: se explica por qué se pide el login.
if (parametros.get("volver") === "carrito.html") {
  mostrarMensaje("mensajeLogin", "Inicia sesión para confirmar tu compra. Tu carrito se mantiene.", true);
}
