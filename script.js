/* ==========================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : โหลดสินค้า + กรอง mood + ปุ่มสั่งซื้อ
   - order.html   : เติมฟอร์มจาก URL + ส่งออเดอร์ไป Apps Script
   - admin.html   : ดึง CSV จาก Google Sheets มาแสดงเป็นตาราง
   แต่ละส่วนทำงานเฉพาะเมื่อพบ element ของหน้านั้นๆ
   ========================================================== */

(function () {
  'use strict';

  /* ---------- ค่าคงที่ ---------- */
  var APPS_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbxV_kme-vVDGmTcgIDsoNvKbF6YXEgdn2ptaOG2SU5nTS-UJADheiWVeC_qSMzNsEfajA/exec';

  var SHEET_CSV_URL =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTZvz1ukXzwlOWTztc97Oe7p3M14Q_zPjYbtTpLXbd_tTSHGy9igtuV_CPQs7IdI6nF3DJdnEsA_rBh/pub?gid=0&single=true&output=csv';

  var MOODS = [
    { key: 'all', label: 'ทั้งหมด' },
    { key: 'fresh', label: 'Fresh' },
    { key: 'sweet', label: 'Sweet' },
    { key: 'confident', label: 'Confident' },
    { key: 'romance', label: 'Romance' }
  ];

  var TYPE_LABEL = { spray: 'สเปรย์', rollon: 'โรลออน' };

  /* ---------- ตัวช่วย ---------- */
  function $(selector) {
    return document.querySelector(selector);
  }

  function formatPrice(value) {
    var n = Number(value);
    return isNaN(n) ? String(value) : n.toLocaleString('th-TH');
  }

  function moodLabel(key) {
    for (var i = 0; i < MOODS.length; i++) {
      if (MOODS[i].key === key) return MOODS[i].label;
    }
    return key;
  }

  /* สร้าง element พร้อม class และข้อความ (ใช้ textContent ปลอดภัยต่อ XSS) */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  /* ==========================================================
     1) หน้า product.html
     ========================================================== */
  function initProductPage() {
    var filterBar = $('#filter-bar');
    var list = $('#product-list');
    if (!filterBar || !list) return;

    var products = [];
    var validMoods = MOODS.map(function (m) { return m.key; });

    // mood เริ่มต้นจาก ?mood=xxx (ถ้าไม่ถูกต้องให้เป็น all)
    var params = new URLSearchParams(window.location.search);
    var initial = (params.get('mood') || 'all').toLowerCase();
    var activeMood = validMoods.indexOf(initial) !== -1 ? initial : 'all';

    function renderFilters() {
      filterBar.innerHTML = '';
      MOODS.forEach(function (m) {
        var btn = el('button', 'filter');
        btn.type = 'button';
        btn.dataset.mood = m.key;

        if (m.key !== 'all') {
          // จุดเล็กสี mood ตามธีม
          var dot = el('span', 'mood-dot');
          dot.setAttribute('aria-hidden', 'true');
          btn.setAttribute('data-mood', m.key);
          btn.appendChild(dot);
        }
        btn.appendChild(document.createTextNode(m.label));

        var isActive = m.key === activeMood;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));

        btn.addEventListener('click', function () {
          activeMood = m.key;
          syncUrl();
          renderFilters();
          renderProducts();
        });

        filterBar.appendChild(btn);
      });
    }

    // อัปเดต ?mood= บน URL โดยไม่โหลดหน้าใหม่ (แชร์ลิงก์ได้)
    function syncUrl() {
      if (!window.history || !window.history.replaceState) return;
      var url = new URL(window.location.href);
      if (activeMood === 'all') {
        url.searchParams.delete('mood');
      } else {
        url.searchParams.set('mood', activeMood);
      }
      window.history.replaceState(null, '', url.toString());
    }

    function buildCard(p) {
      var card = el('article', 'product-card');
      card.setAttribute('data-mood', p.mood);

      // รูป
      var media = el('div', 'product-card__media');
      var img = document.createElement('img');
      img.src = p.image;
      img.alt = p.name;
      img.loading = 'lazy';
      media.appendChild(img);

      // เนื้อหา
      var body = el('div', 'product-card__body');

      var moodRow = el('div', 'product-card__mood');
      moodRow.appendChild(el('span', 'mood-dot'));
      moodRow.appendChild(document.createTextNode(moodLabel(p.mood)));

      var name = el('h3', 'product-card__name', p.name);

      // ไซส์ (โรลออนที่ไม่มีไซส์ จะแสดงเฉพาะประเภท)
      var metaParts = [TYPE_LABEL[p.type] || p.type];
      if (p.size) metaParts.push(p.size);
      var meta = el('p', 'product-card__meta', metaParts.join(' • '));

      // ท้ายการ์ด: ราคา + ปุ่มสั่งซื้อ
      var foot = el('div', 'product-card__foot');
      var price = el('span', 'price', formatPrice(p.price));
      price.appendChild(el('small', null, 'บาท'));

      var order = el('a', 'btn btn--small', 'สั่งซื้อ');
      order.href =
        'order.html?item=' + encodeURIComponent(p.name) +
        '&price=' + encodeURIComponent(p.price);

      foot.appendChild(price);
      foot.appendChild(order);

      body.appendChild(moodRow);
      body.appendChild(name);
      body.appendChild(meta);
      body.appendChild(foot);

      card.appendChild(media);
      card.appendChild(body);
      return card;
    }

    function renderProducts() {
      list.innerHTML = '';

      var shown = products.filter(function (p) {
        return activeMood === 'all' || p.mood === activeMood;
      });

      if (shown.length === 0) {
        list.appendChild(el('p', null, 'ยังไม่มีสินค้าในหมวดนี้'));
        return;
      }

      shown.forEach(function (p) {
        list.appendChild(buildCard(p));
      });
    }

    renderFilters();

    fetch('products.json')
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        products = Array.isArray(data) ? data : [];
        renderProducts();
      })
      .catch(function (error) {
        console.error(error);
        list.innerHTML = '';
        list.appendChild(
          el('p', null, 'โหลดข้อมูลสินค้าไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง')
        );
      });
  }

  /* ==========================================================
     2) หน้า order.html
     ========================================================== */
  function initOrderPage() {
    var form = $('#orderForm');
    if (!form) return;

    var customerName = $('#customerName');
    var contact = $('#contact');
    var items = $('#items');
    var total = $('#total');
    var note = $('#note');

    // เติมค่าจาก URL ทันทีที่โหลดหน้า: items และ total (ต้องเติมทั้งคู่)
    var params = new URLSearchParams(window.location.search);
    var itemParam = params.get('item');
    var priceParam = params.get('price');

    if (items && itemParam !== null) items.value = itemParam;
    if (total && priceParam !== null) total.value = priceParam;

    var submitBtn = form.querySelector('[type="submit"]');
    var sending = false;

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (sending) return;

      if (typeof form.reportValidity === 'function' && !form.reportValidity()) {
        return;
      }

      var payload = {
        customerName: customerName ? customerName.value.trim() : '',
        contact: contact ? contact.value.trim() : '',
        items: items ? items.value.trim() : '',
        total: total ? total.value.trim() : '',
        note: note ? note.value.trim() : ''
      };

      sending = true;
      if (submitBtn) submitBtn.disabled = true;

      fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify(payload)
      })
        .then(() => { window.location.href = 'thankyou.html'; })
        .catch(error => {
          console.error(error);
          alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
          sending = false;
          if (submitBtn) submitBtn.disabled = false;
        });
    });
  }

  /* ==========================================================
     3) หน้า admin.html
     ========================================================== */

  /* parse CSV เอง: รองรับ "ข้อความในเครื่องหมายคำพูด", คอมมาและขึ้นบรรทัดใหม่
     ภายในช่อง, "" แทน " และ BOM / CRLF */
  function parseCSV(text) {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;

    for (var i = 0; i < text.length; i++) {
      var ch = text[i];

      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }

    // แถวสุดท้าย (กรณีไฟล์ไม่ลงท้ายด้วยขึ้นบรรทัดใหม่)
    if (field !== '' || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    // ตัดแถวว่างทิ้ง
    return rows.filter(function (r) {
      return r.some(function (cell) { return cell.trim() !== ''; });
    });
  }

  /* แปลงวันเวลาจากชีตเป็น timestamp: รองรับ ISO และ d/m/yyyy [HH:mm[:ss]]
     ถ้าอ่านไม่ได้ คืน null */
  function parseTimestamp(str) {
    var s = (str || '').trim();
    if (!s) return null;

    var m = s.match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
    );
    if (m) {
      var year = parseInt(m[3], 10);
      if (year > 2400) year -= 543; // ปี พ.ศ. -> ค.ศ.
      var d = new Date(
        year,
        parseInt(m[2], 10) - 1,
        parseInt(m[1], 10),
        parseInt(m[4] || '0', 10),
        parseInt(m[5] || '0', 10),
        parseInt(m[6] || '0', 10)
      );
      return isNaN(d.getTime()) ? null : d.getTime();
    }

    var t = Date.parse(s);
    return isNaN(t) ? null : t;
  }

  function initAdminPage() {
    var tbody = $('#ordersTable tbody');
    if (!tbody) return;

    var COLS = 6;

    function showMessage(text) {
      tbody.innerHTML = '';
      var tr = document.createElement('tr');
      var td = el('td', null, text);
      td.colSpan = COLS;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }

    showMessage('กำลังโหลดข้อมูล...');

    fetch(SHEET_CSV_URL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        var rows = parseCSV(text);
        rows.shift(); // แถวแรกคือหัวคอลัมน์

        if (rows.length === 0) {
          showMessage('ยังไม่มีรายการสั่งซื้อ');
          return;
        }

        // เรียงล่าสุดขึ้นก่อน: ถ้าอ่านวันเวลาได้ทุกแถวเรียงตามเวลา
        // ถ้าอ่านไม่ได้ ให้กลับลำดับแถว (ชีตเพิ่มรายการใหม่ไว้ท้ายสุด)
        var stamps = rows.map(function (r) { return parseTimestamp(r[0]); });
        var allValid = stamps.every(function (t) { return t !== null; });

        var indexed = rows.map(function (r, i) {
          return { row: r, time: stamps[i], index: i };
        });

        if (allValid) {
          indexed.sort(function (a, b) {
            return b.time - a.time || b.index - a.index;
          });
        } else {
          indexed.reverse();
        }

        tbody.innerHTML = '';
        indexed.forEach(function (entry) {
          var r = entry.row;
          var tr = document.createElement('tr');

          // วันเวลา, ชื่อลูกค้า, เบอร์โทร/Line, รายการสินค้า, จำนวนเงินรวม, หมายเหตุ
          for (var c = 0; c < COLS; c++) {
            var value = (r[c] || '').trim();
            var td = document.createElement('td');
            if (c === 4 && value !== '' && !isNaN(Number(value))) {
              td.textContent = formatPrice(value);
            } else {
              td.textContent = value;
            }
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        });
      })
      .catch(function (error) {
        console.error(error);
        showMessage('โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง');
      });
  }

  /* ---------- เริ่มทำงาน ---------- */
  function init() {
    initProductPage();
    initOrderPage();
    initAdminPage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
