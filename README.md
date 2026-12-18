# Insumos-Consumibles-Pa-ol.
Informes entradas y salidas de insumos consumibles Pañol Alstom.

## Aplicación web

Aplicación estática para registrar:

- Importación del inventario desde archivos CSV.
- Entradas y salidas de insumos.
- Préstamos de herramientas por trabajador y devoluciones.
- Seguimiento diario y mensual.
- Informes exportables a CSV y JSON.
- Impresión del informe activo.

Los datos se guardan localmente en el navegador mediante `localStorage`. No requiere cuentas, dependencias ni conexión a servicios externos.

### Uso

```bash
npm start
```

Abra `http://localhost:8080`. Desde la sección **Inventario**, use **Importar CSV** para cargar el archivo de referencia. Para ejecutar las validaciones:

```bash
npm test
```
