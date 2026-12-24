// assets/api.js - 直接連接 Supabase 的資料存取層（對齊新資料表與新變數）
// 所有資料都經由資料庫函式 (rpc_*) 存取；登入後取得的 token 會隨每次請求送出，由資料庫驗證。
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

// 呼叫資料庫函式；需要登入的函式會自動帶上 token。成功回傳 { success: true, ...函式回傳內容 }
// 統一錯誤格式：reports.js 依 status / code 決定如何處理
class ApiError extends Error {
  constructor(message, status, code) { super(message); this.name = 'ApiError'; this.status = status; this.code = code; }
}

function toApiError(error) {
  const msg = error.message || '';
  if (msg.includes('登入已過期')) return new ApiError('管理者登入已失效，請重新登入。', 401, 'admin_session_expired');
  if (error.code === '42501') return new ApiError(`沒有營運報表查看權限。（代碼 42501：${msg}）`, 403, 'analytics_forbidden');
  if (error.code === '22023') return new ApiError(msg, 400, 'invalid_date_range');
  // 函式不存在（未執行 SQL / schema cache 未刷新）或連不上
  if (error.code === 'PGRST202' || /fetch|network/i.test(msg)) return new ApiError(`管理者驗證尚未接通，請確認 SQL 已執行後重試。（代碼 ${error.code || '連線失敗'}：${msg}）`, 503, 'admin_verification_unavailable');
  return new ApiError(msg || '查詢失敗，請稍後再試。', 500, error.code);
}

// 頁面呼叫入口（原在 common.js）
async function apiRequest(url, options = {}) {
  const [path, query = ''] = url.split('?');
  const params = new URLSearchParams(query);
  const name = path.replace(/^api\//, '');
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  if (name.startsWith('admin/analytics/')) return analyticsRoute(method, name.slice('admin/analytics/'.length), params, body);
  const action = params.get('action');
  const route = API_ROUTES[`${method} ${name}${action ? '?' + action : ''}`];
  if (!route) throw new Error('未知的操作指令');
  return route(body);
}

// api('admin/analytics/overview', { query: { from, to } }) 與 apiRequest 走同一條路
function api(path, { method = 'GET', query, body } = {}) {
  const qs = new URLSearchParams(query || {}).toString();
  return apiRequest('api/' + path + (qs ? '?' + qs : ''), { method, body: body && JSON.stringify(body) });
}

// 關鍵字查詢（最多五組；電話、Email 須完整輸入）
async function searchRoute({ q, scope = 'all', page = 1, from, to }) {
  const { keywords, publicRow } = await import('./analytics/member-model.js');
  const words = keywords(String(q || ''));
  if (!words.length || words.length > 5) throw new ApiError('請輸入 1 到 5 組關鍵字。', 400, 'invalid_query');
  const data = await rpc('rpc_analytics_search', { p_from: from, p_to: to, p_scope: scope, p_words: words, p_page: page });
  return { total: data.total, results: data.results.map(publicRow) };
}

// 單一會員分析
async function memberRoute(id, section, params) {
  const { memberReport } = await import('./analytics/member-model.js');
  const period = { from: params.get('from'), to: params.get('to'), timezone: 'Asia/Taipei' };
  const data = await rpc('rpc_analytics_member', { p_from: period.from, p_to: period.to, p_id: id });
  if (!data.member) throw new ApiError('找不到會員。', 404, 'not_found');
  return memberReport(period, section, data.member, data.docs);
}

// 多會員比較（2～5 人），沿用單一會員的 RPC 逐一取資料
async function compareRoute({ memberIds, from, to, report }) {
  if (!Array.isArray(memberIds) || memberIds.length < 2 || memberIds.length > 5) throw new ApiError('請選擇 2 至 5 名不同會員。', 400, 'invalid_query');
  const { comparisonData } = await import('./analytics/comparison-model.js');
  const subjects = await Promise.all(memberIds.map(async id => {
    const data = await rpc('rpc_analytics_member', { p_from: from, p_to: to, p_id: id });
    if (!data.member) throw new ApiError('部分會員不存在，請重新選取。', 404, 'not_found');
    return { id: String(id), name: data.member.name, rows: data.docs };
  }));
  return comparisonData({ from, to, timezone: 'Asia/Taipei' }, report, subjects);
}

// 匯出 CSV：依目前條件重新查詢，再由 csv.js 產生檔案內容
async function exportRoute(body) {
  const { createCsv } = await import('./analytics/csv.js');
  const { mode, report, memberIds, from, to } = body;
  const query = new URLSearchParams({ from, to });
  const data = mode === 'compare' ? await compareRoute(body)
    : mode === 'member' ? await memberRoute(memberIds[0], report, query)
    : await analyticsRoute('GET', report, query);
  return createCsv(body, data);
}

async function analyticsRoute(method, page, params, body) {
  const { builders } = await import('./analytics/aggregate.js');
  if (!sessionStorage.getItem('bg_token')) throw new ApiError('請先登入管理者後台。', 401, 'admin_auth_required');
  if (method === 'POST' && page === 'search') return searchRoute(body);
  if (method === 'POST' && page === 'compare') return compareRoute(body);
  if (method === 'POST' && page === 'export') return exportRoute(body);
  const member = page.match(/^members\/(\d+)\/(overview|reservations|rentals|activities|sales)$/);
  if (method === 'GET' && member) return memberRoute(member[1], member[2], params);
  if (method !== 'GET' || !Object.hasOwn(builders, page)) throw new ApiError('此功能尚未接上資料庫。', 501, 'not_implemented');
  if (!sessionStorage.getItem('bg_token')) throw new ApiError('請先登入管理者後台。', 401, 'admin_auth_required');
  const { recent, rangeError, timezone } = await import('./analytics/dates.js');
  const period = params.get('from') ? { from: params.get('from'), to: params.get('to') } : recent();
  const invalid = rangeError(period);
  if (invalid) throw new ApiError(invalid, 400, 'invalid_date_range');
  const data = await rpc('rpc_analytics_' + page, { p_from: period.from, p_to: period.to });
  // 依 RPC 回傳的區塊名稱，餵給沿用自 server/analytics 的彙總函式
  const keys = { overviewSql: 'rows', orderCountsSql: 'orders', reservationSql: 'rows', capacitySql: 'capacities',
    denominatorSql: 'counts', rentalSql: 'rows', activitySql: 'rows', salesSql: 'rows', productSql: 'products', inventorySql: 'inventory' };
  return builders[page]({ query: async name => ({ rows: data[keys[name]] }) }, { ...period, timezone });
}

async function rpc(fn, params = {}, withToken = true) {
  const token = sessionStorage.getItem('bg_token') || '';
  const args = withToken ? { p_token: token, ...params } : params;
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    const mapped = toApiError(error);
    if (mapped.status === 401 && typeof logoutAdmin === 'function') logoutAdmin();
    throw mapped;
  }
  return { success: true, ...(data || {}) };
}
async function addWalkinGame(tableNumber, gameName) {
  const token = getAdminToken(); // 依你現有取得 p_token 的函式名稱調整
  const { data, error } = await sb.rpc('rpc_add_walkin_game', {
    p_token: token,
    p_table_number: tableNumber,
    p_game_name: gameName
  });
  if (error) throw new Error(error.message);
  return data;
}

// 路由表：'方法 檔名?action' → 處理函式
const API_ROUTES = {
  // 管理員登入（對齊 admins.admin_id / password_hash）
  'POST members?login': async ({ username, password }) => {
    const res = await rpc(
      'rpc_admin_login',
      { p_admin_id: username, p_password: password },
      false
    );
    if (!res.success || !res.token) {
      throw new Error(res.message || '登入失敗');
    }
    sessionStorage.removeItem('play.reports.admin.v1');
    sessionStorage.setItem('bg_token', res.token);
    if (res.admin) {
      sessionStorage.setItem('bg_admin_user', JSON.stringify(res.admin));
    }
    sessionStorage.setItem('bg_login_ts', String(Date.now()));
    return { success: true, admin: res.admin };
  },

  // 會員管理（members：姓名 / 電話 / 地址 / 郵遞區號 / 性別 / 年齡 / 職業）
  'GET members': () => rpc('rpc_get_members'),
  'POST members?update': (b) => rpc('rpc_update_member', {
    p_member_id: String(b.id),
    p_old_name: b.old_name,
    p_name: b.name,
    p_phone: b.phone,
    p_address: b.address || '',
    p_postal_code: b.postal_code || '',
    p_gender: b.gender || '',
    p_age: b.age === '' || b.age == null ? null : Number(b.age),
    p_occupation: b.occupation || '',
    p_table_number: b.table_id || 'NONE',
    p_game_name: b.game_name || 'NONE'
  }),

  // 媒合 & 預約（store_tables / walkin_sessions / reservations / activities / store_board_games）
  'GET matching': () => rpc('rpc_get_matching'),
  // 座位圖點選入座 → 寫入 walkin_sessions
  'POST matching?walkin': (b) => rpc('rpc_walkin', {
    p_table_number: b.table_id,
    p_customer: b.customer,
    p_party_size: b.people,
    p_check_in_time: b.check_in_time || '',
    p_game_name: b.game_name || '',
    p_member_id: b.member_id ? String(b.member_id) : ''
  }),
  'POST matching?checkin': (b) => rpc('rpc_checkin_reservation', { p_reservation_id: String(b.reservation_id) }),
  'POST matching?leave': (b) => rpc('rpc_leave', {
    p_table_number: b.table_id,
    p_total_amount: b.total_amount === '' || b.total_amount == null ? null : Number(b.total_amount)
  }),
  'POST matching?edit_reservation': (b) => rpc('rpc_edit_reservation', {
    p_reservation_id: String(b.reservation_id),
    p_new_table_number: b.new_table_id,
    p_customer: b.customer,
    p_party_size: b.people,
    p_date: b.date,
    p_start: b.start,
    p_end: b.end
  }),
  'POST matching?cancel_reservation': (b) => rpc('rpc_cancel_reservation', { p_reservation_id: String(b.id) }),
  'POST matching?save_match': (b) => rpc('rpc_save_match', {
    p_activity_id: String(b.id || ''),
    p_title: b.title,
    p_host: b.host,
    p_current_participants: b.current,
    p_max_participants: b.max,
    p_date: b.date || '',
    p_slot: b.slot || '',
    p_force: !!b.force_form
  }),
  'POST matching?delete_match': (b) => rpc('rpc_delete_match', { p_activity_id: String(b.id) }),
  'POST matching?create_rental': (b) => rpc('rpc_create_rental', {
    p_game_name: b.game_name,
    p_borrower_name: b.borrower,
    p_rental_location: b.location || '店內'
  }),
  'POST matching?return_rental': (b) => rpc('rpc_return_rental', { p_store_game_id: String(b.id) }),

  // 進銷存：商品庫存（products）與店內資產（store_board_games）分開
  'GET inventory': () => rpc('rpc_get_inventory'),
  'POST inventory': (b) => rpc('rpc_inventory_move', {
    p_action: b.action,
    p_product_id: String(b.product_id),
    p_quantity: b.qty,
    p_unit_cost: b.unit_cost == null || b.unit_cost === '' ? null : Number(b.unit_cost),
    p_unit_price: b.unit_price == null || b.unit_price === '' ? null : Number(b.unit_price),
    p_supplier: b.supplier || '',
    p_note: b.note || '',
    p_payment_method: b.payment || 'cash'
  }),
  'POST inventory?asset': (b) => rpc('rpc_asset_move', {
    p_action: b.action,
    p_game_id: String(b.game_id),
    p_quantity: b.qty,
    p_unit_cost: b.unit_cost == null || b.unit_cost === '' ? null : Number(b.unit_cost),
    p_note: b.note || ''
  }),
  'POST matching?add_walkin_game': (b) => rpc('rpc_add_walkin_game', {
    p_table_number: b.table_id,
    p_game_name: b.game_name
  })
  
};
