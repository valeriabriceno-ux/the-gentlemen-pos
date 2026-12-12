const DB_NAME = "GentlemanPOS_DB";
const DB_VERSION = 3;

const STORES = {
  PRODUCTOS: "productos",
  CATEGORIAS: "categorias",
  COMANDAS: "comandas",
  CONFIG: "configuracion",
  FACTURAS: "facturas",
  CIERRES: "cierres"
};

let dbInstancia = null;

function abrirBaseDatos() {
  return new Promise((resolve, reject) => {
    if (dbInstancia) {
      resolve(dbInstancia);
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.PRODUCTOS)) {
        const prodStore = db.createObjectStore(STORES.PRODUCTOS, {
          keyPath: "id",
          autoIncrement: true
        });
        prodStore.createIndex("categoria", "categoria", { unique: false });
        prodStore.createIndex("nombre", "nombre", { unique: false });
        prodStore.createIndex("serial", "serial", { unique: false });
      } else {
        const prodStore = event.currentTarget.transaction.objectStore(STORES.PRODUCTOS);
        if (!prodStore.indexNames.contains("serial")) {
          prodStore.createIndex("serial", "serial", { unique: false });
        }
      }

      if (!db.objectStoreNames.contains(STORES.CATEGORIAS)) {
        const catStore = db.createObjectStore(STORES.CATEGORIAS, {
          keyPath: "id",
          autoIncrement: true
        });
        catStore.createIndex("nombre", "nombre", { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.COMANDAS)) {
        db.createObjectStore(STORES.COMANDAS, {
          keyPath: "id",
          autoIncrement: true
        });
      }

      if (!db.objectStoreNames.contains(STORES.CONFIG)) {
        db.createObjectStore(STORES.CONFIG, {
          keyPath: "clave"
        });
      }

      if (!db.objectStoreNames.contains(STORES.FACTURAS)) {
        const factStore = db.createObjectStore(STORES.FACTURAS, {
          keyPath: "id",
          autoIncrement: true
        });
        factStore.createIndex("fecha", "fecha", { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.CIERRES)) {
        db.createObjectStore(STORES.CIERRES, {
          keyPath: "id",
          autoIncrement: true
        });
      }
    };

    request.onsuccess = (event) => {
      dbInstancia = event.target.result;
      resolve(dbInstancia);
    };

    request.onerror = (event) => {
      reject(event.target.error || new Error("Error al abrir la base de datos"));
    };
  });
}

function ejecutarTransaccion(storeName, modo, callback) {
  return abrirBaseDatos().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, modo);
        const store = tx.objectStore(storeName);

        let resultado;
        try {
          resultado = callback(store, resolve, reject);
        } catch (err) {
          reject(err);
        }

        tx.onerror = (event) => {
          reject(event.target.error || new Error("Error en transacción de base de datos"));
        };

        if (typeof resultado !== "undefined") {
          tx.oncomplete = () => resolve(resultado);
        }
      })
  );
}

// --- CATEGORÍAS ---
async function dbObtenerCategorias() {
  return ejecutarTransaccion(STORES.CATEGORIAS, "readonly", (store, resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function dbAgregarCategoria(categoria) {
  return ejecutarTransaccion(STORES.CATEGORIAS, "readwrite", (store, resolve, reject) => {
    const req = store.add(categoria);
    req.onsuccess = () => resolve({ ...categoria, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

async function dbEliminarCategoria(id) {
  return ejecutarTransaccion(STORES.CATEGORIAS, "readwrite", (store, resolve, reject) => {
    const req = store.delete(Number(id));
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

// --- PRODUCTOS / INVENTARIO ---
async function dbObtenerProductos() {
  return ejecutarTransaccion(STORES.PRODUCTOS, "readonly", (store, resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function dbAgregarProducto(producto) {
  return ejecutarTransaccion(STORES.PRODUCTOS, "readwrite", (store, resolve, reject) => {
    const req = store.add(producto);
    req.onsuccess = () => resolve({ ...producto, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

async function dbActualizarProducto(producto) {
  return ejecutarTransaccion(STORES.PRODUCTOS, "readwrite", (store, resolve, reject) => {
    const req = store.put(producto);
    req.onsuccess = () => resolve(producto);
    req.onerror = () => reject(req.error);
  });
}

async function dbEliminarProductos(ids) {
  const listaIds = Array.from(ids);
  if (listaIds.length === 0) return true;

  return ejecutarTransaccion(STORES.PRODUCTOS, "readwrite", (store, resolve, reject) => {
    let completados = 0;
    let fallo = false;

    listaIds.forEach((id) => {
      const req = store.delete(Number(id));
      req.onsuccess = () => {
        completados += 1;
        if (!fallo && completados === listaIds.length) {
          resolve(true);
        }
      };
      req.onerror = () => {
        if (!fallo) {
          fallo = true;
          reject(req.error);
        }
      };
    });
  });
}

async function dbVaciarProductos() {
  return ejecutarTransaccion(STORES.PRODUCTOS, "readwrite", (store, resolve, reject) => {
    const req = store.clear();
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

// --- COMANDAS / MESAS ---
async function dbObtenerComandas() {
  return ejecutarTransaccion(STORES.COMANDAS, "readonly", (store, resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function dbGuardarComanda(comanda) {
  return ejecutarTransaccion(STORES.COMANDAS, "readwrite", (store, resolve, reject) => {
    const req = store.put(comanda);
    req.onsuccess = () => resolve({ ...comanda, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

async function dbEliminarComanda(id) {
  return ejecutarTransaccion(STORES.COMANDAS, "readwrite", (store, resolve, reject) => {
    const req = store.delete(Number(id));
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

// --- CONFIGURACIÓN ---
async function dbObtenerConfig() {
  return ejecutarTransaccion(STORES.CONFIG, "readonly", (store, resolve, reject) => {
    const req = store.get("general");
    req.onsuccess = () => resolve(req.result ? req.result.datos : null);
    req.onerror = () => reject(req.error);
  });
}

async function dbGuardarConfig(datosConfig) {
  return ejecutarTransaccion(STORES.CONFIG, "readwrite", (store, resolve, reject) => {
    const req = store.put({ clave: "general", datos: datosConfig });
    req.onsuccess = () => resolve(datosConfig);
    req.onerror = () => reject(req.error);
  });
}

// --- FACTURAS / RECIBOS ---
async function dbRegistrarFactura(factura) {
  return ejecutarTransaccion(STORES.FACTURAS, "readwrite", (store, resolve, reject) => {
    const req = store.add(factura);
    req.onsuccess = () => resolve({ ...factura, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

async function dbObtenerFacturas() {
  return ejecutarTransaccion(STORES.FACTURAS, "readonly", (store, resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function dbActualizarFactura(factura) {
  return ejecutarTransaccion(STORES.FACTURAS, "readwrite", (store, resolve, reject) => {
    const req = store.put(factura);
    req.onsuccess = () => resolve(factura);
    req.onerror = () => reject(req.error);
  });
}

async function dbEliminarFactura(id) {
  return ejecutarTransaccion(STORES.FACTURAS, "readwrite", (store, resolve, reject) => {
    const req = store.delete(Number(id));
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

// --- CIERRES ---
async function dbRegistrarCierre(cierre) {
  return ejecutarTransaccion(STORES.CIERRES, "readwrite", (store, resolve, reject) => {
    const req = store.add(cierre);
    req.onsuccess = () => resolve({ ...cierre, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

async function dbObtenerCierres() {
  return ejecutarTransaccion(STORES.CIERRES, "readonly", (store, resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}