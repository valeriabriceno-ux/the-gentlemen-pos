const CONFIG_BASE = {
  nombreNegocio: "THE GENTLEMEN",
  subtitulo: "BARBERSHOP & LOUNGE — COMIDAS, BEBIDAS Y FACTURACIÓN",
  rnc: "RNC: 131-45678-9",
  moneda: "$",
  impuestoPorcentaje: 0,
  aplicarImpuesto: false,
  anchoTicket: "72mm"
};

let categorias = [];
let inventario = [];
let config = { ...CONFIG_BASE };
let comandas = [];
let comandaActivaId = null;
let categoriaActiva = "todos";
let seleccionadosInventario = new Set();

function obtenerClaveFechaLocal(fechaInput = new Date()) {
  const d = fechaInput instanceof Date ? fechaInput : new Date(fechaInput);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizarComanda(cmd) {
  return {
    ...cmd,
    mesa: cmd.mesa || "Mesa 1",
    mesero: cmd.mesero || "Carlos",
    items: Array.isArray(cmd.items) ? cmd.items : [],
    aplicarImpuesto:
      typeof cmd.aplicarImpuesto === "boolean"
        ? cmd.aplicarImpuesto
        : Boolean(config.aplicarImpuesto),
    metodoPago: cmd.metodoPago === "tarjeta" ? "tarjeta" : "efectivo",
    montoRecibido: Number(cmd.montoRecibido || 0)
  };
}

function obtenerComandaActiva() {
  let actual = comandas.find((c) => c.id === comandaActivaId);
  if (!actual && comandas.length > 0) {
    comandaActivaId = comandas[0].id;
    actual = comandas[0];
  }
  return actual || null;
}

function formatoMoneda(monto) {
  return `${config.moneda}${Number(monto || 0).toFixed(2)}`;
}

function calcularTotalesComanda(comanda) {
  if (!comanda) return { subtotal: 0, impuesto: 0, total: 0 };
  const subtotal = comanda.items.reduce((acc, item) => acc + item.precio * item.cantidad, 0);
  const porcentaje = Math.max(0, Number(config.impuestoPorcentaje || 0));
  const activo = Boolean(comanda.aplicarImpuesto);
  const impuesto = activo ? subtotal * (porcentaje / 100) : 0;
  const total = subtotal + impuesto;
  return { subtotal, impuesto, total };
}

function aplicarConfiguracionEnUI() {
  document.documentElement.style.setProperty("--ancho-ticket", config.anchoTicket);

  document.getElementById("inicioTitulo").textContent = config.nombreNegocio;
  document.getElementById("inicioSubtitulo").textContent = config.subtitulo;
  document.getElementById("headerNombre").textContent = config.nombreNegocio;
  document.getElementById("headerSubtitulo").textContent = config.subtitulo;
  document.getElementById("labelImpuesto").textContent = `Impuesto (${config.impuestoPorcentaje}%)`;

  document.getElementById("cfgNombre").value = config.nombreNegocio;
  document.getElementById("cfgSubtitulo").value = config.subtitulo;
  document.getElementById("cfgRnc").value = config.rnc;
  document.getElementById("cfgMoneda").value = config.moneda;
  document.getElementById("cfgImpuesto").value = config.impuestoPorcentaje;
  document.getElementById("cfgAplicarImpuesto").checked = Boolean(config.aplicarImpuesto);
  document.getElementById("cfgAnchoTicket").value = config.anchoTicket;

  renderCategoriasUI();
  renderMesas();
  renderMenu();
  renderOrden();
  renderTablaInventario();
}

// Categorías en BD y UI
function renderCategoriasUI() {
  if (categoriaActiva !== "todos" && !categorias.some((c) => c.nombre === categoriaActiva)) {
    categoriaActiva = "todos";
  }

  const tabsCont = document.getElementById("tabsCategorias");
  tabsCont.innerHTML = "";

  const btnTodos = document.createElement("button");
  btnTodos.type = "button";
  btnTodos.className = `tab-btn ${categoriaActiva === "todos" ? "active" : ""}`;
  btnTodos.textContent = "Todos";
  btnTodos.addEventListener("click", () => {
    categoriaActiva = "todos";
    renderCategoriasUI();
    renderMenu();
  });
  tabsCont.appendChild(btnTodos);

  categorias.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `tab-btn ${categoriaActiva === cat.nombre ? "active" : ""}`;
    btn.textContent = cat.nombre;
    btn.addEventListener("click", () => {
      categoriaActiva = cat.nombre;
      renderCategoriasUI();
      renderMenu();
    });
    tabsCont.appendChild(btn);
  });

  const selectInvCat = document.getElementById("invCategoria");
  const valorAnterior = selectInvCat.value;
  selectInvCat.innerHTML = "";

  if (categorias.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Primero agrega una categoría arriba";
    selectInvCat.appendChild(opt);
  } else {
    categorias.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat.nombre;
      opt.textContent = cat.nombre;
      selectInvCat.appendChild(opt);
    });
    if (categorias.some((c) => c.nombre === valorAnterior)) {
      selectInvCat.value = valorAnterior;
    }
  }

  const chipsCont = document.getElementById("listaCategoriasChips");
  chipsCont.innerHTML = "";
  if (categorias.length === 0) {
    chipsCont.innerHTML = `<small class="texto-tenue">Sin categorías creadas aún.</small>`;
    return;
  }

  categorias.forEach((cat) => {
    const chip = document.createElement("span");
    chip.className = "cat-tag";
    chip.innerHTML = `
      <span>${cat.nombre}</span>
      <button type="button" title="Eliminar categoría" onclick="eliminarCategoria(${cat.id})">&times;</button>
    `;
    chipsCont.appendChild(chip);
  });
}

document.getElementById("formCategoria").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("catNombre");
  const nombre = input.value.trim();
  if (!nombre) return;

  const yaExiste = categorias.some((c) => c.nombre.toLowerCase() === nombre.toLowerCase());
  if (yaExiste) {
    alert("Esa categoría ya existe.");
    return;
  }

  const nuevaCat = await dbAgregarCategoria({
    nombre,
    creadaEn: new Date().toISOString()
  });

  categorias.push(nuevaCat);
  input.value = "";
  renderCategoriasUI();
  renderMenu();
});

async function eliminarCategoria(id) {
  const cat = categorias.find((c) => c.id === id);
  if (!cat) return;

  const productosEnCat = inventario.filter((p) => p.categoria === cat.nombre);
  if (productosEnCat.length > 0) {
    alert(
      `No puedes borrar "${cat.nombre}" porque tiene ${productosEnCat.length} producto(s) asignado(s). Elimina o edita esos productos primero.`
    );
    return;
  }

  await dbEliminarCategoria(id);
  categorias = categorias.filter((c) => c.id !== id);
  renderCategoriasUI();
  renderMenu();
}

// Navegación entre pantalla de inicio (logo) y vistas internas
const pantallaInicio = document.getElementById("pantallaInicio");
const appPrincipal = document.getElementById("appPrincipal");

function entrarAlSistema() {
  pantallaInicio.style.display = "none";
  appPrincipal.classList.remove("app-oculto");
  renderTablaInventario();
  renderMenu();
  renderCategoriasUI();
}

document.getElementById("btnEntrarSistema").addEventListener("click", entrarAlSistema);
document.getElementById("btnEntrarLogo").addEventListener("click", entrarAlSistema);

document.getElementById("btnVolverInicio").addEventListener("click", () => {
  appPrincipal.classList.add("app-oculto");
  pantallaInicio.style.display = "flex";
});

document.querySelectorAll(".nav-btn[data-vista]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const vistaDestino = btn.dataset.vista;
    document.querySelectorAll(".nav-btn[data-vista]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");

    document.querySelectorAll(".vista").forEach((v) => v.classList.remove("activa"));
    document.getElementById(`vista-${vistaDestino}`).classList.add("activa");

    if (vistaDestino === "inventario") {
      renderCategoriasUI();
      renderTablaInventario();
    } else if (vistaDestino === "pos") {
      renderCategoriasUI();
      renderMenu();
      renderOrden();
    } else if (vistaDestino === "cierre") {
      await inicializarYRenderizarCierre();
    }
  });
});

// Gestión de múltiples mesas / comandas abiertas en BD
function renderMesas() {
  const cont = document.getElementById("listaMesasTabs");
  const resumen = document.getElementById("resumenMesas");
  const activa = obtenerComandaActiva();

  resumen.textContent = `${comandas.length} ${comandas.length === 1 ? "comanda abierta" : "comandas abiertas"}`;
  cont.innerHTML = "";

  comandas.forEach((cmd) => {
    const { total } = calcularTotalesComanda(cmd);
    const totalUnidades = cmd.items.reduce((sum, i) => sum + i.cantidad, 0);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `mesa-chip ${activa && cmd.id === activa.id ? "activa" : ""}`;
    btn.innerHTML = `
      <span class="mesa-chip-titulo">${cmd.mesa}</span>
      <span class="mesa-chip-meta">${totalUnidades} ítems · ${formatoMoneda(total)}</span>
    `;
    btn.addEventListener("click", () => {
      comandaActivaId = cmd.id;
      renderMesas();
      renderOrden();
    });
    cont.appendChild(btn);
  });
}

document.getElementById("btnAbrirMesa").addEventListener("click", async () => {
  const input = document.getElementById("nuevaMesaNombre");
  const activa = obtenerComandaActiva();
  const siguienteNum = comandas.length + 1;
  const nombre = input.value.trim() || `Mesa ${siguienteNum}`;
  const meseroPorDefecto = activa ? activa.mesero : "Carlos";

  const guardada = await dbGuardarComanda(
    normalizarComanda({
      mesa: nombre,
      mesero: meseroPorDefecto,
      items: [],
      aplicarImpuesto: Boolean(config.aplicarImpuesto),
      metodoPago: "efectivo",
      montoRecibido: 0
    })
  );

  comandas.push(guardada);
  comandaActivaId = guardada.id;
  input.value = "";

  renderMesas();
  renderOrden();
});

document.getElementById("nuevaMesaNombre").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    document.getElementById("btnAbrirMesa").click();
  }
});

document.getElementById("btnCerrarMesa").addEventListener("click", async () => {
  const activa = obtenerComandaActiva();
  if (!activa) return;

  if (activa.items.length > 0) {
    const confirmar = confirm(
      `La "${activa.mesa}" tiene productos sin facturar. ¿Deseas cerrarla y descartar esta comanda?`
    );
    if (!confirmar) return;
  }

  await dbEliminarComanda(activa.id);
  comandas = comandas.filter((c) => c.id !== activa.id);

  if (comandas.length === 0) {
    const respaldo = await dbGuardarComanda(
      normalizarComanda({
        mesa: "Mesa 1",
        mesero: activa.mesero || "Carlos",
        items: [],
        aplicarImpuesto: Boolean(config.aplicarImpuesto),
        metodoPago: "efectivo",
        montoRecibido: 0
      })
    );
    comandas = [respaldo];
  }

  comandaActivaId = comandas[0].id;
  renderMesas();
  renderOrden();
});

document.getElementById("mesaInput").addEventListener("input", async (e) => {
  const activa = obtenerComandaActiva();
  if (!activa) return;
  activa.mesa = e.target.value.trim() || "Sin nombre";
  document.getElementById("tituloComandaActiva").textContent = `Comanda: ${activa.mesa}`;
  await dbGuardarComanda({ ...activa });
  renderMesas();
});

document.getElementById("meseroInput").addEventListener("input", async (e) => {
  const activa = obtenerComandaActiva();
  if (!activa) return;
  activa.mesero = e.target.value;
  await dbGuardarComanda({ ...activa });
});

// Check / Equis para activar o quitar impuesto en la comanda activa
document.getElementById("btnToggleImpuestoComanda").addEventListener("click", async () => {
  const activa = obtenerComandaActiva();
  if (!activa) return;
  activa.aplicarImpuesto = !activa.aplicarImpuesto;
  await dbGuardarComanda({ ...activa });
  renderOrden();
  renderMesas();
});

// Método de pago y cálculo de cambio en efectivo
function actualizarUIPago(activa, total) {
  const btnEfectivo = document.getElementById("btnPagoEfectivo");
  const btnTarjeta = document.getElementById("btnPagoTarjeta");
  const panelEfectivo = document.getElementById("panelEfectivo");
  const panelTarjeta = document.getElementById("panelTarjeta");
  const recibidoInput = document.getElementById("montoRecibidoInput");
  const cambioTexto = document.getElementById("cambioTexto");

  const esEfectivo = activa.metodoPago !== "tarjeta";
  btnEfectivo.classList.toggle("activo", esEfectivo);
  btnTarjeta.classList.toggle("activo", !esEfectivo);
  panelEfectivo.classList.toggle("oculto", !esEfectivo);
  panelTarjeta.classList.toggle("oculto", esEfectivo);

  const recibido = Number(activa.montoRecibido || 0);
  if (document.activeElement !== recibidoInput) {
    recibidoInput.value = recibido > 0 ? recibido : "";
  }

  if (total <= 0) {
    cambioTexto.textContent = formatoMoneda(0);
    cambioTexto.className = "cambio-ok";
    return;
  }

  if (recibido <= 0) {
    cambioTexto.textContent = formatoMoneda(0);
    cambioTexto.className = "cambio-ok";
  } else if (recibido < total) {
    cambioTexto.textContent = `Falta ${formatoMoneda(total - recibido)}`;
    cambioTexto.className = "cambio-falta";
  } else {
    cambioTexto.textContent = formatoMoneda(recibido - total);
    cambioTexto.className = "cambio-ok";
  }
}

document.getElementById("btnPagoEfectivo").addEventListener("click", async () => {
  const activa = obtenerComandaActiva();
  if (!activa) return;
  activa.metodoPago = "efectivo";
  await dbGuardarComanda({ ...activa });
  renderOrden();
});

document.getElementById("btnPagoTarjeta").addEventListener("click", async () => {
  const activa = obtenerComandaActiva();
  if (!activa) return;
  activa.metodoPago = "tarjeta";
  await dbGuardarComanda({ ...activa });
  renderOrden();
});

document.getElementById("montoRecibidoInput").addEventListener("input", async (e) => {
  const activa = obtenerComandaActiva();
  if (!activa) return;
  const val = parseFloat(e.target.value);
  activa.montoRecibido = isNaN(val) || val < 0 ? 0 : val;
  await dbGuardarComanda({ ...activa });
  const { total } = calcularTotalesComanda(activa);
  actualizarUIPago(activa, total);
});

// Menú y orden de la comanda activa
const menuGrid = document.getElementById("menuGrid");
const listaOrden = document.getElementById("listaOrden");

function renderMenu() {
  menuGrid.innerHTML = "";
  const filtrados = inventario.filter(
    (item) => categoriaActiva === "todos" || item.categoria === categoriaActiva
  );

  if (filtrados.length === 0) {
    menuGrid.innerHTML = `<p class="texto-tenue">No hay productos en esta vista. Crea categorías y agrega tus productos en "Inventario".</p>`;
    return;
  }

  filtrados.forEach((item) => {
    const sinStock = item.stock <= 0;
    const card = document.createElement("div");
    card.className = `item-card ${sinStock ? "agotado" : ""}`;
    card.innerHTML = `
      <span class="item-badge">${item.categoria}</span>
      <div class="item-nombre">${item.nombre}</div>
      <div class="item-stock">${sinStock ? "Agotado" : `Stock: ${item.stock}`}</div>
      <div class="item-precio">${formatoMoneda(item.precio)}</div>
    `;
    if (!sinStock) {
      card.addEventListener("click", () => agregarItem(item));
    }
    menuGrid.appendChild(card);
  });
}

async function agregarItem(item) {
  const activa = obtenerComandaActiva();
  if (!activa) return;

  const productoInv = inventario.find((p) => p.id === item.id);
  if (!productoInv || productoInv.stock <= 0) return;

  const existente = activa.items.find((i) => i.id === item.id);
  const cantidadActual = existente ? existente.cantidad : 0;

  if (cantidadActual + 1 > productoInv.stock) {
    alert(`Solo quedan ${productoInv.stock} unidades disponibles de ${productoInv.nombre}.`);
    return;
  }

  if (existente) {
    existente.cantidad += 1;
  } else {
    activa.items.push({ id: item.id, nombre: item.nombre, precio: item.precio, cantidad: 1 });
  }

  await dbGuardarComanda({ ...activa });
  renderOrden();
  renderMesas();
}

async function cambiarCantidad(id, delta) {
  const activa = obtenerComandaActiva();
  if (!activa) return;

  const idx = activa.items.findIndex((i) => i.id === id);
  if (idx === -1) return;

  const productoInv = inventario.find((p) => p.id === id);
  const nuevaCantidad = activa.items[idx].cantidad + delta;

  if (delta > 0 && productoInv && nuevaCantidad > productoInv.stock) {
    alert(`Stock máximo disponible: ${productoInv.stock}`);
    return;
  }

  if (nuevaCantidad <= 0) {
    activa.items.splice(idx, 1);
  } else {
    activa.items[idx].cantidad = nuevaCantidad;
  }

  await dbGuardarComanda({ ...activa });
  renderOrden();
  renderMesas();
}

function renderOrden() {
  const activa = obtenerComandaActiva();
  if (!activa) return;

  document.getElementById("tituloComandaActiva").textContent = `Comanda: ${activa.mesa}`;
  document.getElementById("mesaInput").value = activa.mesa;
  document.getElementById("meseroInput").value = activa.mesero;

  listaOrden.innerHTML = "";

  if (activa.items.length === 0) {
    listaOrden.innerHTML = `<li class="orden-fila">Selecciona comidas o bebidas para esta comanda.</li>`;
  } else {
    activa.items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "orden-fila";
      li.innerHTML = `
        <div>
          <strong>${item.nombre}</strong><br />
          <small>${formatoMoneda(item.precio)} c/u</small>
        </div>
        <div class="cant-controles">
          <button type="button" onclick="cambiarCantidad(${item.id}, -1)">-</button>
          <span>${item.cantidad}</span>
          <button type="button" onclick="cambiarCantidad(${item.id}, 1)">+</button>
        </div>
        <strong>${formatoMoneda(item.precio * item.cantidad)}</strong>
      `;
      listaOrden.appendChild(li);
    });
  }

  const impuestoActivo = Boolean(activa.aplicarImpuesto);
  const btnToggleImp = document.getElementById("btnToggleImpuestoComanda");
  btnToggleImp.classList.toggle("on", impuestoActivo);
  btnToggleImp.classList.toggle("off", !impuestoActivo);
  btnToggleImp.setAttribute("aria-pressed", String(impuestoActivo));
  btnToggleImp.innerHTML = `
    <span class="icono-estado">${impuestoActivo ? "✓" : "✕"}</span>
    <span id="labelImpuesto">Impuesto (${config.impuestoPorcentaje}%)</span>
  `;

  const { subtotal, impuesto, total } = calcularTotalesComanda(activa);
  document.getElementById("subtotalTexto").textContent = formatoMoneda(subtotal);
  document.getElementById("impuestoTexto").textContent = formatoMoneda(impuesto);
  document.getElementById("totalTexto").textContent = formatoMoneda(total);

  actualizarUIPago(activa, total);
}

// Inventario en BD: agregar, editar, listar, borrar uno, borrar seleccionados y borrar todo
const tablaInventarioBody = document.getElementById("tablaInventarioBody");
const checkTodosInventario = document.getElementById("checkTodosInventario");
const btnBorrarSeleccionados = document.getElementById("btnBorrarSeleccionados");
const btnBorrarTodo = document.getElementById("btnBorrarTodo");

const modalEditarProducto = document.getElementById("modalEditarProducto");
const formEditarProducto = document.getElementById("formEditarProducto");

function abrirModalEditar(id) {
  const prod = inventario.find((p) => p.id === Number(id));
  if (!prod) return;

  const selectEditCat = document.getElementById("editProdCategoria");
  selectEditCat.innerHTML = "";

  const nombresCat = new Set(categorias.map((c) => c.nombre));
  if (prod.categoria && !nombresCat.has(prod.categoria)) {
    nombresCat.add(prod.categoria);
  }

  nombresCat.forEach((nombreCat) => {
    const opt = document.createElement("option");
    opt.value = nombreCat;
    opt.textContent = nombreCat;
    selectEditCat.appendChild(opt);
  });

  document.getElementById("editProdId").value = prod.id;
  document.getElementById("editProdNombre").value = prod.nombre;
  selectEditCat.value = prod.categoria || "";
  document.getElementById("editProdPrecio").value = prod.precio;
  document.getElementById("editProdStock").value = prod.stock;

  modalEditarProducto.classList.remove("oculto");
  document.getElementById("editProdNombre").focus();
}

function cerrarModalEditar() {
  modalEditarProducto.classList.add("oculto");
  formEditarProducto.reset();
}

document.getElementById("btnCerrarModalEditar").addEventListener("click", cerrarModalEditar);
document.getElementById("btnCancelarEdicion").addEventListener("click", cerrarModalEditar);

modalEditarProducto.addEventListener("click", (e) => {
  if (e.target === modalEditarProducto) {
    cerrarModalEditar();
  }
});

formEditarProducto.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = Number(document.getElementById("editProdId").value);
  const nombre = document.getElementById("editProdNombre").value.trim();
  const categoria = document.getElementById("editProdCategoria").value;
  const precio = parseFloat(document.getElementById("editProdPrecio").value);
  const stock = parseInt(document.getElementById("editProdStock").value, 10);

  const original = inventario.find((p) => p.id === id);
  if (!original || !nombre || isNaN(precio) || isNaN(stock)) return;

  const actualizado = {
    ...original,
    nombre,
    categoria,
    precio,
    stock,
    actualizadoEn: new Date().toISOString()
  };

  await dbActualizarProducto(actualizado);
  inventario = inventario.map((p) => (p.id === id ? actualizado : p));

  for (const cmd of comandas) {
    let modificada = false;
    cmd.items = cmd.items
      .map((item) => {
        if (item.id === id) {
          modificada = true;
          const cantAjustada = Math.min(item.cantidad, stock);
          if (cantAjustada <= 0) return null;
          return {
            ...item,
            nombre: actualizado.nombre,
            precio: actualizado.precio,
            cantidad: cantAjustada
          };
        }
        return item;
      })
      .filter(Boolean);

    if (modificada) {
      await dbGuardarComanda({ ...cmd });
    }
  }

  cerrarModalEditar();
  renderMenu();
  renderOrden();
  renderMesas();
  renderTablaInventario();
});

function sincronizarControlesSeleccion() {
  const idsExistentes = new Set(inventario.map((i) => i.id));
  seleccionadosInventario.forEach((id) => {
    if (!idsExistentes.has(id)) seleccionadosInventario.delete(id);
  });

  const totalSel = seleccionadosInventario.size;
  btnBorrarSeleccionados.textContent = `Borrar seleccionadas (${totalSel})`;
  btnBorrarSeleccionados.disabled = totalSel === 0;
  btnBorrarTodo.disabled = inventario.length === 0;

  checkTodosInventario.checked =
    inventario.length > 0 && inventario.every((item) => seleccionadosInventario.has(item.id));
  checkTodosInventario.indeterminate = totalSel > 0 && totalSel < inventario.length;
}

function renderTablaInventario() {
  tablaInventarioBody.innerHTML = "";

  if (inventario.length === 0) {
    tablaInventarioBody.innerHTML = `
      <tr>
        <td colspan="6" class="texto-tenue">Tu base de datos de inventario está vacía. Agrega tus productos a la izquierda.</td>
      </tr>
    `;
    sincronizarControlesSeleccion();
    return;
  }

  inventario.forEach((item) => {
    const checked = seleccionadosInventario.has(item.id) ? "checked" : "";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="col-check">
        <input
          type="checkbox"
          class="check-item-inv"
          data-id="${item.id}"
          ${checked}
        />
      </td>
      <td>${item.nombre}</td>
      <td>${item.categoria}</td>
      <td>${formatoMoneda(item.precio)}</td>
      <td>${item.stock}</td>
      <td class="celda-acciones">
        <button type="button" class="btn editar" onclick="abrirModalEditar(${item.id})">Editar</button>
        <button type="button" class="btn peligro" onclick="eliminarProducto(${item.id})">Eliminar</button>
      </td>
    `;
    tablaInventarioBody.appendChild(tr);
  });

  document.querySelectorAll(".check-item-inv").forEach((chk) => {
    chk.addEventListener("change", (e) => {
      const id = Number(e.target.dataset.id);
      if (e.target.checked) {
        seleccionadosInventario.add(id);
      } else {
        seleccionadosInventario.delete(id);
      }
      sincronizarControlesSeleccion();
    });
  });

  sincronizarControlesSeleccion();
}

checkTodosInventario.addEventListener("change", (e) => {
  if (e.target.checked) {
    inventario.forEach((item) => seleccionadosInventario.add(item.id));
  } else {
    seleccionadosInventario.clear();
  }
  renderTablaInventario();
});

async function eliminarProductosPorIds(idsAEliminar) {
  const listaIds = Array.from(idsAEliminar).map(Number);
  const setIds = new Set(listaIds);

  await dbEliminarProductos(listaIds);
  inventario = inventario.filter((item) => !setIds.has(item.id));

  for (const cmd of comandas) {
    const antes = cmd.items.length;
    cmd.items = cmd.items.filter((item) => !setIds.has(item.id));
    if (cmd.items.length !== antes) {
      await dbGuardarComanda({ ...cmd });
    }
  }

  setIds.forEach((id) => seleccionadosInventario.delete(id));

  renderMenu();
  renderOrden();
  renderMesas();
  renderTablaInventario();
}

async function eliminarProducto(id) {
  await eliminarProductosPorIds([id]);
}

btnBorrarSeleccionados.addEventListener("click", async () => {
  if (seleccionadosInventario.size === 0) return;
  const ids = Array.from(seleccionadosInventario);
  if (!confirm(`¿Eliminar ${ids.length} producto(s) seleccionado(s) de la base de datos?`)) return;
  await eliminarProductosPorIds(ids);
});

btnBorrarTodo.addEventListener("click", async () => {
  if (inventario.length === 0) return;
  if (!confirm("¿Seguro que deseas borrar TODOS los productos de la base de datos?")) return;

  await dbVaciarProductos();
  inventario = [];

  for (const cmd of comandas) {
    if (cmd.items.length > 0) {
      cmd.items = [];
      await dbGuardarComanda({ ...cmd });
    }
  }

  seleccionadosInventario.clear();

  renderMenu();
  renderOrden();
  renderMesas();
  renderTablaInventario();
});

document.getElementById("formInventario").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nombre = document.getElementById("invNombre").value.trim();
  const categoria = document.getElementById("invCategoria").value;
  const precio = parseFloat(document.getElementById("invPrecio").value);
  const stock = parseInt(document.getElementById("invStock").value, 10);

  if (!categoria) {
    alert("Primero crea al menos una categoría.");
    return;
  }

  if (!nombre || isNaN(precio) || isNaN(stock)) return;

  const nuevoProducto = await dbAgregarProducto({
    nombre,
    categoria,
    precio,
    stock,
    creadoEn: new Date().toISOString()
  });

  inventario.push(nuevoProducto);
  e.target.reset();
  renderCategoriasUI();
  renderMenu();
  renderTablaInventario();
});

// Configuración en BD
document.getElementById("formConfig").addEventListener("submit", async (e) => {
  e.preventDefault();
  config = {
    nombreNegocio: document.getElementById("cfgNombre").value.trim() || CONFIG_BASE.nombreNegocio,
    subtitulo: document.getElementById("cfgSubtitulo").value.trim() || CONFIG_BASE.subtitulo,
    rnc: document.getElementById("cfgRnc").value.trim(),
    moneda: document.getElementById("cfgMoneda").value.trim() || "$",
    impuestoPorcentaje: Math.max(0, parseFloat(document.getElementById("cfgImpuesto").value) || 0),
    aplicarImpuesto: document.getElementById("cfgAplicarImpuesto").checked,
    anchoTicket: document.getElementById("cfgAnchoTicket").value
  };

  for (const cmd of comandas) {
    cmd.aplicarImpuesto = config.aplicarImpuesto;
    await dbGuardarComanda({ ...cmd });
  }

  await dbGuardarConfig(config);
  aplicarConfiguracionEnUI();

  const msg = document.getElementById("mensajeConfigGuardada");
  msg.textContent = "Configuración guardada en la base de datos.";
  setTimeout(() => {
    msg.textContent = "";
  }, 1500);
});

// Cierre de efectivo y tarjeta por rango de fechas
async function inicializarYRenderizarCierre() {
  const inputDesde = document.getElementById("cierreFechaDesde");
  const inputHasta = document.getElementById("cierreFechaHasta");
  const hoy = obtenerClaveFechaLocal(new Date());

  if (!inputDesde.value) inputDesde.value = hoy;
  if (!inputHasta.value) inputHasta.value = inputDesde.value;

  await renderizarCierre();
}

async function renderizarCierre() {
  const inputDesde = document.getElementById("cierreFechaDesde");
  const inputHasta = document.getElementById("cierreFechaHasta");
  const hoy = obtenerClaveFechaLocal(new Date());

  let desde = inputDesde.value || hoy;
  let hasta = inputHasta.value || desde;

  if (desde > hasta) {
    const temp = desde;
    desde = hasta;
    hasta = temp;
    inputDesde.value = desde;
    inputHasta.value = hasta;
  }

  const todasFacturas = await dbObtenerFacturas();

  const facturasFiltradas = todasFacturas
    .filter((f) => {
      const clave = f.fechaClave || obtenerClaveFechaLocal(f.fecha);
      return clave && clave >= desde && clave <= hasta;
    })
    .sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));

  const resumen = {
    efectivo: { count: 0, subtotal: 0, impuesto: 0, total: 0 },
    tarjeta: { count: 0, subtotal: 0, impuesto: 0, total: 0 },
    general: { count: 0, subtotal: 0, impuesto: 0, total: 0 }
  };

  for (const f of facturasFiltradas) {
    const esTarjeta = f.metodoPago === "tarjeta";
    const bucket = esTarjeta ? resumen.tarjeta : resumen.efectivo;
    const sub = Number(f.subtotal || 0);
    const imp = Number(f.impuesto || 0);
    const tot = Number(f.total || 0);

    bucket.count += 1;
    bucket.subtotal += sub;
    bucket.impuesto += imp;
    bucket.total += tot;

    resumen.general.count += 1;
    resumen.general.subtotal += sub;
    resumen.general.impuesto += imp;
    resumen.general.total += tot;
  }

  document.getElementById("cierreEfectivoTotal").textContent = formatoMoneda(resumen.efectivo.total);
  document.getElementById("cierreEfectivoCount").textContent = `${resumen.efectivo.count} ${
    resumen.efectivo.count === 1 ? "recibo" : "recibos"
  }`;
  document.getElementById("cierreEfectivoDetalle").textContent = `Sub: ${formatoMoneda(
    resumen.efectivo.subtotal
  )} · Imp: ${formatoMoneda(resumen.efectivo.impuesto)}`;

  document.getElementById("cierreTarjetaTotal").textContent = formatoMoneda(resumen.tarjeta.total);
  document.getElementById("cierreTarjetaCount").textContent = `${resumen.tarjeta.count} ${
    resumen.tarjeta.count === 1 ? "recibo" : "recibos"
  }`;
  document.getElementById("cierreTarjetaDetalle").textContent = `Sub: ${formatoMoneda(
    resumen.tarjeta.subtotal
  )} · Imp: ${formatoMoneda(resumen.tarjeta.impuesto)}`;

  document.getElementById("cierreGeneralTotal").textContent = formatoMoneda(resumen.general.total);
  document.getElementById("cierreGeneralCount").textContent = `${resumen.general.count} ${
    resumen.general.count === 1 ? "recibo en total" : "recibos en total"
  }`;
  document.getElementById("cierreGeneralDetalle").textContent = `Sub: ${formatoMoneda(
    resumen.general.subtotal
  )} · Imp: ${formatoMoneda(resumen.general.impuesto)}`;

  const tbody = document.getElementById("tablaCierreBody");
  tbody.innerHTML = "";

  if (facturasFiltradas.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="texto-tenue">No hay recibos guardados entre ${desde} y ${hasta}.</td>
      </tr>
    `;
    return;
  }

  for (const f of facturasFiltradas) {
    const esTarjeta = f.metodoPago === "tarjeta";
    const clave = f.fechaClave || obtenerClaveFechaLocal(f.fecha);
    const detalleItems = Array.isArray(f.items)
      ? f.items.map((i) => `${i.cantidad}x ${i.nombre}`).join(", ")
      : "";

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>#${f.id}</strong><br><small class="texto-tenue">${clave} · ${f.fechaTexto || ""}</small></td>
      <td>${f.mesa || "Sin mesa"}<br><small class="texto-tenue">Atiende: ${f.mesero || "Caja"}</small></td>
      <td><small>${detalleItems}</small></td>
      <td><span class="badge-pago ${esTarjeta ? "badge-tarjeta" : "badge-efectivo"}">${
      esTarjeta ? "Tarjeta" : "Efectivo"
    }</span></td>
      <td>${formatoMoneda(f.subtotal)}</td>
      <td>${formatoMoneda(f.impuesto)}</td>
      <td><strong>${formatoMoneda(f.total)}</strong></td>
    `;
    tbody.appendChild(tr);
  }
}

document.getElementById("btnGenerarCierre").addEventListener("click", renderizarCierre);

document.getElementById("btnCierreHoy").addEventListener("click", async () => {
  const hoy = obtenerClaveFechaLocal(new Date());
  document.getElementById("cierreFechaDesde").value = hoy;
  document.getElementById("cierreFechaHasta").value = hoy;
  await renderizarCierre();
});

document.getElementById("cierreFechaDesde").addEventListener("change", () => {
  const inputDesde = document.getElementById("cierreFechaDesde");
  const inputHasta = document.getElementById("cierreFechaHasta");
  if (inputDesde.value && (!inputHasta.value || inputHasta.value < inputDesde.value)) {
    inputHasta.value = inputDesde.value;
  }
  renderizarCierre();
});

document.getElementById("cierreFechaHasta").addEventListener("change", renderizarCierre);

// Facturación, descuento de stock en BD, registro de factura e impresión
async function descontarStockComandaEnBD(comanda) {
  for (const itemOrden of comanda.items) {
    const prod = inventario.find((p) => p.id === itemOrden.id);
    if (prod) {
      prod.stock = Math.max(0, prod.stock - itemOrden.cantidad);
      await dbActualizarProducto({ ...prod });
    }
  }
}

async function prepararEImprimirFactura() {
  const activa = obtenerComandaActiva();
  if (!activa || activa.items.length === 0) {
    alert("Agrega productos a esta comanda antes de facturar.");
    return;
  }

  const mesa = activa.mesa.trim() || "Sin mesa";
  const mesero = activa.mesero.trim() || "Caja";
  const ahora = new Date();
  const fechaTexto = ahora.toLocaleString();
  const fechaClave = obtenerClaveFechaLocal(ahora);
  const { subtotal, impuesto, total } = calcularTotalesComanda(activa);
  const esEfectivo = activa.metodoPago !== "tarjeta";
  const recibido = esEfectivo ? Number(activa.montoRecibido || 0) : total;
  const cambio = esEfectivo ? Math.max(0, recibido - total) : 0;

  if (esEfectivo && recibido > 0 && recibido < total) {
    alert(`El monto recibido (${formatoMoneda(recibido)}) es menor que el total (${formatoMoneda(total)}).`);
    return;
  }

  document.getElementById("ticketTitulo").textContent = config.nombreNegocio;
  document.getElementById("ticketSubtitulo").textContent = config.subtitulo;
  document.getElementById("ticketRnc").textContent = config.rnc;
  document.getElementById("ticketFecha").textContent = fechaTexto;
  document.getElementById("ticketMesa").textContent = `${mesa} | Atiende: ${mesero}`;

  document.getElementById("ticketItems").innerHTML = activa.items
    .map(
      (item) => `
      <div class="ticket-linea">
        <span>${item.cantidad}x ${item.nombre}</span>
        <span>${formatoMoneda(item.precio * item.cantidad)}</span>
      </div>
    `
    )
    .join("");

  document.getElementById("tSubtotal").textContent = formatoMoneda(subtotal);
  const filaTicketImpuesto = document.getElementById("tFilaImpuesto");
  if (activa.aplicarImpuesto) {
    filaTicketImpuesto.style.display = "flex";
    filaTicketImpuesto.innerHTML =
      `Impuesto (${config.impuestoPorcentaje}%): <span id="tImpuesto">${formatoMoneda(impuesto)}</span>`;
  } else {
    filaTicketImpuesto.style.display = "none";
  }
  document.getElementById("tTotal").textContent = formatoMoneda(total);
  document.getElementById("tMetodoPago").textContent = esEfectivo ? "Efectivo" : "Tarjeta";

  const filaEfectivo = document.getElementById("tFilaEfectivo");
  const filaCambio = document.getElementById("tFilaCambio");
  if (esEfectivo) {
    filaEfectivo.style.display = "flex";
    filaCambio.style.display = "flex";
    document.getElementById("tRecibido").textContent = formatoMoneda(recibido);
    document.getElementById("tCambio").textContent = formatoMoneda(cambio);
  } else {
    filaEfectivo.style.display = "none";
    filaCambio.style.display = "none";
  }

  document.getElementById("ticketPie").innerHTML =
    `¡Gracias por su preferencia!<br />${config.nombreNegocio}`;

  window.print();

  await dbRegistrarFactura({
    fecha: ahora.toISOString(),
    fechaClave,
    fechaTexto,
    mesa,
    mesero,
    items: structuredClone(activa.items),
    subtotal,
    impuesto,
    total,
    metodoPago: esEfectivo ? "efectivo" : "tarjeta",
    montoRecibido: recibido,
    cambio,
    moneda: config.moneda
  });

  await descontarStockComandaEnBD(activa);

  activa.items = [];
  activa.montoRecibido = 0;
  await dbGuardarComanda({ ...activa });

  renderMenu();
  renderOrden();
  renderMesas();
  renderTablaInventario();

  if (document.getElementById("vista-cierre").classList.contains("activa")) {
    await renderizarCierre();
  }
}

document.getElementById("btnLimpiar").addEventListener("click", async () => {
  const activa = obtenerComandaActiva();
  if (!activa) return;
  activa.items = [];
  activa.montoRecibido = 0;
  await dbGuardarComanda({ ...activa });
  renderOrden();
  renderMesas();
});

document.getElementById("btnFacturar").addEventListener("click", prepararEImprimirFactura);

window.cambiarCantidad = cambiarCantidad;
window.abrirModalEditar = abrirModalEditar;
window.eliminarProducto = eliminarProducto;
window.eliminarCategoria = eliminarCategoria;

async function iniciarAplicacion() {
  await abrirBaseDatos();

  const configGuardada = await dbObtenerConfig();
  if (configGuardada) {
    config = { ...CONFIG_BASE, ...configGuardada };
  } else {
    await dbGuardarConfig(config);
  }

  categorias = await dbObtenerCategorias();
  inventario = await dbObtenerProductos();
  const comandasGuardadas = await dbObtenerComandas();
  comandas = comandasGuardadas.map(normalizarComanda);

  if (comandas.length === 0) {
    const mesaInicial = await dbGuardarComanda(
      normalizarComanda({
        mesa: "Mesa 1",
        mesero: "Carlos",
        items: [],
        aplicarImpuesto: Boolean(config.aplicarImpuesto),
        metodoPago: "efectivo",
        montoRecibido: 0
      })
    );
    comandas = [mesaInicial];
  }

  comandaActivaId = comandas[0].id;
  aplicarConfiguracionEnUI();
}

iniciarAplicacion();