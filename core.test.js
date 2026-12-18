const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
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

test("parseInventoryCsv imports the supplied reference file", () => {
  const csv = fs.readFileSync("Control Inventario Pañol alstom PC13 APPITRACK 18.12.2026.csv", "utf8");
  const inventory = core.parseInventoryCsv(csv);
  const brush = inventory.find((item) => item.name === 'BROCHA DE 2"');
  assert.ok(inventory.length > 0);
  assert.ok(brush);
  assert.equal(brush.initial, 30);
  assert.equal(brush.stock, 14);
  assert.equal(brush.unit, "UND");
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

test("summarizeLoans groups loans by worker and daily or monthly period", () => {
  const loans = [
    { deliveryDate:"2026-12-01", returnDate:"2026-12-02", worker:"Ana", tool:"Taladro" },
    { deliveryDate:"2026-12-03", returnDate:"", worker:"Ana", tool:"Llave" },
    { deliveryDate:"2026-12-04", returnDate:"", worker:"Luis", tool:"Taladro" },
    { deliveryDate:"2026-11-30", returnDate:"2026-12-01", worker:"Ana", tool:"Martillo" }
  ];
  const daily = core.summarizeLoans(loans, "2026-12-01", "2026-12-04", "daily");
  assert.equal(daily.length, 4);
  const anaDaily = daily.find((row) => row.period === "2026-12-03");
  assert.deepEqual({ worker:anaDaily.worker, tools:anaDaily.tools, loans:anaDaily.loans, returns:anaDaily.returns, pending:anaDaily.pending },
    { worker:"Ana", tools:"Llave", loans:1, returns:0, pending:1 });
  const returnDaily = daily.find((row) => row.period === "2026-12-01");
  assert.deepEqual({ tools:returnDaily.tools, loans:returnDaily.loans, returns:returnDaily.returns, pending:returnDaily.pending },
    { tools:"Martillo, Taladro", loans:1, returns:1, pending:0 });

  const monthly = core.summarizeLoans(loans, "2026-12-01", "2026-12-04", "monthly");
  const anaMonthly = monthly.find((row) => row.period === "2026-12" && row.worker === "Ana");
  assert.deepEqual({ tools:anaMonthly.tools, loans:anaMonthly.loans, returns:anaMonthly.returns, pending:anaMonthly.pending },
    { tools:"Llave, Martillo, Taladro", loans:2, returns:2, pending:1 });
});

test("periodKey produces daily and monthly keys", () => {
  assert.equal(core.periodKey("2026-12-18", "daily"), "2026-12-18");
  assert.equal(core.periodKey("2026-12-18", "monthly"), "2026-12");
});
