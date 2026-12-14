// ⚠️ นำ Web App URL จาก Google Apps Script ของรินมาวางแทนที่ข้อความในเครื่องหมายคำพูดด้านล่างนี้
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyi8BYNjtnb1-hA4plQc8fxcn3Z78Zs--BVn47Kkud8Lzivx3ra3k2Qmq54ZX4C2n0/exec';

let store = { expenses: [], stock: [], orders: [] };

// สลับแท็บ
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn, .tab-panel').forEach(el => el.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// โหลดข้อมูลจาก Google Sheets
async function fetchAllData() {
  const badge = document.getElementById('sync-status');
  badge.textContent = 'กำลังโหลด...';
  try {
    const res = await fetch(SCRIPT_URL);
    store = await res.json();
    renderAll();
    badge.textContent = 'ซิงค์ล่าสุดแล้ว ✓';
  } catch (err) {
    badge.textContent = 'โหมดออฟไลน์ / ยังไม่ใส่ URL';
    console.error(err);
  }
}

// ส่งข้อมูลไปบันทึก/อัปเดต/ลบใน Google Sheets
async function postData(payload) {
  const badge = document.getElementById('sync-status');
  badge.textContent = 'กำลังบันทึก...';
  await fetch(SCRIPT_URL, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  await fetchAllData();
}

// ฟังก์ชันลบรายการ (มีป๊อปอัปถามยืนยันก่อนลบ)
window.deleteItem = (sheetName, id, label) => {
  if (confirm(`ต้องการลบรายการ "${label}" ออกจากชีตใช่ไหม?`)) {
    postData({ sheet: sheetName, action: 'delete', id: id });
  }
};

function renderAll() {
  // 1. คำนวณภาพรวม & แบ่งกำไร
  const totalSales = store.orders.reduce((sum, o) => sum + Number(o.basePrice || 0) + Number(o.addon || 0), 0);
  const totalExp = store.expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const rinPaid = store.expenses.filter(e => e.paidBy === 'ริน').reduce((s, e) => s + Number(e.amount || 0), 0);
  const nongPaid = store.expenses.filter(e => e.paidBy === 'น้อง').reduce((s, e) => s + Number(e.amount || 0), 0);
  const netProfit = totalSales - totalExp;
  const splitEach = netProfit / 2;

  document.getElementById('stat-revenue').textContent = `฿${totalSales.toLocaleString()}`;
  document.getElementById('stat-expense').textContent = `฿${totalExp.toLocaleString()}`;
  document.getElementById('stat-profit').textContent = `฿${netProfit.toLocaleString()}`;

  document.getElementById('partner-summary').innerHTML = `
    • <b>รินสำรองจ่ายทุนไป:</b> ฿${rinPaid.toLocaleString()}<br>
    • <b>น้องสำรองจ่ายทุนไป:</b> ฿${nongPaid.toLocaleString()}<br>
    <hr style="border:0; border-top:1px dashed #79a1c0; margin:8px 0;">
    • <b>กำไรหารสอง (คนละ):</b> ฿${splitEach.toLocaleString()}<br>
    • <b>ยอดรับสุทธิ (ทุนคืน + กำไร):</b><br>
    &nbsp;&nbsp;👉 รินรับ: <b>฿${(rinPaid + splitEach).toLocaleString()}</b> | น้องรับ: <b>฿${(nongPaid + splitEach).toLocaleString()}</b>
  `;

  // 2. แจ้งเตือนของใกล้หมด
  const lowItems = store.stock.filter(s => s.type === 'วัตถุดิบ' && Number(s.qty) <= Number(s.minAlert));
  document.getElementById('low-stock-list').innerHTML = lowItems.length
    ? lowItems.map(i => `<li>${i.name} เหลือแค่ ${i.qty} ชิ้น (ควรสั่งเพิ่ม!)</li>`).join('')
    : '<li style="color:#16a34a;">วัตถุดิบยังเพียงพอทุกรายการ ✓</li>';

  // 3. ตารางบิลต้นทุน (+ ปุ่มลบ)
  document.getElementById('expense-tbody').innerHTML = store.expenses.map(e => `
    <tr>
      <td>${String(e.date).slice(0,10)}</td>
      <td>${e.item}</td>
      <td>฿${e.amount}</td>
      <td>${e.paidBy}</td>
      <td><button class="btn-mini" style="background:#fee2e2; color:#b91c1c; border-color:#b91c1c;" onclick="deleteItem('Expenses', '${e.id}', '${e.item}')">🗑️</button></td>
    </tr>
  `).join('');

  // 4. ตารางสต๊อก & สินค้าสำเร็จรูป (+ ปุ่มลบ)
  document.getElementById('stock-tbody').innerHTML = store.stock.map(s => {
    const actionBtn = s.type === 'สินค้าสำเร็จรูป'
      ? (s.status === 'ส่งแล้ว'
          ? `<span style="color:#16a34a;">ส่งแล้ว (${String(s.completedDate).slice(0,10)})</span>`
          : `<button class="btn-mini" onclick="markStockSent('${s.id}')">ติ๊กส่งลูกค้า</button>`)
      : `<button class="btn-mini" onclick="adjustStock('${s.id}', -1)">-1</button> <button class="btn-mini" onclick="adjustStock('${s.id}', 1)">+1</button>`;
    const delBtn = `<button class="btn-mini" style="background:#fee2e2; color:#b91c1c; border-color:#b91c1c; margin-left:4px;" onclick="deleteItem('Stock', '${s.id}', '${s.name}')">🗑️</button>`;
    return `<tr><td>${s.name}</td><td>${s.type}</td><td><b>${s.qty}</b></td><td>${actionBtn}${delBtn}</td></tr>`;
  }).join('');

  // 5. ตารางออเดอร์ลูกค้า (+ ปุ่มลบ)
  document.getElementById('order-tbody').innerHTML = store.orders.map(o => {
    const net = (Number(o.basePrice) + Number(o.addon)) - Number(o.cost);
    const shipBtn = o.shipStatus === 'จัดส่งแล้ว'
      ? `<span class="btn-mini btn-done">ส่งแล้ว (${String(o.shipDate).slice(0,10)})</span>`
      : `<button class="btn-mini" onclick="markOrderShipped('${o.id}')">รอจัดส่ง (ติ๊กส่ง)</button>`;
    const delBtn = `<button class="btn-mini" style="background:#fee2e2; color:#b91c1c; border-color:#b91c1c; margin-left:4px;" onclick="deleteItem('Orders', '${o.id}', 'ออเดอร์ของ ${o.customer}')">🗑️</button>`;
    return `<tr>
      <td><b>${o.customer}</b></td>
      <td>${o.spec}</td>
      <td>฿${Number(o.basePrice)+Number(o.addon)} <small>(กำไร ฿${net})</small></td>
      <td>${String(o.transferDate).slice(0,10)}</td>
      <td>${shipBtn}${delBtn}</td>
    </tr>`;
  }).join('');
}

// ฟอร์มเพิ่มบิลต้นทุน
document.getElementById('expense-form').addEventListener('submit', e => {
  e.preventDefault();
  postData({
    sheet: 'Expenses', action: 'add',
    data: {
      id: Date.now(),
      date: document.getElementById('exp-date').value,
      item: document.getElementById('exp-item').value,
      amount: document.getElementById('exp-amount').value,
      paidBy: document.getElementById('exp-paidby').value
    }
  });
  e.target.reset();
});

// ฟอร์มเพิ่มสต๊อก
document.getElementById('stock-form').addEventListener('submit', e => {
  e.preventDefault();
  postData({
    sheet: 'Stock', action: 'add',
    data: {
      id: Date.now(),
      name: document.getElementById('stk-name').value,
      type: document.getElementById('stk-type').value,
      qty: document.getElementById('stk-qty').value,
      unitCost: document.getElementById('stk-cost').value,
      minAlert: document.getElementById('stk-min').value,
      status: 'ในคลัง', completedDate: ''
    }
  });
  e.target.reset();
});

// ฟอร์มเพิ่มออเดอร์ลูกค้า
document.getElementById('order-form').addEventListener('submit', e => {
  e.preventDefault();
  const price = Number(document.getElementById('ord-price').value);
  const addon = Number(document.getElementById('ord-addon').value);
  const cost = Number(document.getElementById('ord-cost').value);
  postData({
    sheet: 'Orders', action: 'add',
    data: {
      id: Date.now(),
      orderDate: new Date().toISOString().slice(0,10),
      customer: document.getElementById('ord-customer').value,
      spec: document.getElementById('ord-spec').value,
      basePrice: price, addon: addon, cost: cost,
      netProfit: (price + addon) - cost,
      transferDate: document.getElementById('ord-transfer').value,
      shipStatus: 'รอจัดส่ง', shipDate: ''
    }
  });
  e.target.reset();
});

// อัปเดตสถานะสินค้าสำเร็จรูป & ออเดอร์
window.markStockSent = (id) => {
  const today = new Date().toISOString().slice(0,10);
  postData({ sheet: 'Stock', action: 'update', data: { id, qty: 0, status: 'ส่งแล้ว', completedDate: today } });
};

window.adjustStock = (id, delta) => {
  const item = store.stock.find(s => String(s.id) === String(id));
  if (!item) return;
  postData({ sheet: 'Stock', action: 'update', data: { id, qty: Math.max(0, Number(item.qty) + delta) } });
};

window.markOrderShipped = (id) => {
  const today = new Date().toISOString().slice(0,10);
  postData({ sheet: 'Orders', action: 'update', data: { id, shipStatus: 'จัดส่งแล้ว', shipDate: today } });
};

// เครื่องคิดเลขคำนวณราคาขาย & กำไร
function updatePricingCalc() {
  const c1 = Number(document.getElementById('calc-earphone').value || 0);
  const c2 = Number(document.getElementById('calc-cord').value || 0);
  const c3 = Number(document.getElementById('calc-pack').value || 0);
  const sell = Number(document.getElementById('calc-sell').value || 0);
  const totalCost = c1 + c2 + c3;
  const profit = sell - totalCost;
  const margin = sell > 0 ? ((profit / sell) * 100).toFixed(1) : 0;

  document.getElementById('calc-result').innerHTML = `
    • <b>ต้นทุนรวมต่อเส้น:</b> ฿${totalCost}<br>
    • <b>กำไรสุทธิต่อเส้น:</b> <span style="color:${profit>=0?'#16a34a':'#dc2626'}; font-weight:700;">฿${profit}</span> (Margin ${margin}%)<br>
    • <b>แบ่งกำไรคนละ:</b> <b>฿${(profit / 2).toFixed(2)}</b> / เส้น<br>
    <small style="color:#00345d;">💡 ราคาแนะนำ (กำไร ~50%): ฿${Math.ceil((totalCost * 2) / 10) * 10 - 1}</small>
  `;
}
['calc-earphone', 'calc-cord', 'calc-pack', 'calc-sell'].forEach(id => {
  document.getElementById(id).addEventListener('input', updatePricingCalc);
});

document.getElementById('refresh-btn').addEventListener('click', fetchAllData);
updatePricingCalc();
fetchAllData();