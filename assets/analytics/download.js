function saveCsv({filename,csv}){
    if(!filename?.endsWith(".csv")||!csv?.startsWith("\uFEFF"))throw Error("檔案格式錯誤");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");
    try{
        link.href=url;
        link.download=filename;
        document.body.append(link);
        link.click();
    }finally{
        link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
}

// 每次換報表先作廢舊工作，即使相同會員、日期再次被選到也不能下載舊回應。
export function mountExport(button,status,request,save=saveCsv,onExpired=()=>{}){
    let selection=null,revision=0;
    let cooldown;
    function message(text,error=false){
        status.textContent=text;
        status.dataset.error=String(error);
    }
    function reset(text=""){
        clearTimeout(cooldown);
        cooldown=undefined;
        revision++;
        selection=null;
        button.disabled=true;
        button.textContent="↓ 匯出 CSV";
        message(text);
    }
    function ready(query,model){
        reset();
        if(!request)return;
        selection={query,model};
        button.disabled=false;
        if(query.mode==="member"&&!model.last)message("期間內無業務紀錄，仍可匯出統計。");
        else if(query.mode==="compare"&&model.members.every(m=>model.keys.slice(0,4)
            .every(k=>m.summary[k]==null||Number(m.summary[k])===0)))
            message("主要指標無非零數值，缺值會留白，仍可匯出比較。");
        else if(query.mode==="store"&&Object.values(model.summary).every(v=>v===0||v==="0.00"||v==null))
            message("期間主要指標無非零數值，仍可匯出統計。");
    }
    async function run(){
        if(!selection||button.disabled)return;
        const version=revision;
        button.disabled=true;
        button.textContent="匯出中…";
        message("正在準備 CSV…");
        try{
            const file=await request(selection.query,selection.model);
            if(version!==revision)return;
            save(file);
            cooldown=setTimeout(()=>{
                cooldown=undefined;
                if(version===revision)button.disabled=false;
            },650);
            message("已送出下載："+file.filename);
        }catch(error){
            if(version!==revision)return;
            if(error.status===401||error.code==="admin_verification_unavailable"||
                (error.status===403&&error.code!=="export_forbidden")){
                onExpired();
                reset("管理者授權失效或尚未接通，請重新確認登入狀態。");
                return;
            }
            message(error.status===403?"沒有報表匯出權限。":"匯出失敗，請重新查詢或再試一次。",true);
        }finally{
            if(version===revision){
                if(!cooldown)button.disabled=false;
                button.textContent="↓ 匯出 CSV";
            }
        }
    }
    button.onclick=run;
    reset();
    return {reset,ready};
}
