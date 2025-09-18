/* MF Control de Gastos - Interactivo y moderno */
const $ = (q)=>document.querySelector(q);
const $$ = (q)=>document.querySelectorAll(q);

const storeKey = "mf_gastos_v1";

// --- IDs ---
function genId(){ return Math.random().toString(36).slice(2) + Date.now().toString(36); }

function ensureIds(arr){
  let changed = false;
  arr.forEach(tx=>{ if(!tx.id){ tx.id = genId(); changed = true; } });
  if(changed) saveData(arr);
  return arr;
}


function nowISO(){ return new Date().toISOString(); }
function toLocalDateTime(iso){
  const d = new Date(iso);
  const fecha = d.toLocaleDateString();
  const hora = d.toLocaleTimeString();
  return `${fecha} ${hora}`;
}

function loadData(){
  try{ return JSON.parse(localStorage.getItem(storeKey)) || []; }catch(e){ return []; }
}
function saveData(arr){
  localStorage.setItem(storeKey, JSON.stringify(arr));
}

function addTx(tx){
  const data = loadData();
  if(!tx.id) tx.id = genId();
  data.push(tx);
  saveData(data);
}

function fmt(n){
  return Number(n).toLocaleString('es-PY', {minimumFractionDigits:0, maximumFractionDigits:0});
}

function render(){
  const data = applyFilter(loadData());
  // KPIs
  const ingresos = data.filter(x=>x.tipo==="saldo").reduce((a,b)=>a+Number(b.monto),0);
  const gastos = data.filter(x=>x.tipo==="gasto").reduce((a,b)=>a+Number(b.monto),0);
  const balance = ingresos - gastos;
  $("#ingresosKpi").textContent = "Gs. " + fmt(ingresos);
  $("#gastosKpi").textContent = "Gs. " + fmt(gastos);
  $("#balanceKpi").textContent = "Gs. " + fmt(balance);

  // List
  const cont = $("#movimientos");
  cont.innerHTML = "";
  data.slice().reverse().forEach(tx=>{
    const el = document.createElement("div");
    el.className = "item";
    el.innerHTML = `
      <div class="left">
        <div class="icon-round"><i class="fa-solid ${tx.tipo==='gasto'?'fa-arrow-trend-down':'fa-arrow-trend-up'}"></i></div>
        <div>
          <div class="title">${tx.local} <span class="badge ${tx.tipo}">${tx.tipo==='gasto'?'Gasto':'Saldo Positivo'}</span></div>
          <div class="sub">${toLocalDateTime(tx.fecha)}${tx.detalle? ' • '+escapeHtml(tx.detalle):''}</div>
        </div>
      </div>
      <div class="amount ${tx.tipo==='gasto'?'minus':'plus'}">${tx.tipo==='gasto'?'-':'+'} Gs. ${fmt(tx.monto)}</div>
    `;
    cont.appendChild(el);
  });

  drawChart(data);
}

function escapeHtml(str){
  return (str||"").replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
}

// Filters
function applyFilter(arr){
  const desde = $("#desde").value ? new Date($("#desde").value) : null;
  const hasta = $("#hasta").value ? new Date($("#hasta").value) : null;
  if(!desde && !hasta) return arr;
  return arr.filter(x=>{
    const d = new Date(x.fecha);
    if(desde && d < new Date(desde.toDateString())) return false;
    if(hasta){
      // include entire day
      const end = new Date(hasta);
      end.setHours(23,59,59,999);
      if(d > end) return false;
    }
    return true;
  });
}

// Chart
let chart;
function drawChart(data){
  // Aggregate by day totals: ingresos vs gastos
  const map = {};
  data.forEach(x=>{
    const day = new Date(x.fecha).toLocaleDateString();
    map[day] = map[day] || {ing:0, gas:0};
    if(x.tipo==='gasto') map[day].gas += Number(x.monto);
    else map[day].ing += Number(x.monto);
  });
  const labels = Object.keys(map);
  const ingresos = labels.map(k=>map[k].ing);
  const gastos = labels.map(k=>map[k].gas);
  const balance = labels.map((k,i)=>ingresos[i]-gastos[i]);

  const type = document.querySelector(".tab.active").dataset.chart;
  const ctx = document.getElementById("chart");

  if(chart) chart.destroy();
  chart = new Chart(ctx, {
    type: type === "pie" ? "pie" : type,
    data: {
      labels: labels.length?labels:["Sin datos"],
      datasets: type==="pie" ? [{
        label: "Composición",
        data: [ingresos.reduce((a,b)=>a+b,0), gastos.reduce((a,b)=>a+b,0)],
        // colors auto
      }] : [{
        label: "Ingresos",
        data: ingresos,
      },{
        label: "Gastos",
        data: gastos,
      },{
        label: "Balance",
        data: balance,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "top" },
        title: { display: false }
      },
      scales: type==="pie" ? {} : {
        y: { beginAtZero: true }
      }
    }
  });
}

// Export chart as JPG
async function downloadChartJpg(){
  if(!chart) return;
  const url = chart.toBase64Image("image/jpeg", 1.0);
  const a = document.createElement("a");
  a.href = url;
  a.download = "grafico.jpg";
  a.click();
}

// PDF
async function exportPdf(){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({orientation:"portrait", unit:"pt", format:"a4"});

  const data = applyFilter(loadData());
  const desde = $("#desde").value || "";
  const hasta = $("#hasta").value || "";
  // Title
  doc.setFont("helvetica","bold");
  doc.setFontSize(18);
  doc.text("MF - Informe de Movimientos", 40, 50);
  doc.setFontSize(11);
  doc.setFont("helvetica","normal");
  const r = new Date().toLocaleString();
  doc.text(`Generado: ${r}`, 40, 70);
  if(desde || hasta) doc.text(`Rango: ${desde||'inicio'} a ${hasta||'hoy'}`, 40, 85);

  // KPIs
  const ingresos = data.filter(x=>x.tipo==="saldo").reduce((a,b)=>a+Number(b.monto),0);
  const gastos = data.filter(x=>x.tipo==="gasto").reduce((a,b)=>a+Number(b.monto),0);
  const balance = ingresos - gastos;
  doc.text(`Ingresos: Gs. ${fmt(ingresos)}    Gastos: Gs. ${fmt(gastos)}    Balance: Gs. ${fmt(balance)}`, 40, 105);

  // Table
  const rows = data.map(x=>[toLocalDateTime(x.fecha), x.local, x.tipo==='gasto'?'Gasto':'Saldo +', Number(x.monto)]);
  doc.autoTable({
    startY: 120,
    head: [["Fecha", "Local", "Tipo", "Monto"]],
    body: rows,
    styles: {fontSize:10},
    headStyles: {fillColor:[10,88,255]},
    theme: 'striped'
  });

  // Try to add current chart image
  if(chart){
    const y = doc.lastAutoTable ? doc.lastAutoTable.finalY + 20 : 140;
    const imgUrl = chart.toBase64Image("image/png", 1.0);
    doc.text("Gráfico", 40, y);
    doc.addImage(imgUrl, "PNG", 40, y+10, 515, 250);
  }

  doc.save("informe_filtrado.pdf");
}

// Theme
function loadTheme(){
  const t = localStorage.getItem("mf_theme") || "light";
  if(t==="dark") document.documentElement.classList.add("dark");
  $("#themeToggle").innerHTML = `<i class="fa-solid ${t==='dark'?'fa-sun':'fa-moon'}"></i>`;
}
function toggleTheme(){
  document.documentElement.classList.toggle("dark");
  const isDark = document.documentElement.classList.contains("dark");
  localStorage.setItem("mf_theme", isDark? "dark":"light");
  $("#themeToggle").innerHTML = `<i class="fa-solid ${isDark?'fa-sun':'fa-moon'}"></i>`;
}

// Print
function printPage(){ window.print(); }


// ========== Configuración ==========
let cfgOpen = false;
let cfgUnlocked = false;

function openConfig(){ 
  cfgOpen = true; 
  document.getElementById('configModal').classList.remove('hidden');
  document.getElementById('configLock').classList.toggle('hidden', cfgUnlocked);
  document.getElementById('configPanel').classList.toggle('hidden', !cfgUnlocked);
}

function closeConfig(){ 
  cfgOpen = false; 
  document.getElementById('configModal').classList.add('hidden');
}

function unlockConfig(){
  const pin = (document.getElementById('pinInput').value || '').trim();
  const ok = (pin === '123' || pin === '000');
  const msg = document.getElementById('pinMsg');
  if(!ok){
    msg.style.display = 'block';
    return;
  }
  msg.style.display = 'none';
  cfgUnlocked = true;
  document.getElementById('configLock').classList.add('hidden');
  document.getElementById('configPanel').classList.remove('hidden');
  renderConfigList();
}

function renderConfigList(){
  const data = applyFilter(loadData());
  const list = document.getElementById('cfgList');
  list.innerHTML = '';
  // header
  const head = document.createElement('div');
  head.className = 'row head';
  head.innerHTML = '<div>Local</div><div>Tipo</div><div>Monto (Gs.)</div><div class="col-detalle">Detalle</div><div>Acciones</div>';
  list.appendChild(head);
  data.slice().reverse().forEach(tx=>{
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.id = tx.id;
    row.innerHTML = `
      <input value="${escapeHtml(tx.local)}" class="cfg-local" />
      <select class="cfg-tipo">
        <option value="gasto" ${tx.tipo==='gasto'?'selected':''}>Gasto</option>
        <option value="saldo" ${tx.tipo==='saldo'?'selected':''}>Saldo</option>
      </select>
      <input type="number" min="0" step="1" value="${Number(tx.monto)}" class="cfg-monto" />
      <input value="${escapeHtml(tx.detalle||'')}" class="cfg-detalle col-detalle" />
      <div>
        <button class="btn" data-act="save"><i class="fa-solid fa-floppy-disk"></i></button>
        <button class="btn danger" data-act="del"><i class="fa-solid fa-trash"></i></button>
      </div>
    `;
    list.appendChild(row);
  });

  list.querySelectorAll('button').forEach(b=>{
    b.addEventListener('click', (ev)=>{
      const id = ev.currentTarget.closest('.row').dataset.id;
      const act = ev.currentTarget.dataset.act;
      if(act==='save') saveCfgRow(id);
      if(act==='del') deleteCfgRow(id);
    });
  });
}

function saveCfgRow(id){
  const data = loadData();
  const idx = data.findIndex(x=>x.id===id);
  if(idx<0) return;
  const row = document.querySelector(`.cfg-list .row[data-id="${id}"]`);
  data[idx].local = row.querySelector('.cfg-local').value.trim();
  data[idx].tipo = row.querySelector('.cfg-tipo').value;
  data[idx].monto = Number(row.querySelector('.cfg-monto').value) || 0;
  data[idx].detalle = row.querySelector('.cfg-detalle').value.trim();
  saveData(data);
  render();
}

function deleteCfgRow(id){
  const ok = confirm('¿Eliminar este movimiento?');
  if(!ok) return;
  const data = loadData().filter(x=>x.id!==id);
  saveData(data);
  render();
  renderConfigList();
}

function resetAll(){
  const ok = confirm('Esta acción borrará TODOS los datos. ¿Continuar?');
  if(!ok) return;
  localStorage.removeItem(storeKey);
  render();
  renderConfigList();
}

// Events
document.addEventListener("DOMContentLoaded", ()=>{
  loadTheme();
  render();

  $("#txForm").addEventListener("submit", e=>{
    e.preventDefault();
    const local = $("#local").value.trim();
    const tipo = $("#tipo").value;
    const monto = Number($("#monto").value);
    const detalle = $("#detalle").value.trim();
    if(!local || !monto){ alert("Completá Local y Monto."); return; }
    addTx({ id: crypto.randomUUID(), local, tipo, monto, detalle, fecha: nowISO() });
    e.target.reset();
    render();
  });

  $("#btnHoy").addEventListener("click", ()=>{
    const d = new Date();
    const iso = d.toISOString().slice(0,10);
    $("#desde").value = iso;
    $("#hasta").value = iso;
    render();
  });
  $("#btnFiltrar").addEventListener("click", render);
  $("#btnLimpiar").addEventListener("click", ()=>{
    $("#desde").value = ""; $("#hasta").value = "";
    render();
  });
  $("#btnPdf").addEventListener("click", exportPdf);
  $("#btnPrint").addEventListener("click", printPage);
  $("#btnChartJpg").addEventListener("click", downloadChartJpg);
  $("#themeToggle").addEventListener("click", toggleTheme);
  $("#configBtn").addEventListener("click", openConfig);
  $("#configClose").addEventListener("click", closeConfig);
  $("#pinOk").addEventListener("click", unlockConfig);
  $("#btnResetAll").addEventListener("click", resetAll);

  // Tabs
  $$(".tab").forEach(tab=>{
    tab.addEventListener("click", ()=>{
      $$(".tab").forEach(t=>t.classList.remove("active"));
      tab.classList.add("active");
      render();
    });
  });
});
