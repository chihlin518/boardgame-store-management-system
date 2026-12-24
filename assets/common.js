// assets/common.js - 共用導覽、登入檢查、時間與 API 呼叫入口
const RENTAL_LOAN_DAYS = 7;
const RENTAL_LOAN_MS = RENTAL_LOAN_DAYS * 24 * 60 * 60 * 1000;

function requireAuth() {
  const adminJson = sessionStorage.getItem('bg_admin_user');
  if (!adminJson || !sessionStorage.getItem('bg_token')) {
    window.location.href = 'login.html';
    return null;
  }
  return JSON.parse(adminJson);
}

async function logoutAdmin() {
  const token = sessionStorage.getItem('bg_token');
  sessionStorage.removeItem('bg_admin_user');
  sessionStorage.removeItem('bg_login_ts');
  sessionStorage.removeItem('bg_token');
  sessionStorage.removeItem('play.reports.admin.v1');
  try { await sb.rpc('rpc_logout', { p_token: token || '' }); } catch (e) { /* 離線時忽略，憑證 12 小時後自動失效 */ }
  window.location.href = 'login.html';
}

function renderNavbar(activeKey) {
  const header = document.getElementById('app-navbar');
  if (!header) return;

  const navItems = [
    { key: 'home', label: '總覽首頁', href: 'index.html' },
    { key: 'members', label: '會員管理', href: 'members.html' },
    { key: 'matching', label: '媒合 & 預約', href: 'matching.html' },
    { key: 'inventory', label: '進銷存', href: 'inventory.html' },
    { key: 'reports', label: '營運報表', href: 'reports.html' }
  ];

  const linksHtml = navItems.map(item =>
    `<a class="nav-link ${item.key === activeKey ? 'active' : ''}" href="${item.href}">${item.label}</a>`
  ).join('');

  header.innerHTML = `
    <a class="navbar-brand" href="index.html">🎲 桌遊店管理員後台</a>
    <nav class="navbar-nav">
      ${linksHtml}
      <button type="button" class="nav-link" style="color:#fca5a5;" onclick="logoutAdmin()">登出</button>
    </nav>
  `;
}

function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateTimeMinute(dateObj) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function parseRentalMeta(dueTimeStr, createdAtStr) {
  const loginTs = Number(sessionStorage.getItem('bg_login_ts')) || Date.now();
  const fallbackBorrowMs = createdAtStr && !Number.isNaN(new Date(createdAtStr).getTime())
    ? new Date(createdAtStr).getTime()
    : loginTs;

  if (dueTimeStr && typeof dueTimeStr === 'string') {
    const pairMatch = dueTimeStr.match(/借出\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s*\/\s*到期\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/);
    if (pairMatch) {
      const bMs = new Date(pairMatch[1].replace(' ', 'T')).getTime();
      const dMs = new Date(pairMatch[2].replace(' ', 'T')).getTime();
      if (!Number.isNaN(bMs) && !Number.isNaN(dMs)) {
        return { borrowedAtMs: bMs, dueAtMs: dMs };
      }
    }
    const singleMatch = dueTimeStr.match(/(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
    if (singleMatch) {
      const dMs = new Date(`${singleMatch[1]}T${singleMatch[2]}`).getTime();
      if (!Number.isNaN(dMs)) {
        return { borrowedAtMs: dMs - RENTAL_LOAN_MS, dueAtMs: dMs };
      }
    }
  }
  return { borrowedAtMs: fallbackBorrowMs, dueAtMs: fallbackBorrowMs + RENTAL_LOAN_MS };
}

function isRentalOverdue(borrowedAtMs, dueAtMs, dbFlag = false) {
  const nowMs = Date.now();
  const elapsedDays = (nowMs - borrowedAtMs) / (24 * 60 * 60 * 1000);
  return Boolean(dbFlag) || elapsedDays > RENTAL_LOAN_DAYS || nowMs > dueAtMs;
}


// ---------- 共用工具 ----------
// 跳脫 HTML，所有來自資料庫的文字（姓名、備註等）顯示前都要經過這個，避免 XSS
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function money(n) {
  const v = Number(n) || 0;
  return 'NT$ ' + v.toLocaleString('zh-TW', { maximumFractionDigits: 0 });
}

function hm(iso) {
  if (!iso) return '--:--';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '--:--' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function minutesSince(iso) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
}

function durationText(mins) {
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h} 小時 ${m} 分` : `${m} 分`;
}

// 計費規則（與資料庫 bg_calc_table_fee 相同：30 分鐘進位、最低 1 小時）
function estimateTableFee(hourlyRate, mins) {
  return Math.round(Number(hourlyRate || 0) * Math.max(2, Math.ceil(mins / 30)) / 2);
}
