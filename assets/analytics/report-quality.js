// 全店警示沿用 API 口徑。個人頁的 warnings 涵蓋多種業務，只列當頁能確認的問題。
export function qualityMessages(page,{summary:s,member,records=[],warnings=[]}){
    if(!member)return warnings.map(w=>w.message);
    const issues=[];
    const note=(n,text)=>{if(n)issues.push(n+" "+text);};
    const valid=records.filter(r=>["confirmed","completed"].includes(r.status));
    if(page==="reservations"){
        note(valid.filter(r=>r.people==null).length,"筆有效預約缺少人數，總人次及平均人數暫缺。");
        note(valid.filter(r=>r.cents==null).length,"筆有效預約缺少金額，期間預約記錄金額暫缺。");
    }
    if(page==="rentals")note(valid.filter(r=>r.cents==null).length,"套租借缺少歷史費用，期間租借記錄費用暫缺。");
    if(page==="sales"){
        const orders=records.filter(r=>r.status!=="cancelled");
        const items=orders.flatMap(r=>r.items);
        note(orders.filter(r=>!r.items.length).length,"筆交易缺少商品明細。");
        note(items.filter(i=>i.units==null).length,"筆明細缺少商品數量。");
        note(items.filter(i=>i.price==null).length,"筆明細缺少歷史成交單價，相關小計暫缺。");
        if(issues.length)issues.push("交易仍納入統計，商品件數及排行榜僅計算已知數量。");
        note(orders.filter(r=>r.cents==null).length,"筆交易缺少主表金額，期間交易記錄金額暫缺。");
    }
    if(page==="overview"){
        if(s.transactionAmount==null)issues.push("交易記錄金額不完整，平均交易金額暫缺。");
        if(warnings.some(w=>w.message.includes("明細")))issues.push("部分交易資料缺漏，商品偏好只依已知數量顯示。");
    }
    return issues;
}

// 僅在明細足以證明「沒有任何已知數量」時顯示缺值，保留原始報表供其他統計使用。
export function displayReport(page,data){
    if(page!=="sales" || !data.member)return data;
    const orders=data.records.filter(r=>r.status!=="cancelled");
    const knownDays=new Set(orders.filter(r=>r.items.some(i=>i.units!=null)).map(r=>r.day));
    if(!orders.length)return data;
    return {...data,
        summary:knownDays.size?data.summary:{...data.summary,itemCount:null},
        daily:data.daily.map(day=>day.orderCount && !knownDays.has(day.date)?{...day,itemCount:null}:day)};
}
