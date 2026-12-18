const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("./core");

test("parseInventoryCsv imports the reference CSV structure", () => {
  const headers = ["ITEM","Responsable","Consumibles para uso general y pruebas iniciales","Cantidad","Unidad de medida","Factor","Total","STOCK CRITICO","PART","DTR","PROV","Ariba","Nombre","Codigo","Link","Precio","Q","R","Estado","INVENTARIO INCIAL","STOCK PAÑOL","SALIDA"];
  const row = Array(22).fill("");
  row[0] = "49";
  row[2] = "BROCHA DE 2";
  row[4] = "UND";
  row[19] = "30";
  row[20] = "14";
  row[21] = "16";
  const csv = headers.join(";") + "\n" + row.join(";");
  const result = core.parseInventoryCsv(csv);
  assert.equal(result.length, 1);
  assert.equal(result[0].name, "BROCHA DE 2");
  assert.equal(result[0].unit, "UND");
  assert.equal(result[0].initial, 30);
  assert.equal(result[0].stock, 14);
});

test("applyMovement adds entries and subtracts exits", () => {
  const inventory = [{ id:"1", name:"Brocha", stock:10, unit:"UND", critical:2 }];
  assert.equal(core.applyMovement(inventory, { itemId:"1", type:"entrada", quantity:5 })[0].stock, 15);
  assert.equal(core.applyMovement(inventory, { itemId:"1", type:"salida", quantity:4 })[0].stock, 6);
});

test("summarizeMovements respects date range", () => {
  const movements = [
    { date:"2026-12-01", type:"entrada", quantity:4 },
    { date:"2026-12-02", type:"salida", quantity:2 },
    { date:"2026-12-03", type:"entrada", quantity:3 }
  ];
  const summary = core.summarizeMovements(movements, "2026-12-02", "2026-12-03");
  assert.equal(summary.entradas.count, 1);
  assert.equal(summary.entradas.quantity, 3);
  assert.equal(summary.salidas.count, 1);
  assert.equal(summary.salidas.quantity, 2);
});

test("periodKey produces daily and monthly keys", () => {
  assert.equal(core.periodKey("2026-12-18", "daily"), "2026-12-18");
  assert.equal(core.periodKey("2026-12-18", "monthly"), "2026-12");
});
