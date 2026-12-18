(function () {
  const core = window.InventoryCore;
  const STORAGE_KEY = "panol-alstom-v1";
  const today = new Date().toISOString().slice(0, 10);
  let state = loadState();

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved) return { inventory: saved.inventory || [], movements: saved.movements || [], loans: saved.loans || [] };
    } catch (_) {}
    return { inventory: [], movements: [], loans: [] };
  }

  function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
  }
  function toast(message) {
    const element = document.getElementById("toast");
    element.textContent = message;
    element.classList.add("show");
    setTimeout(() => element.classList.remove("show"), 2400);
  }

  function switchTab(name) {
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === name));
    document.querySelectorAll(".panel").forEach((panel) => panel.classList.toggle("active", panel.id === name));
  }

  function renderInventory() {
    const search = document.getElementById("inventorySearch").value;
    const filter = stockFilter.value;
    document.getElementById("inventoryBody").innerHTML = state.inventory.filter((item) => {
      if (search && !item.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (filter === "empty" && item.stock > 0) return false;
      if (filter === "critical" && item.stock > item.critical) return false;
      return true;
    }).map((item) => {
      const status = item.stock <= 0 ? ["SIN STOCK", "danger"] : item.stock <= item.critical ? ["CRÍTICO", "warning"] : ["OK", "ok"];
      return `<tr><td>${escapeHtml(item.code)}</td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.unit)}</td><td>${core.numberValue(item.stock)}</td><td>${core.numberValue(item.critical)}</td><td><span class="badge ${status[1]}">${status[0]}</span></td></tr>`;
    }).join("") || '<tr><td colspan="6">No hay insumos registrados.</td></tr>';
  }

  function renderMovements() {
    const from = movementDateFrom.value;
    const to = movementDateTo.value;
    const type = movementTypeFilter.value;
    const items = new Map(state.inventory.map((item) => [item.id, item]));
    const filtered = state.movements.filter((movement) =>
      (!from || movement.date >= from) && (!to || movement.date <= to) && (type === "all" || movement.type === type)
    ).sort((a, b) => b.date.localeCompare(a.date));
    movementBody.innerHTML = filtered.map((movement) => {
      const item = items.get(movement.itemId);
      return `<tr><td>${escapeHtml(movement.date)}</td><td><span class="badge ${movement.type === "entrada" ? "ok" : "warning"}">${movement.type.toUpperCase()}</span></td><td>${escapeHtml(item ? item.name : "Insumo eliminado")}</td><td>${core.numberValue(movement.quantity)} ${escapeHtml(item ? item.unit : "")}</td><td>${escapeHtml(movement.responsible)}</td><td>${escapeHtml(movement.note)}</td></tr>`;
    }).join("") || '<tr><td colspan="6">No hay movimientos registrados.</td></tr>';
  }

  function renderLoans() {
    const active = state.loans.filter((loan) => !loan.returnDate);
    const overdue = active.filter((loan) => loan.dueDate && loan.dueDate < today);
    loanSummary.innerHTML = `
      <div class="card">Herramientas prestadas<strong>${active.length}</strong></div>
      <div class="card">Plazos vencidos<strong>${overdue.length}</strong></div>
      <div class="card">Préstamos registrados<strong>${state.loans.length}</strong></div>`;
    loanBody.innerHTML = state.loans.slice().sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate)).map((loan) => {
      const returned = Boolean(loan.returnDate);
      const overdueLoan = !returned && loan.dueDate && loan.dueDate < today;
      const status = returned ? ["DEVUELTO", "ok"] : overdueLoan ? ["VENCIDO", "danger"] : ["PRESTADO", "loan"];
      return `<tr><td>${escapeHtml(loan.tool)}</td><td>${escapeHtml(loan.worker)}</td><td>${escapeHtml(loan.deliveryDate)}</td><td>${escapeHtml(loan.returnDate || loan.dueDate || "—")}</td><td><span class="badge ${status[1]}">${status[0]}</span></td><td>${returned ? "—" : `<button class="loan-return" data-loan-id="${escapeHtml(loan.id)}" type="button">Registrar devolución</button>`}</td></tr>`;
    }).join("") || '<tr><td colspan="6">No hay préstamos registrados.</td></tr>';
  }

  function reportData() {
    const from = reportFrom.value;
    const to = reportTo.value;
    const period = reportPeriod.value === "monthly" ? "monthly" : "daily";
    const groups = new Map();
    state.movements.forEach((movement) => {
      if (from && movement.date < from) return;
      if (to && movement.date > to) return;
      const key = core.periodKey(movement.date, period);
      const group = groups.get(key) || { period:key, entradas:0, entradaQuantity:0, salidas:0, salidaQuantity:0 };
      if (movement.type === "entrada") { group.entradas++; group.entradaQuantity += core.numberValue(movement.quantity); }
      else { group.salidas++; group.salidaQuantity += core.numberValue(movement.quantity); }
      groups.set(key, group);
    });
    return [...groups.values()].sort((a, b) => b.period.localeCompare(a.period));
  }

  function loanReportData() {
    const period = reportPeriod.value === "monthly" ? "monthly" : "daily";
    return core.summarizeLoans(state.loans, reportFrom.value, reportTo.value, period);
  }

  function renderReports() {
    const summary = core.summarizeMovements(state.movements, reportFrom.value, reportTo.value);
    const loanRows = loanReportData();
    const loanSummary = loanRows.reduce((totals, row) => ({
      loans: totals.loans + row.loans,
      returns: totals.returns + row.returns,
      pending: totals.pending + row.pending
    }), { loans: 0, returns: 0, pending: 0 });
    reportCards.innerHTML = `
      <div class="card">Entradas<strong>${summary.entradas.count}</strong></div>
      <div class="card">Cantidad entrada<strong>${summary.entradas.quantity}</strong></div>
      <div class="card">Salidas<strong>${summary.salidas.count}</strong></div>
      <div class="card">Cantidad salida<strong>${summary.salidas.quantity}</strong></div>
      <div class="card">Préstamos<strong>${loanSummary.loans}</strong></div>
      <div class="card">Devoluciones<strong>${loanSummary.returns}</strong></div>
      <div class="card">Pendientes<strong>${loanSummary.pending}</strong></div>`;
    reportBody.innerHTML = reportData().map((row) =>
      `<tr><td>${escapeHtml(row.period)}</td><td>${row.entradas}</td><td>${row.entradaQuantity}</td><td>${row.salidas}</td><td>${row.salidaQuantity}</td></tr>`
    ).join("") || '<tr><td colspan="5">No hay movimientos en el período.</td></tr>';
    loanReportBody.innerHTML = loanRows.map((row) =>
      `<tr><td>${escapeHtml(row.period)}</td><td>${escapeHtml(row.worker)}</td><td>${escapeHtml(row.tools)}</td><td>${row.loans}</td><td>${row.returns}</td><td>${row.pending}</td></tr>`
    ).join("") || '<tr><td colspan="6">No hay préstamos en el período.</td></tr>';
  }

  function renderMovementItems() {
    movementItem.innerHTML = state.inventory.map((item) =>
      `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)} (${core.numberValue(item.stock)} ${escapeHtml(item.unit)})</option>`
    ).join("");
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => switchTab(tab.dataset.tab)));
  document.getElementId ? null : null;
  inventorySearch.addEventListener("input", renderInventory);
  stockFilter.addEventListener("change", renderInventory);
  [movementDateFrom, movementDateTo, movementTypeFilter].forEach((field) => field.addEventListener("change", renderMovements));
  [reportFrom, reportTo, reportPeriod].forEach((field) => field.addEventListener("change", renderReports));

  addItemButton.addEventListener("click", () => itemDialog.showModal());
  movementButton.addEventListener("click", () => {
    movementForm.date.value = today;
    renderMovementItems();
    movementDialog.showModal();
  });
  loanButton.addEventListener("click", () => {
    loanForm.deliveryDate.value = today;
    loanDialog.showModal();
  });

  itemForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.submitter.value !== "save") { itemDialog.close(); return; }
    const data = new FormData(itemForm);
    const stock = core.numberValue(data.get("stock"));
    state.inventory.push({
      id: `item-${Date.now()}`, code: data.get("code").trim(), name: data.get("name").trim(),
      unit: data.get("unit").trim(), stock, initial: stock, critical: core.numberValue(data.get("critical")), responsible: ""
    });
    saveState(); itemForm.reset(); itemDialog.close(); renderInventory(); toast("Insumo agregado");
  });

  movementForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.submitter.value !== "save") { movementDialog.close(); return; }
    const data = new FormData(movementForm);
    const movement = {
      id: `move-${Date.now()}`, date:data.get("date"), type:data.get("type"),
      itemId:data.get("itemId"), quantity:core.numberValue(data.get("quantity")),
      responsible:data.get("responsible").trim(), note:data.get("note").trim()
    };
    const item = state.inventory.find((entry) => entry.id === movement.itemId);
    if (movement.type === "salida" && item && movement.quantity > item.stock) {
      toast("La salida supera el stock disponible");
      return;
    }
    state.movements.push(movement);
    state.inventory = core.applyMovement(state.inventory, movement);
    saveState(); movementForm.reset(); movementDialog.close(); renderInventory(); renderMovements(); renderReports(); toast("Movimiento registrado");
  });

  loanForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.submitter.value !== "save") { loanDialog.close(); return; }
    const data = new FormData(loanForm);
    state.loans.push({
      id:`loan-${Date.now()}`, tool:data.get("tool").trim(), worker:data.get("worker").trim(),
      deliveryDate:data.get("deliveryDate"), dueDate:data.get("dueDate"), note:data.get("note").trim(), returnDate:""
    });
    saveState(); loanForm.reset(); loanDialog.close(); renderLoans(); renderReports(); toast("Préstamo registrado");
  });

  loanBody.addEventListener("click", (event) => {
    const button = event.target.closest("[data-loan-id]");
    if (!button) return;
    const loan = state.loans.find((entry) => entry.id === button.dataset.loanId);
    if (loan) { loan.returnDate = today; saveState(); renderLoans(); renderReports(); toast("Devolución registrada"); }
  });

  csvImport.addEventListener("change", async () => {
    const file = csvImport.files[0];
    if (!file) return;
    const inventory = core.parseInventoryCsv(await file.text());
    if (!inventory.length) { toast("No se encontraron insumos en el CSV"); return; }
    state.inventory = inventory.map((item) => ({ ...item, id: `csv-${item.code || item.name}-${Math.random().toString(36).slice(2)}` }));
    state.movements = [];
    saveState(); renderInventory(); renderMovementItems(); renderMovements(); renderReports(); toast(`${inventory.length} insumos importados`);
  });

  exportCsvButton.addEventListener("click", () => {
    const rows = [["periodo","entradas","cantidad_entrada","salidas","cantidad_salida"], ...reportData().map((row) =>
      [row.period,row.entradas,row.entradaQuantity,row.salidas,row.salidaQuantity])];
    download(`informe-panol-${today}.csv`, core.toCsv(rows), "text/csv;charset=utf-8");
  });
  exportLoanCsvButton.addEventListener("click", () => {
    const rows = [["periodo","trabajador","herramientas","prestamos","devoluciones","pendientes"], ...loanReportData().map((row) =>
      [row.period,row.worker,row.tools,row.loans,row.returns,row.pending])];
    download(`informe-prestamos-panol-${today}.csv`, core.toCsv(rows), "text/csv;charset=utf-8");
  });
  exportJsonButton.addEventListener("click", () => download(`informe-panol-${today}.json`, JSON.stringify({ inventory:state.inventory, movements:state.movements, loans:state.loans }, null, 2), "application/json"));
  printButton.addEventListener("click", () => window.print());

  const monthAgo = new Date(); monthAgo.setDate(monthAgo.getDate() - 30);
  reportFrom.value = monthAgo.toISOString().slice(0, 10);
  reportTo.value = today;
  renderInventory(); renderMovements(); renderLoans(); renderReports(); renderMovementItems();
})();
