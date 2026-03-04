import { useState, useEffect } from "react";

const DEFAULT_BUDGET = {
  necessities: [
    { id: "gas",   name: "Gas",             amount: 240 },
    { id: "groc",  name: "Groceries",        amount: 400 },
    { id: "util",  name: "Utilities",         amount: 80  },
    { id: "cat",   name: "Cat Food/Litter",   amount: 200 },
  ],
  fun: [
    { id: "outings", name: "Outings/Coffee", amount: 200 },
  ],
  girlfriend: [
    { id: "gf", name: "Girlfriend", amount: 120 },
  ],
  savings: [
    { id: "savings", name: "Savings", amount: 600 },
  ],
};

const SECTIONS = {
  necessities: { label: "Necessities",   color: "#2563eb" },
  fun:         { label: "Fun / Outings", color: "#7c3aed" },
  girlfriend:  { label: "Girlfriend",    color: "#db2777" },
  savings:     { label: "Savings",       color: "#059669" },
};

const fmt  = (n) => `$${Math.abs(n).toFixed(2)}`;
const fmtS = (n) => n >= 0 ? `$${n.toFixed(2)}` : `-$${Math.abs(n).toFixed(2)}`;
const getMonthKey   = (y, m) => `${y}-${String(m+1).padStart(2,'0')}`;
const getMonthLabel = (y, m) => new Date(y, m, 1).toLocaleString('default',{month:'long',year:'numeric'});
const splitWeekly   = (amount) => {
  const base = Math.floor((amount / 4) * 100) / 100;
  const rem  = Math.round((amount - base * 4) * 100) / 100;
  return [base, base, base, base + rem];
};
const getWeekLabels = (year, month) => {
  const mo = new Date(year, month, 1).toLocaleString('default', { month: 'short' });
  return [`${mo} 1–7`, `${mo} 8–14`, `${mo} 15–21`, `${mo} 22+`];
};
const load    = (key, fallback) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const persist = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} };

export default function App() {
  const now = new Date();
  const [year,  setYear]  = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [view,  setView]  = useState("weekly");
  const [activeWeek, setActiveWeek] = useState(0);
  const [saving, setSaving] = useState(false);

  // modal state
  const [modal, setModal] = useState(null); // { catId, weekIdx }
  const [addInput, setAddInput] = useState("");
  const [editMode, setEditMode] = useState(false); // false=add, true=rewrite
  const [editInput, setEditInput] = useState("");

  const [budget,    setBudget]    = useState(() => load("budget_default",   DEFAULT_BUDGET));
  const [overrides, setOverrides] = useState(() => load("budget_overrides", {}));
  const [spends,    setSpends]    = useState(() => load("budget_spends2",   {})); // catId → { weekIdx: [transactions] }
  const [rollovers, setRollovers] = useState(() => load("budget_rollovers", {}));

  const mk = getMonthKey(year, month);
  const weekLabels = getWeekLabels(year, month);
  const allCats = Object.entries(budget).flatMap(([sec, cats]) => cats.map(c => ({ ...c, section: sec })));

  // ── Rollovers ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const prevDate = new Date(year, month - 1, 1);
    const pmk = getMonthKey(prevDate.getFullYear(), prevDate.getMonth());
    const newRollovers = {};
    allCats.forEach(cat => {
      const prevBudget = splitWeekly(cat.amount).reduce((a,b)=>a+b, 0);
      const prevSpent  = [0,1,2,3].reduce((a,i) => a + getTxTotal(pmk, cat.id, i), 0);
      const leftover   = prevBudget - prevSpent;
      if (leftover !== 0) newRollovers[cat.id] = leftover;
    });
    const updated = { ...rollovers, [mk]: newRollovers };
    setRollovers(updated);
    persist("budget_rollovers", updated);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mk]);

  // ── Transaction helpers ───────────────────────────────────────────────────
  // spends structure: { [mk]: { [catId]: { [weekIdx]: number[] } } }
  const getTxList  = (monthKey, catId, weekIdx) => spends[monthKey]?.[catId]?.[weekIdx] ?? [];
  const getTxTotal = (monthKey, catId, weekIdx) => getTxList(monthKey, catId, weekIdx).reduce((a,b)=>a+b, 0);

  const saveSpends = (ns) => { setSpends(ns); persist("budget_spends2", ns); setSaving(true); setTimeout(()=>setSaving(false), 700); };

  const addTransaction = (catId, weekIdx, amount) => {
    const cur = getTxList(mk, catId, weekIdx);
    const ns = { ...spends, [mk]: { ...spends[mk], [catId]: { ...(spends[mk]?.[catId]??{}), [weekIdx]: [...cur, amount] } } };
    saveSpends(ns);
  };

  const rewriteTotal = (catId, weekIdx, newTotal) => {
    // replace all transactions with a single value
    const ns = { ...spends, [mk]: { ...spends[mk], [catId]: { ...(spends[mk]?.[catId]??{}), [weekIdx]: [newTotal] } } };
    saveSpends(ns);
  };

  const deleteLastTx = (catId, weekIdx) => {
    const cur = getTxList(mk, catId, weekIdx);
    if (cur.length === 0) return;
    const ns = { ...spends, [mk]: { ...spends[mk], [catId]: { ...(spends[mk]?.[catId]??{}), [weekIdx]: cur.slice(0,-1) } } };
    saveSpends(ns);
  };

  const clearAll = (catId, weekIdx) => {
    const ns = { ...spends, [mk]: { ...spends[mk], [catId]: { ...(spends[mk]?.[catId]??{}), [weekIdx]: [] } } };
    saveSpends(ns);
  };

  // ── Budget helpers ────────────────────────────────────────────────────────
  const getWeekBudget = (catId, weekIdx) => {
    const ov = overrides[mk]?.[catId];
    if (ov) return ov[weekIdx] ?? 0;
    const cat = allCats.find(c => c.id === catId);
    if (!cat) return 0;
    const rollover = rollovers[mk]?.[catId] ?? 0;
    return splitWeekly(cat.amount + rollover)[weekIdx] ?? 0;
  };
  const getMonthBudget = (catId) => [0,1,2,3].reduce((a,i) => a + getWeekBudget(catId,i), 0);
  const getWeekSpent   = (catId) => [0,1,2,3].reduce((a,i) => a + getTxTotal(mk,catId,i), 0);

  const getSectionTotal = (secId, weekIdx) => {
    const cats = budget[secId] ?? [];
    return {
      budget: cats.reduce((a,c) => a + getWeekBudget(c.id, weekIdx), 0),
      spent:  cats.reduce((a,c) => a + getTxTotal(mk, c.id, weekIdx), 0),
    };
  };
  const getGrandWeek = (weekIdx) => ({
    budget: allCats.reduce((a,c) => a + getWeekBudget(c.id, weekIdx), 0),
    spent:  allCats.reduce((a,c) => a + getTxTotal(mk, c.id, weekIdx), 0),
  });
  const getGrandMonth = () => ({
    budget: allCats.reduce((a,c) => a + getMonthBudget(c.id), 0),
    spent:  allCats.reduce((a,c) => a + getWeekSpent(c.id), 0),
  });

  const updateBudgetAmount = (secId, catId, val) => {
    const nb = { ...budget, [secId]: budget[secId].map(c => c.id===catId ? {...c,amount:parseFloat(val)||0} : c) };
    setBudget(nb); persist("budget_default", nb);
  };
  const updateCatName = (secId, catId, val) => {
    const nb = { ...budget, [secId]: budget[secId].map(c => c.id===catId ? {...c,name:val} : c) };
    setBudget(nb); persist("budget_default", nb);
  };

  const gw = getGrandWeek(activeWeek);
  const gm = getGrandMonth();

  // ── Modal helpers ─────────────────────────────────────────────────────────
  const openModal = (catId, weekIdx) => {
    setModal({ catId, weekIdx });
    setAddInput(""); setEditInput(""); setEditMode(false);
  };
  const closeModal = () => { setModal(null); setAddInput(""); setEditInput(""); setEditMode(false); };

  const handleAdd = () => {
    const val = parseFloat(addInput);
    if (!val || val <= 0) return;
    addTransaction(modal.catId, modal.weekIdx, val);
    setAddInput("");
  };

  const handleRewrite = () => {
    const val = parseFloat(editInput);
    if (isNaN(val) || val < 0) return;
    rewriteTotal(modal.catId, modal.weekIdx, val);
    setEditInput(""); setEditMode(false);
  };

  const S = {
    app: { minHeight:"100vh", background:"#0f0f13", fontFamily:"'DM Sans',sans-serif", color:"#f0f0f0", paddingBottom:80 },
    card: { background:"#1a1a22", borderRadius:12 },
    pill: (pos) => ({ fontSize:11, fontFamily:"'DM Mono',monospace", fontWeight:500, color:pos>=0?"#34d399":"#f87171", background:pos>=0?"rgba(52,211,153,0.1)":"rgba(248,113,113,0.1)", padding:"2px 8px", borderRadius:10 }),
  };

  const modalCat  = modal ? allCats.find(c => c.id === modal.catId) : null;
  const modalTotal = modal ? getTxTotal(mk, modal.catId, modal.weekIdx) : 0;
  const modalTxs   = modal ? getTxList(mk, modal.catId, modal.weekIdx) : [];
  const modalBudget = modal ? getWeekBudget(modal.catId, modal.weekIdx) : 0;

  return (
    <div style={S.app}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        .tab{background:none;border:none;cursor:pointer;font-family:'DM Sans',sans-serif;font-size:13px;font-weight:500;padding:7px 16px;border-radius:20px;transition:all 0.2s;color:#888}
        .tab.on{background:#fff;color:#0f0f13}
        .wtab{background:none;border:1px solid #2a2a35;cursor:pointer;font-family:'DM Sans',sans-serif;font-size:11px;font-weight:500;padding:5px 12px;border-radius:20px;transition:all 0.2s;color:#555;white-space:nowrap}
        .wtab.on{border-color:#fff;color:#fff;background:rgba(255,255,255,0.06)}
        .vtab{background:none;border:none;cursor:pointer;font-family:'DM Sans',sans-serif;font-size:12px;font-weight:500;padding:5px 12px;border-radius:16px;transition:all 0.2s;color:#555}
        .vtab.on{color:#fff;background:rgba(255,255,255,0.1)}
        .nav{background:none;border:none;cursor:pointer;color:#555;font-size:20px;padding:4px 10px;transition:color 0.2s}
        .nav:hover{color:#fff}
        .row-btn{background:none;border:none;cursor:pointer;width:100%;text-align:left;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;transition:background 0.15s;border-radius:0}
        .row-btn:hover{background:rgba(255,255,255,0.04)}
        .sinput{background:#0f0f13;border:1px solid #2a2a35;border-radius:8px;color:#fff;padding:10px 14px;font-family:'DM Mono',monospace;font-size:15px;outline:none;width:100%;transition:border 0.2s}
        .sinput:focus{border-color:#555}
        input[type=number]{-moz-appearance:textfield}
        input::-webkit-outer-spin-button,input::-webkit-inner-spin-button{-webkit-appearance:none}
        .divider{border:none;border-top:1px solid #1e1e28;margin:0}
        .btn{border:none;cursor:pointer;font-family:'DM Sans',sans-serif;font-weight:600;border-radius:10px;transition:all 0.2s;font-size:14px}
        .overlay{position:fixed;inset:0;background:rgba(0,0,0,0.7);display:flex;align-items:flex-end;justify-content:center;z-index:100;backdrop-filter:blur(4px)}
        .sheet{background:#161620;border-radius:20px 20px 0 0;width:100%;max-width:480px;padding:24px 20px 40px;animation:slideUp 0.25s ease}
        @keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
        .tx-chip{display:inline-flex;align-items:center;gap:6px;background:#1a1a22;border:1px solid #2a2a35;border-radius:20px;padding:4px 10px;font-size:12px;font-family:'DM Mono',monospace}
        .del-btn{background:none;border:none;cursor:pointer;color:#444;font-size:14px;line-height:1;padding:0;transition:color 0.15s}
        .del-btn:hover{color:#f87171}
      `}</style>

      {/* Header */}
      <div style={{ padding:"24px 20px 0", maxWidth:720, margin:"0 auto" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
          <div>
            <div style={{ fontSize:10, fontWeight:600, letterSpacing:"0.12em", color:"#444", textTransform:"uppercase", marginBottom:3 }}>Budget Tracker</div>
            <div style={{ display:"flex", alignItems:"center", gap:6 }}>
              <button className="nav" onClick={()=>{ const d=new Date(year,month-1,1); setYear(d.getFullYear()); setMonth(d.getMonth()); setActiveWeek(0); }}>‹</button>
              <span style={{ fontSize:20, fontWeight:700, letterSpacing:"-0.03em", minWidth:180, textAlign:"center" }}>{getMonthLabel(year,month)}</span>
              <button className="nav" onClick={()=>{ const d=new Date(year,month+1,1); setYear(d.getFullYear()); setMonth(d.getMonth()); setActiveWeek(0); }}>›</button>
            </div>
          </div>
          <div style={{ textAlign:"right" }}>
            <div style={{ fontSize:10, color:"#444", marginBottom:2 }}>Month left</div>
            <div style={{ fontSize:20, fontWeight:700, fontFamily:"'DM Mono',monospace", color:(gm.budget-gm.spent)>=0?"#34d399":"#f87171" }}>{fmtS(gm.budget-gm.spent)}</div>
          </div>
        </div>
        <div style={{ display:"flex", gap:4, marginBottom:14 }}>
          {[["weekly","Weekly"],["overview","Overview"],["settings","⚙ Budget"]].map(([k,l])=>(
            <button key={k} className={`vtab${view===k?" on":""}`} onClick={()=>setView(k)}>{l}</button>
          ))}
        </div>
      </div>

      <div style={{ padding:"0 20px", maxWidth:720, margin:"0 auto" }}>

        {/* ══ WEEKLY ══ */}
        {view==="weekly" && <>
          <div style={{ display:"flex", gap:8, marginBottom:16, overflowX:"auto", paddingBottom:4 }}>
            {weekLabels.map((w,i)=>(
              <button key={i} className={`wtab${activeWeek===i?" on":""}`} onClick={()=>setActiveWeek(i)}>{w}</button>
            ))}
          </div>

          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:14 }}>
            {[{l:"Budget",v:gw.budget,c:"#60a5fa"},{l:"Spent",v:gw.spent,c:"#f472b6"},{l:"Left",v:gw.budget-gw.spent,c:(gw.budget-gw.spent)>=0?"#34d399":"#f87171"}].map(({l,v,c})=>(
              <div key={l} style={{ ...S.card, padding:"12px 14px" }}>
                <div style={{ fontSize:9, color:"#444", fontWeight:600, letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:3 }}>{l}</div>
                <div style={{ fontSize:16, fontWeight:700, fontFamily:"'DM Mono',monospace", color:c }}>{fmt(v)}</div>
              </div>
            ))}
          </div>

          <div style={{ background:"#1a1a22", borderRadius:8, height:5, marginBottom:18, overflow:"hidden" }}>
            <div style={{ width:`${Math.min(100,(gw.spent/Math.max(gw.budget,1))*100)}%`, height:"100%", background:gw.spent>gw.budget?"#f87171":"#34d399", borderRadius:8, transition:"width 0.4s ease" }} />
          </div>

          {Object.entries(budget).map(([secId, cats])=>{
            const st = getSectionTotal(secId, activeWeek);
            const sec = SECTIONS[secId];
            return (
              <div key={secId} style={{ marginBottom:14 }}>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:6 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                    <div style={{ width:7, height:7, borderRadius:"50%", background:sec.color }} />
                    <span style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", color:"#555" }}>{sec.label}</span>
                  </div>
                  <span style={{ fontSize:10, fontFamily:"'DM Mono',monospace", color:st.spent>st.budget?"#f87171":"#444" }}>{fmt(st.spent)} / {fmt(st.budget)}</span>
                </div>
                <div style={S.card}>
                  {/* col headers */}
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 80px 80px 70px", borderBottom:"1px solid #1e1e28" }}>
                    {["","Budget","Spent","Left"].map(h=><div key={h} style={{ padding:"6px 14px", fontSize:9, color:"#333", fontWeight:600, textAlign:h?"center":"left" }}>{h}</div>)}
                  </div>
                  {cats.map((cat,ci)=>{
                    const wb  = getWeekBudget(cat.id, activeWeek);
                    const ws  = getTxTotal(mk, cat.id, activeWeek);
                    const txs = getTxList(mk, cat.id, activeWeek);
                    const rollAmt = rollovers[mk]?.[cat.id];
                    return (
                      <div key={cat.id}>
                        {ci>0&&<hr className="divider"/>}
                        <button className="row-btn" onClick={()=>openModal(cat.id, activeWeek)}>
                          <div style={{ display:"flex", alignItems:"center", gap:7, fontSize:13 }}>
                            {cat.name}
                            {rollAmt&&rollAmt!==0&&<span style={{ fontSize:9, color:rollAmt>0?"#34d399":"#f87171", background:rollAmt>0?"rgba(52,211,153,0.1)":"rgba(248,113,113,0.1)", padding:"1px 5px", borderRadius:8 }}>{rollAmt>0?"+":""}{rollAmt.toFixed(0)}</span>}
                            {txs.length>0&&<span style={{ fontSize:9, color:"#444" }}>{txs.length} entry{txs.length>1?"s":""}</span>}
                          </div>
                          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                            <span style={{ fontSize:12, fontFamily:"'DM Mono',monospace", color:"#383848" }}>{fmt(wb)}</span>
                            <span style={{ fontSize:13, fontFamily:"'DM Mono',monospace", color:ws>wb&&wb>0?"#f87171":ws>0?"#f0f0f0":"#2a2a35", minWidth:60, textAlign:"right" }}>{ws>0?fmt(ws):"—"}</span>
                            {wb>0?<div style={S.pill(wb-ws)}>{fmtS(wb-ws)}</div>:<div style={{ width:55 }}/>}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div style={{ textAlign:"center", fontSize:10, color:"#252530", marginTop:4 }}>Tap any row to add or edit spending</div>
        </>}

        {/* ══ OVERVIEW ══ */}
        {view==="overview" && (
          <div>
            {Object.entries(budget).map(([secId,cats])=>{
              const sec=SECTIONS[secId];
              return (
                <div key={secId} style={{ marginBottom:16 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:7, marginBottom:7 }}>
                    <div style={{ width:7, height:7, borderRadius:"50%", background:sec.color }} />
                    <span style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", color:"#555" }}>{sec.label}</span>
                  </div>
                  <div style={S.card}>
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 55px 55px 55px 55px 65px", borderBottom:"1px solid #1e1e28" }}>
                      <div style={{ padding:"7px 14px", fontSize:9, color:"#333" }}></div>
                      {["W1","W2","W3","W4","Total"].map(h=><div key={h} style={{ padding:"7px 4px", fontSize:9, color:"#333", textAlign:"center", fontWeight:600 }}>{h}</div>)}
                    </div>
                    {cats.map((cat,ci)=>{
                      const total=getWeekSpent(cat.id), totalB=getMonthBudget(cat.id);
                      return (
                        <div key={cat.id}>
                          {ci>0&&<hr className="divider"/>}
                          <div style={{ display:"grid", gridTemplateColumns:"1fr 55px 55px 55px 55px 65px" }}>
                            <div style={{ padding:"10px 14px", fontSize:13 }}>{cat.name}</div>
                            {[0,1,2,3].map(i=>{ const s=getTxTotal(mk,cat.id,i),b=getWeekBudget(cat.id,i); return <div key={i} style={{ padding:"10px 4px", textAlign:"center", fontSize:12, fontFamily:"'DM Mono',monospace", color:s>b&&b>0?"#f87171":s>0?"#e0e0e0":"#252530" }}>{s>0?`$${s.toFixed(0)}`:"—"}</div>; })}
                            <div style={{ padding:"10px 4px", textAlign:"center", fontSize:12, fontFamily:"'DM Mono',monospace", color:total>totalB?"#f87171":total>0?"#34d399":"#252530", fontWeight:600 }}>{total>0?`$${total.toFixed(0)}`:"—"}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            <div style={{ ...S.card, padding:"14px 18px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div style={{ fontSize:13, fontWeight:600 }}>Month Total</div>
              <div style={{ display:"flex", gap:20 }}>
                {[{l:"Budget",v:gm.budget,c:"#60a5fa"},{l:"Spent",v:gm.spent,c:"#f472b6"},{l:"Left",v:gm.budget-gm.spent,c:(gm.budget-gm.spent)>=0?"#34d399":"#f87171"}].map(({l,v,c})=>(
                  <div key={l} style={{ textAlign:"right" }}>
                    <div style={{ fontSize:9, color:"#444", marginBottom:2 }}>{l}</div>
                    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:14, color:c, fontWeight:600 }}>{fmt(v)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ══ SETTINGS ══ */}
        {view==="settings" && (
          <div>
            <div style={{ fontSize:13, color:"#555", marginBottom:16 }}>Edit your default monthly budget. Changes apply to all future months.</div>
            {Object.entries(budget).map(([secId,cats])=>{
              const sec=SECTIONS[secId];
              return (
                <div key={secId} style={{ marginBottom:16 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:7, marginBottom:7 }}>
                    <div style={{ width:7, height:7, borderRadius:"50%", background:sec.color }} />
                    <span style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", color:"#555" }}>{sec.label}</span>
                  </div>
                  <div style={S.card}>
                    {cats.map((cat,ci)=>(
                      <div key={cat.id}>
                        {ci>0&&<hr className="divider"/>}
                        <div style={{ display:"flex", alignItems:"center", padding:"10px 14px", gap:10 }}>
                          <input className="sinput" style={{ flex:1, fontSize:13, padding:"6px 10px" }} value={cat.name} onChange={e=>updateCatName(secId,cat.id,e.target.value)} />
                          <div style={{ display:"flex", alignItems:"center", gap:6, background:"#0f0f13", borderRadius:8, padding:"4px 10px", border:"1px solid #2a2a35" }}>
                            <span style={{ fontSize:11, color:"#444" }}>$/mo</span>
                            <input className="sinput" type="number" style={{ width:70, border:"none", background:"transparent", padding:0, fontSize:13 }} value={cat.amount} onChange={e=>updateBudgetAmount(secId,cat.id,e.target.value)} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ══ SPEND MODAL ══ */}
      {modal && modalCat && (
        <div className="overlay" onClick={e=>{ if(e.target.className==="overlay") closeModal(); }}>
          <div className="sheet" onClick={e=>e.stopPropagation()}>
            {/* Title */}
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
              <div>
                <div style={{ fontSize:11, color:"#555", marginBottom:2 }}>{weekLabels[modal.weekIdx]}</div>
                <div style={{ fontSize:18, fontWeight:700 }}>{modalCat.name}</div>
              </div>
              <button onClick={closeModal} style={{ background:"none", border:"none", cursor:"pointer", color:"#555", fontSize:22, lineHeight:1 }}>×</button>
            </div>

            {/* Running total */}
            <div style={{ background:"#0f0f13", borderRadius:12, padding:"14px 16px", marginBottom:16, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div>
                <div style={{ fontSize:10, color:"#444", marginBottom:3 }}>Total spent</div>
                <div style={{ fontSize:26, fontWeight:700, fontFamily:"'DM Mono',monospace", color:modalTotal>modalBudget?"#f87171":"#f0f0f0" }}>{fmt(modalTotal)}</div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:10, color:"#444", marginBottom:3 }}>Budget</div>
                <div style={{ fontSize:16, fontFamily:"'DM Mono',monospace", color:"#383848" }}>{fmt(modalBudget)}</div>
                <div style={S.pill(modalBudget-modalTotal)}>{fmtS(modalBudget-modalTotal)}</div>
              </div>
            </div>

            {/* Transaction chips */}
            {modalTxs.length>0 && (
              <div style={{ marginBottom:16 }}>
                <div style={{ fontSize:10, color:"#444", marginBottom:8, fontWeight:600, letterSpacing:"0.08em", textTransform:"uppercase" }}>Entries</div>
                <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                  {modalTxs.map((tx,i)=>(
                    <div key={i} className="tx-chip">
                      <span style={{ color:"#e0e0e0" }}>{fmt(tx)}</span>
                      {i===modalTxs.length-1 && (
                        <button className="del-btn" onClick={()=>deleteLastTx(modal.catId, modal.weekIdx)} title="Remove last">×</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Add amount */}
            {!editMode && (
              <div style={{ marginBottom:12 }}>
                <div style={{ fontSize:11, color:"#555", marginBottom:8, fontWeight:600, letterSpacing:"0.08em", textTransform:"uppercase" }}>Add amount</div>
                <div style={{ display:"flex", gap:8 }}>
                  <input className="sinput" type="number" autoFocus placeholder="e.g. 23.50" value={addInput}
                    onChange={e=>setAddInput(e.target.value)}
                    onKeyDown={e=>{ if(e.key==="Enter") handleAdd(); }} />
                  <button className="btn" onClick={handleAdd}
                    style={{ background:"#2563eb", color:"#fff", padding:"10px 20px", whiteSpace:"nowrap" }}>
                    + Add
                  </button>
                </div>
                <div style={{ fontSize:10, color:"#333", marginTop:6 }}>Each entry stacks — running total updates automatically</div>
              </div>
            )}

            {/* Rewrite mode */}
            {editMode && (
              <div style={{ marginBottom:12 }}>
                <div style={{ fontSize:11, color:"#f87171", marginBottom:8, fontWeight:600, letterSpacing:"0.08em", textTransform:"uppercase" }}>Rewrite total</div>
                <div style={{ display:"flex", gap:8 }}>
                  <input className="sinput" type="number" autoFocus placeholder="New total e.g. 150" value={editInput}
                    onChange={e=>setEditInput(e.target.value)}
                    onKeyDown={e=>{ if(e.key==="Enter") handleRewrite(); }} />
                  <button className="btn" onClick={handleRewrite}
                    style={{ background:"#db2777", color:"#fff", padding:"10px 20px", whiteSpace:"nowrap" }}>
                    Set
                  </button>
                </div>
                <div style={{ fontSize:10, color:"#444", marginTop:6 }}>This replaces all entries with one number</div>
              </div>
            )}

            {/* Action buttons */}
            <div style={{ display:"flex", gap:8, marginTop:4 }}>
              <button className="btn" onClick={()=>{ setEditMode(!editMode); setAddInput(""); setEditInput(""); }}
                style={{ flex:1, background:"#1a1a22", color:"#888", padding:"10px", border:"1px solid #2a2a35" }}>
                {editMode ? "← Back to add" : "✏️ Rewrite total"}
              </button>
              {modalTxs.length>0 && (
                <button className="btn" onClick={()=>clearAll(modal.catId, modal.weekIdx)}
                  style={{ background:"#1a1a22", color:"#f87171", padding:"10px 16px", border:"1px solid #2a2a35" }}>
                  Clear all
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {saving && (
        <div style={{ position:"fixed", bottom:20, right:20, background:"#1a1a22", border:"1px solid #2a2a35", borderRadius:20, padding:"6px 14px", fontSize:11, color:"#34d399", zIndex:200 }}>
          ✓ Saved
        </div>
      )}
    </div>
  );
}
