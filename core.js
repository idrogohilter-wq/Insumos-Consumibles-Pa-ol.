(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.InventoryCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function parseCsv(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let value = "";
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"' && quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (char === ";" && !quoted) {
        row.push(value);
        value = "";
      } else if ((char === "\n" || char === "\r") && !quoted) {
        if (char === "\r" && text[i + 1] === "\n") i++;
        row.push(value);
        if (row.some((cell) => cell.trim() !== "")) rows.push(row);
        row = [];
        value = "";
      } else {
        value += char;
      }
    }
    if (value !== "" || row.length) {
      row.push(value);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
    }
    return rows;
  }

  function numberValue(value) {
    if (typeof value === "number") return value;
    const parsed = Number(String(value || "").replace(/[^0-9,-]/g, "").replace(",", "."));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function parseInventoryCsv(text) {
    const rows = parseCsv(text);
    if (rows.length < 2) return [];
    const headers = rows[0].map((header) => header.trim().toLowerCase());
    let nameIndex = headers.findIndex((header) => header.includes("consumibles") || header.includes("descripcion") || header.includes("descripción"));
    let unitIndex = headers.findIndex((header) => header.includes("unidad"));
    let initialIndex = headers.findIndex((header) => header.includes("inventario incial") || header.includes("inventario inicial"));
    let stockIndex = headers.findIndex((header) => header.includes("stock pañol") || header.includes("stock panol"));
    let criticalIndex = headers.findIndex((header) => header.includes("stock critico"));
    if (nameIndex < 0) nameIndex = 2;
    if (unitIndex < 0) unitIndex = 4;

    return rows.slice(1).map((row, position) => {
      const name = String(row[nameIndex] || "").trim();
      if (!name) return null;
      const stock = stockIndex >= 0 ? numberValue(row[stockIndex]) : numberValue(row[initialIndex]);
      const initial = initialIndex >= 0 ? numberValue(row[initialIndex]) : stock;
      return {
        id: String(row[0] || `import-${position + 1}`).trim(),
        code: String(row[0] || "").trim(),
        name,
        unit: String(unitIndex >= 0 ? row[unitIndex] : "").trim() || "UND",
        initial,
        stock,
        critical: criticalIndex >= 0 ? numberValue(row[criticalIndex]) : 0,
        responsible: String(row[1] || "").trim()
      };
    }).filter(Boolean);
  }

  function applyMovement(inventory, movement) {
    const item = inventory.find((entry) => entry.id === movement.itemId);
    if (!item) return inventory;
    const quantity = numberValue(movement.quantity);
    if (quantity <= 0) return inventory;
    const delta = movement.type === "entrada" ? quantity : -quantity;
    return inventory.map((entry) => entry.id === item.id
      ? { ...entry, stock: Math.max(0, numberValue(entry.stock) + delta) }
      : entry);
  }

  function summarizeMovements(movements, from, to) {
    const entradas = { quantity: 0, count: 0 };
    const salidas = { quantity: 0, count: 0 };
    movements.forEach((movement) => {
      if (from && movement.date < from) return;
      if (to && movement.date > to) return;
      const target = movement.type === "entrada" ? entradas : salidas;
      target.quantity += numberValue(movement.quantity);
      target.count++;
    });
    return { entradas, salidas };
  }

  function summarizeLoans(loans, from, to, period) {
    const groups = new Map();
    function inRange(date) {
      return date && (!from || date >= from) && (!to || date <= to);
    }
    function groupFor(date, loan) {
      const key = `${periodKey(date, period)}\u0000${loan.worker}`;
      const group = groups.get(key) || {
        period: periodKey(date, period),
        worker: loan.worker,
        tools: new Set(),
        loans: 0,
        returns: 0,
        pending: 0
      };
      group.tools.add(loan.tool);
      groups.set(key, group);
      return group;
    }
    loans.forEach((loan) => {
      if (inRange(loan.deliveryDate)) {
        const group = groupFor(loan.deliveryDate, loan);
        group.loans++;
        if (!loan.returnDate) group.pending++;
      }
      if (inRange(loan.returnDate)) groupFor(loan.returnDate, loan).returns++;
    });
    return [...groups.values()]
      .map((group) => ({ ...group, tools: [...group.tools].sort().join(", ") }))
      .sort((a, b) => b.period.localeCompare(a.period) || a.worker.localeCompare(b.worker));
  }

  function periodKey(date, period) {
    return period === "monthly" ? String(date).slice(0, 7) : String(date).slice(0, 10);
  }

  function toCsv(rows) {
    return rows.map((row) => row.map((value) => {
      let text = String(value == null ? "" : value);
      if (/^[=+\-@]/.test(text)) text = "'" + text;
      return `"${text.replace(/"/g, '""')}"`;
    }).join(";")).join("\r\n");
  }

  return { parseCsv, parseInventoryCsv, applyMovement, summarizeMovements, summarizeLoans, periodKey, toCsv, numberValue };
});
