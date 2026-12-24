import { projectUrl, publishableKey } from "./supabase-config.js";

// 記住我使用跨分頁儲存；一般登入只在目前分頁保留。
const preference = "play-remember-member";
export function setRememberMember(remember) {
    if (remember) localStorage.setItem(preference, "yes");
    else localStorage.removeItem(preference);
}

const storage = {
    getItem(key) {
        return sessionStorage.getItem(key) ?? localStorage.getItem(key);
    },
    setItem(key, value) {
        const target = localStorage.getItem(preference) ? localStorage : sessionStorage;
        target.setItem(key, value);
        (target === localStorage ? sessionStorage : localStorage).removeItem(key);
    },
    removeItem(key) {
        sessionStorage.removeItem(key);
        localStorage.removeItem(key);
    }
};

export const supabase = window.supabase.createClient(projectUrl, publishableKey, {
    auth: {
        storage,
        // 驗證信與重設密碼各自處理回傳的權杖，不自動登入或覆蓋現有帳號。
        detectSessionInUrl: !document.querySelector("#reset-form, #login-form, #verify-email")
    }
});

export function createRecoveryClient() {
    return window.supabase.createClient(projectUrl, publishableKey, {
        auth: {
            storageKey: "play-password-recovery",
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    });
}

const memberColumns = "member_id, name, email, phone, address, postal_code, avatar_id";

export async function getCurrentMember() {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!session) return null;

    const { data, error: profileError } = await supabase.from("members")
        .select(memberColumns)
        .eq("auth_user_id", session.user.id)
        .single();
    if (profileError) throw profileError;
    return data;
}

export async function updateCurrentMember(memberId, fields) {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!session) throw new Error("登入已失效");

    const { data, error: updateError } = await supabase.from("members")
        .update({
            name: fields.nickname.value.trim(),
            avatar_id: Number(fields.avatar.value),
            phone: fields.phone.value.trim() || null,
            postal_code: fields.postal_code.value.trim() || null,
            address: fields.address.value.trim() || null
        })
        .eq("auth_user_id", session.user.id)
        .eq("member_id", memberId)
        .select(memberColumns)
        .single();
    if (updateError) throw updateError;
    return data;
}
