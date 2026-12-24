// assets/supabase-config.js - Supabase 連線設定
// 這裡只能放「Project URL」與「anon / publishable key」（設計上本來就是公開的）。
// 資料表已被資料庫鎖定，沒有登入 token 的人只能呼叫 rpc_login，其他什麼都讀不到。
// 絕對不要放 service_role / secret key，也不要放資料庫密碼。
// 取得位置：Supabase 後台 → Project Settings → API 
const SUPABASE_URL = 'https://xgttjyeffpofvwqwplyp.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_nYbBX4Zq_fdoRzIttmWAJw_Za_yty2y';
