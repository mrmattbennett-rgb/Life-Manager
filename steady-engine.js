/* ---------- Avatar Storage (IndexedDB + GIF-Safe Upload + Presets) ---------- */
const avatarCache={};
let avatarDbPromise=null;

function openAvatarDB(){
  if(avatarDbPromise)return avatarDbPromise;
  avatarDbPromise=new Promise(resolve=>{
    try{
      if(!('indexedDB' in window)){resolve(null);return;}
      const req=indexedDB.open('lifelockin_media_v1',1);
      req.onupgradeneeded=()=>{
        const db=req.result;
        if(!db.objectStoreNames.contains('avatars'))db.createObjectStore('avatars');
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>resolve(null);
    }catch(e){resolve(null);}
  });
  return avatarDbPromise;
}

async function saveAvatarToIDB(email,dataUrl){
  if(!email)return;
  avatarCache[email]=dataUrl;
  const db=await openAvatarDB();
  if(!db)return;
  try{
    await new Promise(res=>{
      const tx=db.transaction('avatars','readwrite');
      tx.objectStore('avatars').put(dataUrl,email);
      tx.oncomplete=res;
      tx.onerror=res;
    });
  }catch(e){}
}

async function loadAvatarFromIDB(email){
  if(!email)return '';
  if(avatarCache[email])return avatarCache[email];
  const db=await openAvatarDB();
  if(!db)return '';
  try{
    const val=await new Promise(res=>{
      const tx=db.transaction('avatars','readonly');
      const r=tx.objectStore('avatars').get(email);
      r.onsuccess=()=>res(r.result||'');
      r.onerror=()=>res('');
    });
    if(val){
      avatarCache[email]=val;
      refreshAllAvatarImgs();
    }
    return val;
  }catch(e){return '';}
}

function getAvatarSrc(profileOverride){
  const p=profileOverride||(state&&state.profile)||{};
  if(p.avatarType==='upload'){
    if(p.avatarData && p.avatarData.startsWith('data:'))return p.avatarData;
    if(currentUser && avatarCache[currentUser.email])return avatarCache[currentUser.email];
  }
  const preset=AVATAR_PRESETS.find(x=>x.id===p.avatarPreset)||AVATAR_PRESETS[0];
  return preset?preset.src:'';
}

function refreshAllAvatarImgs(){
  const src=getAvatarSrc();
  const mainImg=$('#auraAvatarImg');
  if(mainImg && src)mainImg.src=src;
  const miniImg=$('#miniAuraImg');
  if(miniImg && src)miniImg.src=src;
  const prefImg=$('#prefAvatarPreviewImg');
  if(prefImg && src)prefImg.src=src;
}

function handleAvatarFileUpload(file,onDone){
  if(!file)return;
  if(!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)){
    toast('Please choose a PNG, JPG, WebP, or animated GIF image.');
    return;
  }
  if(file.size>8*1024*1024){
    toast('Image must be under 8 MB.');
    return;
  }
  const reader=new FileReader();
  reader.onload=()=>{
    const rawUrl=String(reader.result||'');
    if(!rawUrl)return;
    // Preserve animated GIFs verbatim (never rasterize to static canvas)
    if(file.type==='image/gif'){
      const email=(currentUser&&currentUser.email)||'guest';
      avatarCache[email]=rawUrl;
      if(rawUrl.length<900000){
        onDone(rawUrl,rawUrl);
      } else {
        saveAvatarToIDB(email,rawUrl).then(()=>onDone('idb',rawUrl));
      }
      return;
    }
    // Center-crop & resize static PNG/JPG/WebP cleanly to 320x320 to prevent storage bloat
    const img=new Image();
    img.onload=()=>{
      const sz=320,cv=document.createElement('canvas');
      cv.width=sz;cv.height=sz;
      const ctx=cv.getContext('2d');
      const side=Math.min(img.width,img.height);
      const sx=(img.width-side)/2,sy=(img.height-side)/2;
      ctx.drawImage(img,sx,sy,side,side,0,0,sz,sz);
      let out='';
      try{out=cv.toDataURL('image/webp',0.86);}catch(e){}
      if(!out || !out.startsWith('data:image/webp'))out=cv.toDataURL('image/jpeg',0.86);
      const email=(currentUser&&currentUser.email)||'guest';
      saveAvatarToIDB(email,out);
      onDone(out,out);
    };
    img.onerror=()=>toast('Could not decode that image file.');
    img.src=rawUrl;
  };
  reader.readAsDataURL(file);
}

/* ---------- Dynamic Schedule, Frequency, Gap Auto-Refill & Personal Obligations ---------- */
let selectedDateStr=dkey();
let selectedDayIdx=new Date().getDay(); // 0=Sun .. 6=Sat

const minToHHMM=m=>{m=((m%1440)+1440)%1440;return pad(Math.floor(m/60))+':'+pad(m%60);};
function slotMin(s){
  const base=mins(s.t)+(s.isObligation?0:(state.shift||0));
  return base+(s._postShift||0);
}

function fmtFreq(days,specificDate){
  if(specificDate)return 'Scheduled ('+specificDate.slice(5)+')';
  const d=Array.isArray(days)?days.slice().sort():[0,1,2,3,4,5,6];
  if(d.length>=7)return 'Daily';
  const s=d.join(',');
  if(s==='1,2,3,4,5')return 'Weekdays (Mon–Fri)';
  if(s==='0,6')return 'Weekends (Sat–Sun)';
  if(s==='1,3,5')return 'Mon · Wed · Fri';
  if(s==='2,4,6')return 'Tue · Thu · Sat';
  if(s==='2,4')return 'Tue · Thu';
  return d.map(i=>DAY_NAMES[i]).join(', ');
}

function pickLogicalFill(mTime,origSlot){
  if(origSlot&&origSlot.fallback){
    return {
      title:origSlot.fallback.title,
      detail:origSlot.fallback.detail,
      agent:origSlot.fallback.agent||'anchor'
    };
  }
  const match=GAP_POOL.find(g=>mTime>=g.minStart&&mTime<g.minEnd)||GAP_POOL[2];
  return {title:match.title,detail:match.detail,agent:match.agent};
}

function buildDaySchedule(target){
  let targetDateStr=selectedDateStr||dkey();
  let dIdx=selectedDayIdx;
  if(typeof target==='string' && /^\d{4}-\d{2}-\d{2}$/.test(target)){
    targetDateStr=target;
    dIdx=parseYmd(targetDateStr).getDay();
  } else if(typeof target==='number'){
    dIdx=target;
    const wd=weekDatesFor(targetDateStr);
    if(wd[dIdx])targetDateStr=wd[dIdx];
  } else {
    dIdx=parseYmd(targetDateStr).getDay();
  }

  const slots=Array.isArray(state.customSlots)&&state.customSlots.length?state.customSlots:SLOTS;
  const todayStr=dkey(),isToday=(targetDateStr===todayStr);
  const ck=isToday?(state.checks[todayStr]||{}):{};
  const inProgMap=isToday?(state.inProgress&&state.inProgress[todayStr])||{}:{};
  const postMap=isToday?(state.postponed&&state.postponed[todayStr])||{}:{};
  const missMap=isToday?(state.missed&&state.missed[todayStr])||{}:{};
  const nMin=nowMin();

  // 1. Separate Personal Obligations vs regular/custom blocks vs specificDate one-off planned blocks
  const obligations=[];
  const activeRegular=[];

  slots.forEach(s=>{
    // CRITICAL: One-off or specificDate blocks belong ONLY to their exact target date (never trigger off-day auto-fills)
    if(s.specificDate || s.isOneOff){
      if(s.specificDate===targetDateStr){
        const copy=Object.assign({},s);
        if(isToday&&postMap[s.id]&&postMap[s.id].shiftMins){
          copy._postShift=postMap[s.id].shiftMins;
          copy.wasPostponed=true;
          copy.postponeMins=postMap[s.id].shiftMins;
        }
        if(s.isObligation)obligations.push(copy);
        else activeRegular.push(copy);
      }
      return;
    }

    const days=Array.isArray(s.days)?s.days:[0,1,2,3,4,5,6];
    const dateMatch=days.indexOf(dIdx)>=0;
    if(s.isObligation){
      if(dateMatch)obligations.push(Object.assign({},s));
    } else if(dateMatch){
      const copy=Object.assign({},s);
      if(isToday&&postMap[s.id]&&postMap[s.id].shiftMins){
        copy._postShift=postMap[s.id].shiftMins;
        copy.wasPostponed=true;
        copy.postponeMins=postMap[s.id].shiftMins;
      }
      activeRegular.push(copy);
    } else {
      const fill=pickLogicalFill(mins(s.t),s);
      const copy={
        id:s.id,
        t:s.t,
        dur:s.dur||45,
        days:s.days,
        title:fill.title,
        detail:fill.detail+' (Auto-filled on '+DAY_NAMES[dIdx]+' while "'+s.title+'" is off)',
        agent:fill.agent,
        isAutoFill:true,
        origTitle:s.title
      };
      if(isToday&&postMap[s.id]&&postMap[s.id].shiftMins){
        copy._postShift=postMap[s.id].shiftMins;
        copy.wasPostponed=true;
        copy.postponeMins=postMap[s.id].shiftMins;
      }
      activeRegular.push(copy);
    }
  });

  // 2. Let Personal Obligations claim their window and shift overlapped regular blocks around them
  const resolved=[];
  obligations.forEach(ob=>resolved.push(ob));

  activeRegular.forEach(reg=>{
    const rStart=slotMin(reg);
    const conflict=obligations.find(ob=>{
      const oStart=slotMin(ob),oEnd=oStart+(ob.dur||60);
      return rStart<oEnd && (rStart+15)>oStart;
    });
    if(!conflict){
      resolved.push(reg);
    } else {
      const afterMin=slotMin(conflict)+(conflict.dur||60);
      const nextSame=activeRegular.some(other=>other.id!==reg.id && Math.abs(slotMin(other)-afterMin)<25);
      if(!nextSame && afterMin<1320){
        const shifted=Object.assign({},reg,{
          t:minToHHMM(afterMin-(state.shift||0)-(reg._postShift||0)),
          detail:reg.detail+' (Shifted around "'+conflict.title+'")',
          wasShifted:true
        });
        resolved.push(shifted);
      }
    }
  });

  resolved.sort((a,b)=>slotMin(a)-slotMin(b));

  // 3. Detect open >=50m windows and fill with logical activities
  const withGaps=[];
  for(let i=0;i<resolved.length;i++){
    const cur=resolved[i];
    withGaps.push(cur);
    if(i<resolved.length-1){
      const curEnd=slotMin(cur)+(cur.dur||45);
      const nxtStart=slotMin(resolved[i+1]);
      if(nxtStart-curEnd>=50 && curEnd>=360 && curEnd<=1230){
        const gapStartRaw=curEnd-(state.shift||0);
        const fill=pickLogicalFill(curEnd,null);
        withGaps.push({
          id:'autofill_'+gapStartRaw,
          t:minToHHMM(gapStartRaw),
          dur:nxtStart-curEnd,
          days:[0,1,2,3,4,5,6],
          title:fill.title,
          detail:fill.detail+' (Logical activity auto-filled into open '+Math.round(nxtStart-curEnd)+'m window)',
          agent:fill.agent,
          isAutoFill:true,
          isGapInsert:true
        });
      }
    }
  }

  // 4. Annotate RYG states (done / in-progress / missed / overdue) for today
  withGaps.forEach(s=>{
    if(isToday){
      s.isDone=!!ck[s.id];
      s.isMissed=!!missMap[s.id];
      s.isInProgress=!s.isDone && !s.isMissed && !!inProgMap[s.id];
      s.isOverdue=!s.isDone && !s.isMissed && !s.isInProgress && nMin>(slotMin(s)+(s.dur||45));
    }
  });
  return withGaps;
}

function slotNow(){
  const k=dkey();
  const list=buildDaySchedule(k);
  const n=nowMin(),ck=state.checks[k]||{},missMap=(state.missed&&state.missed[k])||{};
  const inProgMap=(state.inProgress&&state.inProgress[k])||{};
  let idx=-1;
  list.forEach((s,i)=>{if(slotMin(s)<=n)idx=i;});
  const windowCur=list[idx<0?0:idx]||SLOTS[0];
  const overdue=list.filter(s=>!ck[s.id]&&!missMap[s.id]&&!inProgMap[s.id]&&n>(slotMin(s)+(s.dur||45)));
  // Prioritize any actively executing (inProgress) block as current focus, else time window
  let immediate=list.find(s=>!ck[s.id]&&!missMap[s.id]&&inProgMap[s.id])||windowCur;
  if(ck[immediate.id]||missMap[immediate.id]){
    const upcoming=list.find(s=>!ck[s.id]&&!missMap[s.id]&&slotMin(s)>=slotMin(windowCur));
    if(upcoming)immediate=upcoming;
  }
  const nxt=list.find(s=>s.id!==immediate.id&&slotMin(s)>slotMin(immediate)&&!ck[s.id]&&!missMap[s.id])||list[idx+1]||null;
  const doneCount=list.filter(s=>ck[s.id]).length;
  const inProgressCount=list.filter(s=>s.isInProgress).length;
  return {
    cur:immediate,
    windowCur,
    next:nxt,
    idx,
    before:idx<0 && !inProgressCount,
    list,
    overdue,
    doneCount,
    inProgressCount,
    totalCount:list.length
  };
}

function agentToTopic(agent){
  if(agent==='body')return 'body';
  if(agent==='meals')return 'meals';
  if(agent==='launch')return 'launch';
  if(agent==='ticker')return 'markets';
  if(agent==='scout')return 'deals';
  if(agent==='wrench')return 'diy';
  if(agent==='circle')return 'family';
  return 'schedule';
}

function getTopicStatus(topicId){
  const k=dkey(),n=slotNow(),list=n.list,ck=state.checks[k]||{};
  const missMap=(state.missed&&state.missed[k])||{};
  const prof=state.profile||{},nMin=nowMin();
  const isNow=!n.before && n.cur && !ck[n.cur.id] && !missMap[n.cur.id] && agentToTopic(n.cur.agent)===topicId;

  const tSlots=topicId==='schedule'
    ? list
    : list.filter(s=>agentToTopic(s.agent)===topicId);
  const doneSlots=tSlots.filter(s=>ck[s.id]).length;
  const hasInProg=tSlots.some(s=>s.isInProgress);
  const overdueSlots=tSlots.filter(s=>s.isOverdue||s.isMissed).length;
  const dueOrPassed=tSlots.filter(s=>nMin>=slotMin(s));
  const pendingDue=dueOrPassed.filter(s=>!ck[s.id]);

  let pct=tSlots.length?Math.round(doneSlots/tSlots.length*100):0;
  let ryg='yellow';
  let badge='Active';
  let summary='';

  if(topicId==='body'){
    const wDone=Object.values(state.workoutDone[k]||{}).filter(Boolean).length;
    const wat=state.water[k]||0,wTarget=prof.waterTarget||10;
    const wSlot=tSlots.find(s=>s.id==='workout');
    const overdueBody=(wSlot&&wSlot.isOverdue&&!wDone)||overdueSlots>0;
    if((wDone>0 && wat>=wTarget) || (tSlots.length && doneSlots===tSlots.length)){
      ryg='green';badge='Locked In';
    } else if(overdueBody){
      ryg='red';badge='Needs Movement';
    } else {
      ryg='yellow';badge='Active Today';
    }
    pct=Math.min(100,Math.round(((wDone>0?50:doneSlots?35:0)+(Math.min(1,wat/wTarget)*50))));
    summary=`${wDone>0?'Workout complete ✓':'Workout pending'} · ${wat}/${wTarget} glasses water · ${prof.workoutStyle||'Movement'}`;
  } else if(topicId==='meals'){
    const prot=state.protein[k]||0,pTarget=prof.proteinTarget||180;
    const recs=activeRecipes();
    const todayName=DAY_NAMES[new Date().getDay()];
    const dinner=recs.find(r=>r.id===state.mealPlan[todayName])||recs[0];
    pct=Math.min(100,Math.round(prot/pTarget*100));
    if(prot>=pTarget || (tSlots.length && doneSlots===tSlots.length)){
      ryg='green';badge='Protein Hit';
    } else if(overdueSlots>0 || (nMin>960 && prot<pTarget*0.4)){
      ryg='red';badge='Fuel Needed';
    } else {
      ryg='yellow';badge='Fueling Up';
    }
    summary=`${prot}g / ${pTarget}g protein today · Tonight: ${dinner?clip(dinner.name,30):'High-protein meal'}`;
  } else if(topicId==='launch'){
    const actV=state.ventures.find(v=>v.active)||state.ventures[0];
    const w=week();
    pct=tSlots.length?Math.round(doneSlots/tSlots.length*100):Math.min(100,Math.round(((w.convos||0)/(state.targets.convos||10))*100));
    if((tSlots.length && doneSlots===tSlots.length) || ((w.convos||0)>=(state.targets.convos||10))){
      ryg='green';badge='Momentum On';
    } else if(overdueSlots>0){
      ryg='red';badge='Action Due';
    } else {
      ryg='yellow';badge='Next Up';
    }
    summary=actV?`Active: ${clip(actV.name,34)} (${w.convos||0}/${state.targets.convos||10} convos)`:'Define your #1 active venture & outreach';
  } else if(topicId==='markets'){
    const isWknd=[0,6].indexOf(new Date().getDay())>=0;
    const todayPnl=state.trades.filter(t=>t.date===k).reduce((a,t)=>a+(+t.pnl||0),0);
    const allChk=(state.tradeRules.checklist||[]).every(Boolean);
    if(isWknd || (tSlots.length && doneSlots===tSlots.length)){
      ryg='green';badge=isWknd?'Markets Closed':'Discipline Kept';pct=100;
    } else if(overdueSlots>0){
      ryg='red';badge='Window Passed';pct=0;
    } else {
      ryg='yellow';badge=allChk?'Setup Cleared':'Pre-Trade Gate';pct=allChk?60:30;
    }
    summary=isWknd?`Markets closed weekend · ${state.watchlist.length} tickers on Monday watch`:`${state.watchlist.length} watchlist tickers · Today P&L: $${todayPnl}`;
  } else if(topicId==='deals'){
    const netFlip=state.flips.reduce((a,f)=>a+((+f.sell||0)-(+f.buy||0)-(+f.fees||0)),0);
    if(tSlots.length && doneSlots===tSlots.length){
      ryg='green';badge='Sweep Complete';
    } else if(overdueSlots>0){
      ryg='red';badge='Action Due';
    } else {
      ryg='yellow';badge='Pipeline Live';
    }
    summary=`${state.hunts.length} active hunts · ${state.flips.length} flips ($${netFlip} est. profit)`;
  } else if(topicId==='diy'){
    const p=state.projects[0];
    const pSteps=p&&Array.isArray(p.steps)?p.steps:[];
    const pDone=pSteps.filter(x=>x.done).length;
    const totalSaved=state.projects.reduce((a,x)=>a+(+x.estSave||0),0);
    const hasDiyToday=tSlots.some(s=>!s.isAutoFill);
    if((hasDiyToday && doneSlots===tSlots.length) || (!hasDiyToday && (!pSteps.length || pDone===pSteps.length))){
      ryg='green';badge='All Clear';pct=100;
    } else if(overdueSlots>0){
      ryg='red';badge='Step Overdue';
    } else {
      ryg='yellow';badge=hasDiyToday?'DIY Scheduled':'On Deck';
      pct=pSteps.length?Math.round(pDone/pSteps.length*100):50;
    }
    summary=p?`${clip(p.title,34)} (${pDone}/${pSteps.length} steps · $${totalSaved} saved)`:'No open repairs';
  } else if(topicId==='family'){
    const ideas=activeFamilyIdeas();
    const todayLog=state.familyLog.filter(l=>l.date===k).length;
    if(todayLog>0 || (tSlots.length && doneSlots===tSlots.length)){
      ryg='green';badge='Connected ✓';
    } else if(overdueSlots>0){
      ryg='red';badge='Reconnect';
    } else {
      ryg='yellow';badge='Locked 4 PM';
    }
    summary=todayLog>0?`${todayLog} family moment logged today`:`Next idea: ${ideas[0]?clip(ideas[0].title,36):'Phone-free family time'}`;
  } else {
    const bDone=getBig3(k).filter(x=>x.done).length;
    if(list.length && doneSlots===list.length){
      ryg='green';badge='Day Complete';
    } else if(overdueSlots>0){
      ryg='red';badge=`${overdueSlots} Overdue`;
    } else {
      ryg='yellow';badge=`${doneSlots}/${list.length} Done`;
    }
    pct=list.length?Math.round(doneSlots/list.length*100):0;
    summary=`${doneSlots} of ${list.length} blocks done · Big 3: ${bDone}/3 · ${state.focus[k]||0}m focused`;
  }

  // User manually marked executing -> bright Yellow 'In Progress' takes precedence
  let status=ryg;
  if(hasInProg){
    status='yellow';
    ryg='yellow';
    badge='In Progress';
  } else if(isNow){
    status='indigo';
    badge='Right Now';
  }

  return {
    status,ryg,isCurrent:isNow,isExecuting:hasInProg,pct,
    done:doneSlots,total:tSlots.length,
    overdueCount:overdueSlots,pendingCount:pendingDue.length,
    badge,summary
  };
}

function getBig3(k){const b=state.big3[k];return b&&b.length===3?b:[{t:'',done:false},{t:'',done:false},{t:'',done:false}];}
function ensureBig3(k){if(!state.big3[k]||state.big3[k].length!==3)state.big3[k]=[{t:'',done:false},{t:'',done:false},{t:'',done:false}];return state.big3[k];}
function week(){const k=wkey();return state.week[k]||{convos:0,shipped:0,flipsListed:0};}

/* ---------- Aura Audio (Kokoro-JS Neural TTS in Background Web Worker + Natural Voices), Water Ripples & Dynamic Dialogue ---------- */
const KOKORO_MODEL_ID='onnx-community/Kokoro-82M-v1.0-ONNX';
const KOKORO_CDN_URLS=[
  'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm',
  'https://esm.sh/kokoro-js@1.2.1'
];
const KOKORO_WORKER_SRC=`
const KOKORO_MODEL_ID='onnx-community/Kokoro-82M-v1.0-ONNX';
const KOKORO_CDN_URLS=[
  'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm',
  'https://esm.sh/kokoro-js@1.2.1'
];

self.postMessage({type:'boot'});

let tts=null;
let loadPromise=null;
let pendingReq=null;
let processing=false;
let canceledSeq=0;

async function ensureTTS(){
  if(tts)return tts;
  if(loadPromise)return loadPromise;
  loadPromise=(async()=>{
    let lastPct=-1;
    self.postMessage({type:'status',status:'loading',progress:5,detail:'Loading Kokoro-JS…'});
    try{
      let KokoroCtor=null;
      let lastErr=null;
      for(const url of KOKORO_CDN_URLS){
        try{
          const mod=await import(url);
          KokoroCtor=mod.KokoroTTS||(mod.default&&mod.default.KokoroTTS)||null;
          if(KokoroCtor)break;
        }catch(err){lastErr=err;}
      }
      if(!KokoroCtor)throw lastErr||new Error('Could not load Kokoro-JS');
      const onProg=info=>{
        if(!info)return;
        let pct=lastPct>=0?lastPct:5;
        if(typeof info.progress==='number')pct=Math.round(info.progress<=1?info.progress*100:info.progress);
        else if(info.total)pct=Math.round((info.loaded||0)/info.total*100);
        pct=Math.max(5,Math.min(99,pct||5));
        if(pct!==lastPct){
          lastPct=pct;
          self.postMessage({type:'status',status:'loading',progress:pct,detail:'Loading Kokoro-JS ('+pct+'%)…'});
        }
      };
      let loaded=null;
      let hasHwWebGPU=false;
      try{
        const isMobile=typeof navigator!=='undefined'&&/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent||'');
        if(!isMobile&&typeof navigator!=='undefined'&&navigator.gpu&&typeof navigator.gpu.requestAdapter==='function'){
          const adapter=await Promise.race([
            navigator.gpu.requestAdapter(),
            new Promise(r=>setTimeout(()=>r(null),2000))
          ]);
          if(adapter&&!adapter.isFallbackAdapter)hasHwWebGPU=true;
        }
      }catch(e){}
      if(hasHwWebGPU){
        try{
          loaded=await KokoroCtor.from_pretrained(KOKORO_MODEL_ID,{dtype:'fp32',device:'webgpu',progress_callback:onProg});
        }catch(gpuErr){loaded=null;}
      }
      if(!loaded){
        try{
          loaded=await KokoroCtor.from_pretrained(KOKORO_MODEL_ID,{dtype:'q8',device:'wasm',progress_callback:onProg});
        }catch(q8Err){
          loaded=await KokoroCtor.from_pretrained(KOKORO_MODEL_ID,{dtype:'q4',device:'wasm',progress_callback:onProg});
        }
      }
      tts=loaded;
      return tts;
    }catch(err){
      loadPromise=null;
      self.postMessage({type:'status',status:'fallback',progress:0,detail:'Device Natural Fallback'});
      throw err;
    }
  })();
  return loadPromise;
}

async function processQueue(){
  if(processing)return;
  processing=true;
  try{
    while(pendingReq){
      const req=pendingReq;
      pendingReq=null;
      if(!req||req.seq<=canceledSeq)continue;
      try{
        const model=await ensureTTS();
        if(req.seq<=canceledSeq||pendingReq)continue;
        self.postMessage({type:'status',status:'generating',progress:100,detail:'Synthesizing '+req.voiceName+'…',seq:req.seq});
        const genOpts=(req.speed!=null&&Math.abs(req.speed-1.0)>=0.02)?{voice:req.voice,speed:req.speed}:{voice:req.voice};
        const raw=await model.generate(req.text,genOpts);
        if(req.seq<=canceledSeq||pendingReq)continue;
        const samples=(raw&&raw.audio&&raw.audio.length)?new Float32Array(raw.audio):null;
        if(!samples)throw new Error('Empty audio output from Kokoro-JS');
        const samplingRate=(raw&&raw.sampling_rate)||24000;
        self.postMessage({type:'audio',seq:req.seq,audio:samples,samplingRate},[samples.buffer]);
      }catch(err){
        if(req.seq>canceledSeq){
          self.postMessage({type:'error',seq:req.seq,message:(err&&err.message)||String(err)});
        }
      }
    }
  }finally{
    processing=false;
    if(pendingReq){
      processQueue();
    } else if(tts){
      self.postMessage({type:'status',status:'ready',progress:100,detail:'Kokoro-JS · Ready'});
    }
  }
}

self.onmessage=event=>{
  const msg=event&&event.data;
  if(!msg)return;
  if(msg.type==='warmup'){
    ensureTTS().then(()=>{
      if(!processing && !pendingReq && tts){
        self.postMessage({type:'status',status:'ready',progress:100,detail:'Kokoro-JS · Ready'});
      }
    }).catch(()=>{});
    return;
  }
  if(msg.type==='cancel'){
    canceledSeq=Math.max(canceledSeq,+msg.seq||0);
    if(pendingReq&&pendingReq.seq<=canceledSeq)pendingReq=null;
    return;
  }
  if(msg.type==='generate'){
    pendingReq={seq:+msg.seq||0,text:String(msg.text||''),voice:String(msg.voice||'af_heart'),voiceName:String(msg.voiceName||'voice'),speed:msg.speed==null?1.0:+msg.speed};
    processQueue();
  }
};
`;

let auraCtxAudio=null;
let auraWatcherTimer=null;
let lastUserActivityTs=Date.now();
let activeAuraAudioSource=null;
let activeAuraHtmlAudio=null;
let activeAuraBlobUrl=null;
let kokoroTtsInstance=null;
let kokoroWorker=null;
let kokoroWorkerMode='';
let kokoroWorkerBooted=false;
let kokoroWorkerFailed=false;
let kokoroWorkerBlobUrl=null;
let kokoroSpeakSeq=0;
const kokoroPendingJobs=new Map();
const kokoroAudioCache=new Map();
const kokoroPreviewDataCache=(typeof window!=='undefined'&&window.KOKORO_PREVIEW_CLIPS&&typeof window.KOKORO_PREVIEW_CLIPS==='object')?Object.assign({},window.KOKORO_PREVIEW_CLIPS):{};
const kokoroPreviewFetchPromises={};
const kokoroPreviewBufCache=new Map();
const kokoroState={status:'idle',progress:0,detail:'Instant Previews · Kokoro Ready on Demand'};
const auraPingLog={upcoming:{},overdueAt:0,idleAt:0};
const auraState={
  lastReadout:null,
  lastTrigger:'init',
  topicReadouts:{},
  speaking:false,
  previewingVoiceId:null
};

['pointerdown','keydown','touchstart'].forEach(ev=>{
  window.addEventListener(ev,()=>{lastUserActivityTs=Date.now();},{passive:true});
});

function ensureAudioCtx(){
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return null;
  if(!auraCtxAudio)auraCtxAudio=new AC();
  if(auraCtxAudio.state==='suspended')auraCtxAudio.resume().catch(()=>{});
  return auraCtxAudio;
}

function playAuraChime(kind){
  if(!state||!state.profile||!state.profile.auraAudio)return;
  try{
    const ctx=ensureAudioCtx();
    if(!ctx)return;
    const now=ctx.currentTime;
    const notes=kind==='complete'?[523.25,659.25,783.99]:kind==='alert'?[440,587.33]:[432,540];
    notes.forEach((freq,i)=>{
      const osc=ctx.createOscillator();
      const gain=ctx.createGain();
      osc.type='sine';
      osc.frequency.setValueAtTime(freq,now+i*0.09);
      gain.gain.setValueAtTime(0.0001,now+i*0.09);
      gain.gain.exponentialRampToValueAtTime(0.08,now+i*0.09+0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001,now+i*0.09+0.38);
      osc.connect(gain);gain.connect(ctx.destination);
      osc.start(now+i*0.09);osc.stop(now+i*0.09+0.42);
    });
  }catch(e){}
}

const ROBOTIC_VOICE_RE=/albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|good news|grandma|grandpa|jester|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|compact|espeak/i;
const FEMALE_NATURAL_RE=/ava|zoe|allison|samantha|serena|victoria|karen|moira|tessa|aria|jenny|sonia|libby|female|natural/i;
const MALE_NATURAL_RE=/evan|daniel|oliver|alex|nathan|tom|lee|ryan|guy|christopher|male|google uk english male/i;

function scoreNaturalVoice(v){
  const n=String(v.name||'');
  let sc=0;
  if(/natural|neural/i.test(n))sc+=50;
  if(/siri|enhanced|premium/i.test(n))sc+=35;
  if(/google us english|google uk english/i.test(n))sc+=25;
  if(FEMALE_NATURAL_RE.test(n)||MALE_NATURAL_RE.test(n))sc+=15;
  if(!v.localService)sc+=4;
  return sc;
}

function getNaturalBrowserVoices(){
  if(!('speechSynthesis' in window))return [];
  const all=window.speechSynthesis.getVoices()||[];
  const eng=all.filter(v=>/^en/i.test(v.lang));
  const pool=eng.length?eng:all;
  const clean=pool.filter(v=>!ROBOTIC_VOICE_RE.test(v.name||''));
  const list=clean.length?clean:pool;
  return list.slice().sort((a,b)=>scoreNaturalVoice(b)-scoreNaturalVoice(a));
}
function getAuraVoices(){return getNaturalBrowserVoices();}

function voicePitchLabel(st){
  const v=parseFloat(st)||0;
  if(Math.abs(v)<0.05)return '0.0 st · Natural';
  return (v>0?'+':'')+v.toFixed(1)+' st · '+(v>0?'Brighter':'Deeper');
}

function voiceEmotionMeta(val){
  const v=(val===undefined||val===null||val===''||isNaN(parseFloat(val)))?50:Math.min(100,Math.max(0,Math.round(parseFloat(val))));
  if(v<=20)return {bucket:0,label:'Ultra Stable'};
  if(v<=40)return {bucket:1,label:'Calm & Steady'};
  if(v<=65)return {bucket:2,label:'Balanced Natural'};
  if(v<=85)return {bucket:3,label:'Warm & Expressive'};
  return {bucket:4,label:'High Emotion'};
}

function getKokoroVoiceMeta(voiceId){
  return KOKORO_VOICES.find(v=>v.id===voiceId)||KOKORO_VOICES[0];
}

function getSelectedKokoroVoiceId(){
  const profId=state&&state.profile&&state.profile.kokoroVoiceId;
  if(isValidKokoroVoice(profId))return profId;
  try{
    const stored=localStorage.getItem(KOKORO_VOICE_STORAGE_KEY);
    if(isValidKokoroVoice(stored))return stored;
  }catch(e){}
  return 'af_heart';
}

function saveSelectedKokoroVoiceId(voiceId){
  const id=getKokoroVoiceMeta(voiceId).id;
  try{localStorage.setItem(KOKORO_VOICE_STORAGE_KEY,id);}catch(e){}
  if(state&&state.profile){
    state.profile.kokoroVoiceId=id;
    save();
  }
  return id;
}

function updateKokoroUI(){
  const badge=$('#kokoroStatusBadge');
  const isBrowserEngine=!!(state&&state.profile&&state.profile.auraSpeechEngine==='browser');
  if(badge){
    if(isBrowserEngine){
      badge.textContent='Instant Browser Voice';
      badge.className='tag good';
    } else {
      badge.textContent=kokoroState.detail;
      badge.className='tag '+(kokoroState.status==='ready'?'good':kokoroState.status==='fallback'?'warn':'indigo');
    }
  }
  const wrap=$('#kokoroProgressWrap');
  if(wrap)wrap.hidden=(isBrowserEngine || kokoroState.status!=='loading');
  const bar=$('#kokoroProgressBar');
  if(bar)bar.style.width=Math.max(0,Math.min(100,+kokoroState.progress||0))+'%';
  const txt=$('#kokoroProgressText');
  if(txt)txt.textContent=kokoroState.detail;
}

function spawnKokoroWorker(preferBlob){
  if(kokoroWorkerFailed || typeof Worker==='undefined')return null;
  if(kokoroWorker && (!preferBlob || kokoroWorkerMode==='blob'))return kokoroWorker;
  const canFileWorker=!preferBlob && typeof location!=='undefined' && /^https?:$/i.test(location.protocol) && !(typeof window!=='undefined' && window.__STEADY_SINGLE_FILE__);
  let worker=null;
  const mode=canFileWorker?'file':'blob';
  try{
    if(canFileWorker){
      worker=new Worker('./kokoro-worker.js',{type:'module'});
    } else {
      if(typeof Blob==='undefined'||typeof URL==='undefined'||typeof URL.createObjectURL!=='function')return null;
      if(kokoroWorkerBlobUrl){try{URL.revokeObjectURL(kokoroWorkerBlobUrl);}catch(e){}}
      const blob=new Blob([KOKORO_WORKER_SRC],{type:'text/javascript'});
      kokoroWorkerBlobUrl=URL.createObjectURL(blob);
      worker=new Worker(kokoroWorkerBlobUrl,{type:'module'});
    }
  }catch(err){
    if(mode==='file')return spawnKokoroWorker(true);
    kokoroWorkerFailed=true;
    return null;
  }

  kokoroWorker=worker;
  kokoroWorkerMode=mode;
  kokoroWorkerBooted=false;

  const failWorker=errMsg=>{
    if(kokoroWorker!==worker)return;
    try{worker.terminate();}catch(e){}
    kokoroWorker=null;
    if(kokoroWorkerBlobUrl && mode==='blob'){
      try{URL.revokeObjectURL(kokoroWorkerBlobUrl);}catch(e){}
      kokoroWorkerBlobUrl=null;
    }
    if(!kokoroWorkerBooted && mode==='file'){
      const next=spawnKokoroWorker(true);
      if(next){
        kokoroPendingJobs.forEach(job=>{
          try{next.postMessage(job.payload);}catch(e){}
        });
        return;
      }
    }
    kokoroWorkerFailed=true;
    kokoroState.status='fallback';
    kokoroState.progress=0;
    kokoroState.detail='Device Natural Fallback';
    updateKokoroUI();
    const jobs=Array.from(kokoroPendingJobs.values());
    kokoroPendingJobs.clear();
    jobs.forEach(job=>job.reject(new Error(errMsg||'Kokoro worker failed')));
  };

  worker.onmessage=event=>{
    const msg=event&&event.data;
    if(!msg)return;
    if(msg.type==='boot'){
      kokoroWorkerBooted=true;
      return;
    }
    if(msg.type==='status'){
      if(msg.status==='ready' && kokoroPendingJobs.size>0)return;
      if(msg.status==='generating' && msg.seq && msg.seq!==kokoroSpeakSeq)return;
      kokoroState.status=msg.status||'loading';
      if(typeof msg.progress==='number')kokoroState.progress=msg.progress;
      if(msg.detail)kokoroState.detail=msg.detail;
      updateKokoroUI();
      return;
    }
    if(msg.type==='audio'){
      const job=kokoroPendingJobs.get(msg.seq);
      const result={audio:msg.audio,sampling_rate:msg.samplingRate||24000};
      if(job && job.cacheKey && result.audio && result.audio.length){
        if(kokoroAudioCache.size>=16){
          const oldest=kokoroAudioCache.keys().next().value;
          kokoroAudioCache.delete(oldest);
        }
        kokoroAudioCache.set(job.cacheKey,result);
      }
      if(job){
        kokoroPendingJobs.delete(msg.seq);
        job.resolve(result);
      }
      return;
    }
    if(msg.type==='error'){
      const job=kokoroPendingJobs.get(msg.seq);
      if(job){
        kokoroPendingJobs.delete(msg.seq);
        job.reject(new Error(msg.message||'Kokoro worker error'));
      }
    }
  };

  worker.onerror=err=>{
    failWorker((err&&err.message)||'Kokoro worker error');
  };
  worker.onmessageerror=()=>{
    failWorker('Kokoro worker message error');
  };

  return worker;
}

function generateWithKokoroWorker(text,voice,speed,seq,cacheKey){
  const worker=spawnKokoroWorker(false);
  if(!worker)return Promise.reject(new Error('Web Worker unavailable'));
  const voiceName=getKokoroVoiceMeta(voice).name;
  if(kokoroState.status==='idle'){
    kokoroState.status='loading';
    kokoroState.progress=5;
    kokoroState.detail='Loading Kokoro-JS…';
    updateKokoroUI();
  } else if(kokoroState.status==='ready'||kokoroState.status==='generating'){
    kokoroState.status='generating';
    kokoroState.detail='Synthesizing '+voiceName+'…';
    updateKokoroUI();
  }
  const payload={type:'generate',seq,text,voice,voiceName,speed};
  return new Promise((resolve,reject)=>{
    kokoroPendingJobs.set(seq,{resolve,reject,payload,cacheKey});
    try{
      worker.postMessage(payload);
    }catch(err){
      kokoroPendingJobs.delete(seq);
      reject(err);
    }
  });
}

function fetchKokoroPreviewUri(voiceId){
  const id=getKokoroVoiceMeta(voiceId).id;
  if(kokoroPreviewDataCache[id])return Promise.resolve(kokoroPreviewDataCache[id]);
  if(typeof fetch!=='function'||(typeof window!=='undefined'&&window.__STEADY_SINGLE_FILE__))return Promise.resolve('');
  if(kokoroPreviewFetchPromises[id])return kokoroPreviewFetchPromises[id];
  kokoroPreviewFetchPromises[id]=fetch('./previews/'+id+'.txt')
    .then(r=>r.ok?r.text():'')
    .then(txt=>{
      const clean=String(txt||'').replace(/#\d+:/g,'').replace(/\s+/g,'');
      if(clean.indexOf('data:audio/')===0){
        kokoroPreviewDataCache[id]=clean;
        return clean;
      }
      return '';
    })
    .catch(()=>'')
    .finally(()=>{delete kokoroPreviewFetchPromises[id];});
  return kokoroPreviewFetchPromises[id];
}

function prefetchKokoroPreviews(){
  if(typeof KOKORO_VOICES==='undefined')return;
  KOKORO_VOICES.forEach(kv=>{fetchKokoroPreviewUri(kv.id).catch(()=>{});});
}

function warmKokoroWorker(){
  if(kokoroTtsInstance || kokoroState.status!=='idle')return;
  if(!state||!state.profile||!state.profile.auraAudio||state.profile.auraSpeechEngine==='browser')return;
  const worker=spawnKokoroWorker(false);
  if(!worker)return;
  try{worker.postMessage({type:'warmup'});}catch(e){}
}

async function playInstantPreviewClip(voiceId,rate,pitchSt,seq){
  const uri=await fetchKokoroPreviewUri(voiceId);
  if(seq!==kokoroSpeakSeq)return true;
  if(!uri)return false;
  const safeRate=Math.max(0.5,Math.min(2.0,+rate||1.0));
  const safePitch=Math.max(-6,Math.min(6,parseFloat(pitchSt)||0));

  if(Math.abs(safePitch)<0.05 && typeof Audio!=='undefined'){
    const htmlOk=await new Promise(resolve=>{
      try{
        const audio=new Audio(uri);
        try{audio.playbackRate=safeRate;}catch(e){}
        try{audio.preservesPitch=true;audio.mozPreservesPitch=true;audio.webkitPreservesPitch=true;}catch(e){}
        activeAuraHtmlAudio=audio;
        setSpeakingUI(true);
        let settled=false;
        const finish=ok=>{
          if(settled)return;
          settled=true;
          if(activeAuraHtmlAudio===audio){
            activeAuraHtmlAudio=null;
            if(seq===kokoroSpeakSeq)setSpeakingUI(false);
          }
          resolve(ok);
        };
        audio.onended=()=>finish(true);
        audio.onerror=()=>finish(false);
        const p=audio.play();
        if(p && typeof p.catch==='function')p.catch(()=>finish(false));
      }catch(e){resolve(false);}
    });
    if(htmlOk || seq!==kokoroSpeakSeq)return true;
  }

  try{
    let audioBuf=kokoroPreviewBufCache.get(voiceId);
    const ctx=ensureAudioCtx();
    if(!ctx)return false;
    if(!audioBuf){
      const comma=uri.indexOf(',');
      const b64=comma>=0?uri.slice(comma+1):uri;
      const bin=atob(b64);
      const bytes=new Uint8Array(bin.length);
      for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
      audioBuf=await ctx.decodeAudioData(bytes.buffer);
      if(kokoroPreviewBufCache.size>=8){
        const oldest=kokoroPreviewBufCache.keys().next().value;
        kokoroPreviewBufCache.delete(oldest);
      }
      kokoroPreviewBufCache.set(voiceId,audioBuf);
    }
    if(seq!==kokoroSpeakSeq)return true;
    if(ctx.state==='suspended')await ctx.resume().catch(()=>{});
    if(seq!==kokoroSpeakSeq)return true;
    return await new Promise(resolve=>{
      try{if(activeAuraAudioSource){activeAuraAudioSource.stop();activeAuraAudioSource.disconnect();}}catch(e){}
      const src=ctx.createBufferSource();
      src.buffer=audioBuf;
      if(src.playbackRate)src.playbackRate.value=safeRate;
      if(src.detune)src.detune.value=safePitch*100;
      src.connect(ctx.destination);
      activeAuraAudioSource=src;
      setSpeakingUI(true);
      src.onended=()=>{
        if(activeAuraAudioSource===src){
          activeAuraAudioSource=null;
          if(seq===kokoroSpeakSeq)setSpeakingUI(false);
        }
        resolve(true);
      };
      src.start(0);
    });
  }catch(e){
    return false;
  }
}

function setSpeakingUI(on){
  auraState.speaking=!!on;
  if(!on)auraState.previewingVoiceId=null;
  document.querySelectorAll('.aura-avatar-btn').forEach(el=>el.classList.toggle('is-speaking',!!on));
  document.querySelectorAll('.voice-card[data-voice]').forEach(el=>{
    el.classList.toggle('is-playing',!!on && el.dataset.voice===auraState.previewingVoiceId);
  });
  const stopBtn=$('#studioStopBtn');
  if(stopBtn)stopBtn.disabled=!on;
}

function stopAuraSpeech(){
  const canceled=kokoroSpeakSeq;
  kokoroSpeakSeq++;
  const hadPending=kokoroPendingJobs.size>0;
  if(hadPending){
    const jobs=Array.from(kokoroPendingJobs.values());
    kokoroPendingJobs.clear();
    jobs.forEach(job=>{try{job.resolve(null);}catch(e){}});
  }
  if(kokoroWorker && hadPending){
    try{kokoroWorker.postMessage({type:'cancel',seq:canceled});}catch(e){}
  }
  if(kokoroState.status==='generating'){
    kokoroState.status='ready';
    kokoroState.detail='Kokoro-JS · Ready';
    updateKokoroUI();
  }
  try{if(activeAuraAudioSource){activeAuraAudioSource.stop();activeAuraAudioSource.disconnect();}}catch(e){}
  activeAuraAudioSource=null;
  try{
    if(activeAuraHtmlAudio){
      activeAuraHtmlAudio.pause();
      activeAuraHtmlAudio.removeAttribute('src');
    }
  }catch(e){}
  activeAuraHtmlAudio=null;
  if(activeAuraBlobUrl){
    try{URL.revokeObjectURL(activeAuraBlobUrl);}catch(e){}
    activeAuraBlobUrl=null;
  }
  try{if('speechSynthesis' in window)window.speechSynthesis.cancel();}catch(e){}
  setSpeakingUI(false);
}

async function playKokoroRawAudio(rawAudio,pitchSt,seq){
  if(seq!==kokoroSpeakSeq || !rawAudio)return;
  const safePitch=Math.max(-6,Math.min(6,parseFloat(pitchSt)||0));

  async function playViaWebAudio(){
    if(seq!==kokoroSpeakSeq)return;
    const ctx=ensureAudioCtx();
    if(!ctx)throw new Error('No AudioContext');
    let audioBuf=null;
    if(rawAudio.audio && rawAudio.audio.length){
      const sr=rawAudio.sampling_rate||24000;
      const samples=Float32Array.from(rawAudio.audio);
      audioBuf=ctx.createBuffer(1,samples.length,sr);
      audioBuf.copyToChannel(samples,0);
    } else if(typeof rawAudio.toBlob==='function'){
      const ab=await rawAudio.toBlob().arrayBuffer();
      if(seq!==kokoroSpeakSeq)return;
      audioBuf=await ctx.decodeAudioData(ab);
    } else {
      throw new Error('Unsupported Kokoro audio payload');
    }
    if(seq!==kokoroSpeakSeq)return;
    if(ctx.state==='suspended')await ctx.resume().catch(()=>{});
    if(seq!==kokoroSpeakSeq)return;
    return new Promise(resolve=>{
      try{if(activeAuraAudioSource){activeAuraAudioSource.stop();activeAuraAudioSource.disconnect();}}catch(e){}
      const src=ctx.createBufferSource();
      src.buffer=audioBuf;
      if(src.detune)src.detune.value=safePitch*100;
      src.connect(ctx.destination);
      activeAuraAudioSource=src;
      setSpeakingUI(true);
      src.onended=()=>{
        if(activeAuraAudioSource===src){
          activeAuraAudioSource=null;
          if(seq===kokoroSpeakSeq)setSpeakingUI(false);
        }
        resolve();
      };
      src.start(0);
    });
  }

  if(Math.abs(safePitch)<0.05 && typeof rawAudio.toBlob==='function' && typeof HTMLAudioElement!=='undefined'){
    const blob=rawAudio.toBlob();
    const url=URL.createObjectURL(blob);
    if(activeAuraBlobUrl){try{URL.revokeObjectURL(activeAuraBlobUrl);}catch(e){}}
    activeAuraBlobUrl=url;
    const audio=new Audio(url);
    activeAuraHtmlAudio=audio;
    setSpeakingUI(true);
    return new Promise(resolve=>{
      let settled=false;
      const cleanup=()=>{
        if(settled)return;
        settled=true;
        if(activeAuraHtmlAudio===audio){
          activeAuraHtmlAudio=null;
          if(seq===kokoroSpeakSeq)setSpeakingUI(false);
        }
        if(activeAuraBlobUrl===url){
          try{URL.revokeObjectURL(url);}catch(e){}
          activeAuraBlobUrl=null;
        }
        resolve();
      };
      audio.onended=cleanup;
      audio.onerror=()=>{
        cleanup();
        playViaWebAudio().catch(()=>{setSpeakingUI(false);resolve();});
      };
      const p=audio.play();
      if(p && typeof p.catch==='function'){
        p.catch(()=>{
          if(activeAuraHtmlAudio===audio)activeAuraHtmlAudio=null;
          if(activeAuraBlobUrl===url){
            try{URL.revokeObjectURL(url);}catch(e){}
            activeAuraBlobUrl=null;
          }
          playViaWebAudio().then(resolve).catch(()=>{setSpeakingUI(false);resolve();});
        });
      }
    });
  }

  return playViaWebAudio();
}

function speakBrowserNatural(clean,voiceId,rate,pitchSt,emotion){
  if(!('speechSynthesis' in window))return;
  try{
    window.speechSynthesis.cancel();
    const utt=new SpeechSynthesisUtterance(clean);
    const voices=getNaturalBrowserVoices();
    const prefName=state.profile&&state.profile.auraVoiceName;
    let chosen=voices.find(v=>v.name===prefName);
    if(!chosen){
      const kv=getKokoroVoiceMeta(voiceId);
      const wantMale=kv.gender==='Male';
      const wantAccent=kv.accent==='UK'?/en-gb/i:/en-us/i;
      const genderRe=wantMale?MALE_NATURAL_RE:FEMALE_NATURAL_RE;
      chosen=voices.find(v=>wantAccent.test(v.lang||'')&&genderRe.test(v.name||''))
        || voices.find(v=>genderRe.test(v.name||''))
        || voices.find(v=>wantAccent.test(v.lang||''))
        || voices[0];
    }
    if(chosen)utt.voice=chosen;
    const isMaleVoice=chosen&&MALE_NATURAL_RE.test(chosen.name||'');
    const emVal=(emotion===undefined||emotion===null)?50:+emotion;
    const emOffset=(emVal-50)*0.002;
    const basePitch=isMaleVoice?0.94:1.02;
    utt.rate=Math.max(0.5,Math.min(2.0,+rate||1.0));
    utt.pitch=Math.max(0.5,Math.min(1.8,basePitch+((parseFloat(pitchSt)||0)*0.08)+emOffset));
    utt.onstart=()=>setSpeakingUI(true);
    utt.onend=utt.onerror=()=>setSpeakingUI(false);
    window.speechSynthesis.speak(utt);
  }catch(e){setSpeakingUI(false);}
}

async function speakWithKokoroTTS(clean,selectedVoiceId,rate,pitchSt,emotion,seq){
  const safeRate=Math.max(0.5,Math.min(2.0,+rate||1.0));
  const cacheKey=selectedVoiceId+'|'+safeRate.toFixed(2)+'|'+clean;
  try{
    if(kokoroAudioCache.has(cacheKey)){
      await playKokoroRawAudio(kokoroAudioCache.get(cacheKey),pitchSt,seq);
      return;
    }
    setSpeakingUI(true);
    let audio=null;
    if(kokoroTtsInstance){
      const genOpts=Math.abs(safeRate-1.0)<0.02?{voice:selectedVoiceId}:{voice:selectedVoiceId,speed:safeRate};
      audio=await kokoroTtsInstance.generate(clean,genOpts);
    } else {
      audio=await generateWithKokoroWorker(clean,selectedVoiceId,safeRate,seq,cacheKey);
    }
    if(!audio || seq!==kokoroSpeakSeq)return;
    const cached=(audio.audio && audio.audio.length)
      ? {audio:audio.audio,sampling_rate:audio.sampling_rate||24000}
      : audio;
    if(!kokoroAudioCache.has(cacheKey)){
      if(kokoroAudioCache.size>=16){
        const oldest=kokoroAudioCache.keys().next().value;
        kokoroAudioCache.delete(oldest);
      }
      kokoroAudioCache.set(cacheKey,cached);
    }
    await playKokoroRawAudio(cached,pitchSt,seq);
  }catch(e){
    if(seq!==kokoroSpeakSeq)return;
    setSpeakingUI(false);
    speakBrowserNatural(clean,selectedVoiceId,safeRate,pitchSt,emotion);
  }
}

function speakAura(text,opts){
  opts=opts||{};
  if(!opts.force && (!state.profile||!state.profile.auraAudio))return;
  const clean=String(text||'').replace(/\*\*/g,'').replace(/[•✓▶]/g,'').trim();
  if(!clean)return;
  stopAuraSpeech();
  ensureAudioCtx();
  const seq=kokoroSpeakSeq;
  if(opts.previewVoiceId)auraState.previewingVoiceId=opts.previewVoiceId;
  const prof=state.profile||{};
  const selectedVoiceId=getKokoroVoiceMeta(opts.voiceId||getSelectedKokoroVoiceId()).id;
  const rate=opts.rate!=null?+opts.rate:(+prof.auraVoiceRate||1.0);
  const pitchSt=opts.pitch!=null?+opts.pitch:(prof.auraVoicePitch!=null?+prof.auraVoicePitch:0);
  const emotion=opts.emotion!=null?+opts.emotion:(prof.auraVoiceEmotion!=null?+prof.auraVoiceEmotion:50);
  const engine=opts.engine||(prof.auraSpeechEngine==='browser'?'browser':'kokoro');
  if(engine==='browser'){
    speakBrowserNatural(clean,selectedVoiceId,rate,pitchSt,emotion);
    return;
  }
  speakWithKokoroTTS(clean,selectedVoiceId,rate,pitchSt,emotion,seq);
}

function previewStudioVoice(voiceId,customText){
  const kv=getKokoroVoiceMeta(voiceId||getSelectedKokoroVoiceId());
  if(customText){
    speakAura(customText,{force:true,voiceId:kv.id,previewVoiceId:kv.id});
    return kv;
  }
  stopAuraSpeech();
  ensureAudioCtx();
  const seq=kokoroSpeakSeq;
  auraState.previewingVoiceId=kv.id;
  setSpeakingUI(true);
  const prof=state.profile||{};
  const rate=+prof.auraVoiceRate||1.0;
  const pitchSt=prof.auraVoicePitch!=null?+prof.auraVoicePitch:0;
  playInstantPreviewClip(kv.id,rate,pitchSt,seq).then(ok=>{
    if(!ok && seq===kokoroSpeakSeq){
      speakAura(kv.sample,{force:true,voiceId:kv.id,previewVoiceId:kv.id});
    }
  }).catch(()=>{
    if(seq===kokoroSpeakSeq){
      speakAura(kv.sample,{force:true,voiceId:kv.id,previewVoiceId:kv.id});
    }
  });
  return kv;
}

function spawnWaterRipples(){
  document.querySelectorAll('.aura-img-wrap').forEach(wrap=>{
    wrap.classList.remove('is-rippling');
    void wrap.offsetWidth;
    wrap.classList.add('is-rippling');
    setTimeout(()=>wrap.classList.remove('is-rippling'),850);
  });
  document.querySelectorAll('.aura-ripple-layer').forEach(layer=>{
    for(let i=0;i<3;i++){
      const ring=document.createElement('span');
      ring.className='water-ripple';
      ring.style.animationDelay=(i*170)+'ms';
      layer.appendChild(ring);
      setTimeout(()=>{if(ring.parentNode)ring.parentNode.removeChild(ring);},1350);
    }
  });
}

function generateAuraReadout(trigger,ctx){
  const k=dkey(),n=slotNow(),prof=state.profile||{},name=prof.name||'friend';
  const cur=n.cur,mDone=(state.morningDone[k]||{}).done;
  const pct=n.totalCount?Math.round(n.doneCount/n.totalCount*100):0;
  const prot=state.protein[k]||0,pTarget=prof.proteinTarget||180;
  const over=n.overdue||[];

  if(trigger==='in_progress' && ctx){
    return {
      mood:'yellow',
      headline:`Locked in & executing: "${clip(ctx.title,38)}" (Yellow · In Progress).`,
      body:`I turned this focus active for you, ${name}. Single-task on the next concrete step—tap Complete when finished or ask me if you hit friction.`
    };
  }
  if(trigger==='complete' && ctx){
    const nxtText=n.next?`Up next at ${fmtMin(slotMin(n.next))}: "${n.next.title}".`:'You cleared your remaining blocks!';
    return {
      mood:'green',
      headline:`Nice lock-in, ${name} — "${clip(ctx.title,40)}" complete.`,
      body:`You're at ${n.doneCount} of ${n.totalCount} blocks (${pct}%) today. ${nxtText} Keep that calm momentum rolling.`
    };
  }
  if(trigger==='postpone' && ctx){
    return {
      mood:'yellow',
      headline:`Adjusted without guilt — shifted "${clip(ctx.title,34)}" +30m.`,
      body:`No spirals. Take a 2-minute breath or water reset, then lock onto your immediate block at ${fmtMin(slotMin(cur))}.`
    };
  }
  if(trigger==='missed' && ctx){
    return {
      mood:'yellow',
      headline:`Released "${clip(ctx.title,38)}" so you can win right now.`,
      body:`One missed block doesn't define today. Your fresh immediate focus is "${cur.title}" — start with just 120 seconds.`
    };
  }
  if(trigger==='upcoming' && ctx){
    return {
      mood:'indigo',
      headline:`Heads up, ${name}: "${clip(ctx.title,38)}" starts in ${ctx.minsLeft} min.`,
      body:`Wrap up your current thought, take a sip of water, and glide into ${ctx.title} at ${fmtMin(slotMin(ctx))}.`
    };
  }
  if(trigger==='overdue' && over.length){
    return {
      mood:'red',
      headline:`Gentle check-in: "${clip(over[0].title,40)}" is waiting on you.`,
      body:`You have ${over.length} overdue item${over.length>1?'s':''}. Start it now (▶ In Progress), mark Complete, postpone +30m, or Skip cleanly.`
    };
  }
  if(trigger==='idle'){
    if(cur&&cur.isInProgress){
      return {
        mood:'yellow',
        headline:`Checking in on "${clip(cur.title,38)}", ${name}.`,
        body:`You marked this In Progress earlier—how is it moving? Finish the step, mark ✓ Complete, or ask me to break it smaller.`
      };
    }
    return {
      mood:'red',
      headline:`Still with me, ${name}? Let's catch your focus right here.`,
      body:`Before distraction pulls you into a feed, let's do the first 2 minutes of "${cur.title}". Tap In Progress when you begin.`
    };
  }

  // Default / 'tap' / 'init' dynamic time-of-day voice
  if(cur&&cur.isInProgress){
    return {
      mood:'yellow',
      headline:`Currently In Progress (${fmtMin(nowMin())}): "${clip(cur.title,38)}".`,
      body:`${n.doneCount} of ${n.totalCount} blocks done (${pct}%) · Protein ${prot}g/${pTarget}g. Stay steady inside this active block and tap Complete when done.`
    };
  }
  if(!mDone && nowMin()<720){
    return {
      mood:'indigo',
      headline:`Good morning, ${name}. Let's ground your mind before the world pulls at you.`,
      body:`Complete your 2-minute Morning Ignition ritual first (${n.doneCount}/${n.totalCount} blocks locked). I'm right here beside you all day.`
    };
  }
  if(over.length){
    return {
      mood:'red',
      headline:`Eyes here, ${name} — ${over.length} block${over.length>1?'s':''} slipped past schedule.`,
      body:`Your top waiting item is "${over[0].title}". Start it as In Progress, finish it now, push +30m, or Skip to reclaim your focus.`
    };
  }
  if(pct>=100){
    return {
      mood:'green',
      headline:`Full sweep complete, ${name}! All ${n.totalCount} blocks locked in.`,
      body:`Protein stands at ${prot}g/${pTarget}g. Unplug your screen, enjoy your family tonight, and rest deeply.`
    };
  }
  return {
    mood:'indigo',
    headline:n.before
      ? `Ready for ${fmtMin(slotMin(cur))}, ${name} — "${clip(cur.title,40)}".`
      : `Right now (${fmtMin(nowMin())}): Lock in on "${clip(cur.title,38)}".`,
    body:`${n.doneCount} of ${n.totalCount} blocks done (${pct}%) · Protein ${prot}g/${pTarget}g. Hover any orb to preview or click to dive into that topic.`
  };
}

function triggerAuraReadout(trigger,ctx,opts){
  opts=opts||{};
  const ro=generateAuraReadout(trigger,ctx);
  auraState.lastReadout=ro;
  auraState.lastTrigger=trigger;

  const hd=$('#auraHeadline'),msg=$('#auraMessage'),card=$('#auraDialogueCard');
  if(hd)hd.textContent=ro.headline;
  if(msg)msg.textContent=ro.body;
  if(card){
    card.dataset.mood=ro.mood;
  }
  if(opts.ripple)spawnWaterRipples();
  if(opts.chime)playAuraChime(opts.chimeKind||trigger);
  if(opts.speak && state.profile && state.profile.auraAudio){
    speakAura(ro.headline+'. '+ro.body);
  } else if(opts.forceSpeak){
    speakAura(ro.headline+'. '+ro.body,{force:true});
  }
  return ro;
}

function startAuraWatcher(){
  if(auraWatcherTimer)clearInterval(auraWatcherTimer);
  auraWatcherTimer=setInterval(()=>{
    if(!currentUser || !state.profile || !state.profile.auraReminders)return;
    const k=dkey(),n=slotNow(),nowM=nowMin(),nowTs=Date.now();
    // Hard-cap reminder cadence at 10 minutes max
    const remindMins=Math.min(10,Math.max(1,+state.profile.auraReminderMins||10));
    const remindMs=remindMins*60000;
    const ck=state.checks[k]||{},missMap=(state.missed&&state.missed[k])||{};

    // 1. Check upcoming block within 5 minutes
    const soon=n.list.find(s=>{
      if(ck[s.id]||missMap[s.id])return false;
      const diff=slotMin(s)-nowM;
      return diff>0 && diff<=5 && !auraPingLog.upcoming[k+':'+s.id];
    });
    if(soon){
      auraPingLog.upcoming[k+':'+soon.id]=true;
      const minsLeft=slotMin(soon)-nowM;
      const ro=triggerAuraReadout('upcoming',{title:soon.title,minsLeft,t:soon.t},{speak:true,ripple:true,chime:true,chimeKind:'alert'});
      notifyUser('Aura Reminder',ro.headline);
      return;
    }

    // 2. Check overdue tasks or prolonged inactivity while app is open (every <=10 min)
    const idleMs=nowTs-lastUserActivityTs;
    const hasOpenOverdue=n.overdue && n.overdue.length>0;
    const activeOpen=!n.before && n.cur && !ck[n.cur.id] && !missMap[n.cur.id];

    if(hasOpenOverdue && (nowTs-auraPingLog.overdueAt)>=remindMs){
      auraPingLog.overdueAt=nowTs;
      const ro=triggerAuraReadout('overdue',n.overdue[0],{speak:true,ripple:true,chime:true,chimeKind:'alert'});
      notifyUser('Aura Focus Check',ro.headline);
      return;
    }

    if(document.visibilityState==='visible' && activeOpen && idleMs>=remindMs && (nowTs-auraPingLog.idleAt)>=remindMs){
      auraPingLog.idleAt=nowTs;
      const ro=triggerAuraReadout('idle',null,{speak:true,ripple:true,chime:true,chimeKind:'alert'});
      toast('Aura: '+ro.headline);
    }
  },30000);
}

/* ---------- Progression Actions (Complete / In Progress / Postpone / Missed) ---------- */
function completeSlot(slotId){
  const k=dkey(),c=state.checks[k]=state.checks[k]||{};
  const wasDone=!!c[slotId];
  c[slotId]=!wasDone;
  if(c[slotId]){
    if(state.inProgress&&state.inProgress[k])delete state.inProgress[k][slotId];
    if(state.missed&&state.missed[k])delete state.missed[k][slotId];
    if(state.postponed&&state.postponed[k])delete state.postponed[k][slotId];
  }
  const slot=(buildDaySchedule(selectedDateStr).find(x=>x.id===slotId))||(SLOTS.find(x=>x.id===slotId))||{title:'Activity'};
  save();
  if(c[slotId]){
    const ro=triggerAuraReadout('complete',slot,{speak:true,chime:true,chimeKind:'complete'});
    toast(ro.headline);
  }
  render();
  if(c[slotId])spawnWaterRipples();
}

function toggleInProgressSlot(slotId){
  const k=dkey();
  state.inProgress=state.inProgress||{};
  const map=state.inProgress[k]=state.inProgress[k]||{};
  const nowActive=!map[slotId];
  if(nowActive){
    map[slotId]=true;
    if(state.checks[k])delete state.checks[k][slotId];
    if(state.missed&&state.missed[k])delete state.missed[k][slotId];
  } else {
    delete map[slotId];
  }
  const slot=(buildDaySchedule(selectedDateStr).find(x=>x.id===slotId))||(state.customSlots.find(x=>x.id===slotId))||(SLOTS.find(x=>x.id===slotId))||{title:'Activity'};
  save();
  if(nowActive){
    const ro=triggerAuraReadout('in_progress',slot,{speak:true,chime:true,chimeKind:'tap'});
    toast(ro.headline);
  } else {
    triggerAuraReadout('init',null,{speak:false});
    toast('Paused active execution on "'+slot.title+'".');
  }
  render();
  if(nowActive)spawnWaterRipples();
}

function postponeSlot(slotId,minsDelta){
  const delta=minsDelta||30,k=dkey();
  state.postponed=state.postponed||{};
  const map=state.postponed[k]=state.postponed[k]||{};
  map[slotId]={shiftMins:((map[slotId]&&map[slotId].shiftMins)||0)+delta};
  if(state.missed&&state.missed[k])delete state.missed[k][slotId];
  if(state.inProgress&&state.inProgress[k])delete state.inProgress[k][slotId];
  const slot=(state.customSlots.find(x=>x.id===slotId))||(SLOTS.find(x=>x.id===slotId))||{title:'Activity'};
  save();
  const ro=triggerAuraReadout('postpone',slot,{speak:true,chime:true});
  render();
  spawnWaterRipples();
  toast(ro.headline);
}

function markMissedSlot(slotId){
  const k=dkey();
  if(state.checks[k])delete state.checks[k][slotId];
  if(state.inProgress&&state.inProgress[k])delete state.inProgress[k][slotId];
  state.missed=state.missed||{};
  const map=state.missed[k]=state.missed[k]||{};
  map[slotId]=true;
  const slot=(state.customSlots.find(x=>x.id===slotId))||(SLOTS.find(x=>x.id===slotId))||{title:'Activity'};
  save();
  const ro=triggerAuraReadout('missed',slot,{speak:true,chime:true});
  render();
  spawnWaterRipples();
  toast(ro.headline);
}

/* ---------- 3-Dot Activity Block Menu Modal (Edit Content, Day/Frequency, Move & Share) ---------- */
function openSlotMenuModal(slotId){
  const dayList=buildDaySchedule(selectedDateStr);
  const rendered=dayList.find(x=>x.id===slotId);
  let raw=state.customSlots.find(x=>x.id===slotId);

  if(!raw && rendered){
    raw={
      id:rendered.id,
      t:rendered.t,
      dur:rendered.dur||45,
      days:[0,1,2,3,4,5,6],
      title:rendered.title,
      detail:rendered.detail,
      agent:rendered.agent||'anchor',
      isAutoFill:true
    };
  }
  if(!raw)return;

  let draftDays=Array.isArray(raw.days)?raw.days.slice():[0,1,2,3,4,5,6];
  const stMin=slotMin(rendered||raw);
  const d=new Date(),ymd=d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());
  const enMin=stMin+(raw.dur||45);
  const gcalDates=`${ymd}T${pad(Math.floor(stMin/60))}${pad(stMin%60)}00/${ymd}T${pad(Math.floor(enMin/60))}${pad(enMin%60)}00`;
  const shareTitle=(rendered?rendered.title:raw.title);
  const shareDetail=(rendered?rendered.detail:raw.detail);
  const shareSummary=`${shareTitle} (${fmtMin(stMin)} · ${fmtFreq(draftDays,raw.specificDate)}) — ${shareDetail}`;
  const gcalUrl=`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('[Life Lock In] '+shareTitle)}&details=${encodeURIComponent(shareDetail)}&dates=${gcalDates}`;

  function paintSlotModal(){
    const root=$('#modalRoot');
    root.innerHTML=`
      <div class="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="slModalTitle">
          <div class="hd">
            <div>
              <p class="eyebrow">Activity Block Options · ${esc(fmtMin(stMin))}</p>
              <h2 id="slModalTitle">Edit, Frequency &amp; Share</h2>
            </div>
            <button class="btn sm" type="button" data-act="close-modal">Close</button>
          </div>

          ${rendered&&rendered.isAutoFill?`
            <div class="card sun">
              <div class="hd">
                <div>
                  <b>Auto-Filled Logical Activity</b>
                  <p class="hint small">${raw.origTitle?`Filling in while "${esc(raw.origTitle)}" is off on ${DAY_NAMES[selectedDayIdx]}.`:'Automatically filling an open calendar window.'}</p>
                </div>
                <button class="btn sm" type="button" id="swapLogicalBtn">↻ Swap Activity</button>
              </div>
            </div>
          `:''}

          <div class="card">
            <span class="lab">1. Edit Activity Content &amp; Time</span>
            <div>
              <label class="lab" for="slTitle">Activity Title</label>
              <input type="text" id="slTitle" value="${esc(raw.title)}">
            </div>
            <div class="grid-3" style="gap:10px">
              <div>
                <label class="lab" for="slTime">Start Time</label>
                <input type="time" id="slTime" value="${esc(raw.t)}">
              </div>
              <div>
                <label class="lab" for="slDur">Duration (mins)</label>
                <input type="number" id="slDur" value="${esc(raw.dur||45)}" min="10" max="360" step="5">
              </div>
              <div>
                <label class="lab" for="slAgent">Domain / Agent</label>
                <select id="slAgent">
                  ${Object.keys(AG).filter(k=>k!=='chief'&&k!=='aura').map(k=>`<option value="${k}" ${raw.agent===k?'selected':''}>${esc(AG[k].name)} (${esc(clip(AG[k].role,22))})</option>`).join('')}
                </select>
              </div>
            </div>
            <div>
              <label class="lab" for="slDetail">Details &amp; Coaching Notes</label>
              <textarea id="slDetail" rows="2">${esc(raw.detail)}</textarea>
            </div>
          </div>

          <div class="card">
            <div class="hd">
              <span class="lab" style="margin:0">2. Modify Day &amp; Frequency (${esc(fmtFreq(draftDays))})</span>
              <span class="hint small">Unchecked days auto-fill with a logical activity</span>
            </div>
            <div class="row">
              <button class="btn sm" type="button" data-freq-preset="0,1,2,3,4,5,6">Every Day</button>
              <button class="btn sm" type="button" data-freq-preset="1,2,3,4,5">Weekdays (No Weekend Trading)</button>
              <button class="btn sm" type="button" data-freq-preset="2,4,6">Tue / Thu / Sat (DIY)</button>
              <button class="btn sm" type="button" data-freq-preset="1,3,5">Mon / Wed / Fri</button>
              <button class="btn sm" type="button" data-freq-preset="0,6">Weekends Only</button>
            </div>
            <div class="day-bar">
              ${DAY_NAMES.map((dn,i)=>{
                const on=draftDays.indexOf(i)>=0;
                return `<button type="button" class="${on?'on':''}" data-toggle-day="${i}">${on?'✓ ':''}${dn}</button>`;
              }).join('')}
            </div>
            ${!raw.isObligation?`
              <div>
                <label class="lab" for="slFallback">Off-Day Logical Substitute Activity (Optional)</label>
                <input type="text" id="slFallback" value="${esc((raw.fallback&&raw.fallback.title)||'')}" placeholder="Leave blank for Aura’s smart time-of-day activity">
              </div>
            `:''}
          </div>

          <div class="card soft">
            <span class="lab">3. Share Event</span>
            <div class="row">
              <button class="btn sm solid" type="button" id="slNativeShareBtn">Share / Send Invite</button>
              <a class="btn sm" href="${gcalUrl}" target="_blank" rel="noopener">Google Calendar ↗</a>
              <a class="btn sm" href="sms:?&body=${encodeURIComponent(shareSummary)}">Apple Messages</a>
              <a class="btn sm" href="https://wa.me/?text=${encodeURIComponent(shareSummary)}" target="_blank" rel="noopener">WhatsApp ↗</a>
              <a class="btn sm" href="https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent('Event: '+shareTitle)}&body=${encodeURIComponent(shareSummary)}" target="_blank" rel="noopener">Gmail ↗</a>
              <button class="btn sm" type="button" id="slCopyShareBtn">Copy Details</button>
            </div>
          </div>

          <div class="row" style="justify-content:space-between">
            <button class="btn sm" type="button" id="slDeleteBtn" style="color:var(--crit)">Remove Block</button>
            <div class="row">
              <button class="btn" type="button" data-act="close-modal">Cancel</button>
              <button class="btn solid" type="button" id="slSaveBtn">Save &amp; Refresh Calendar</button>
            </div>
          </div>
        </div>
      </div>`;

    const swapBtn=$('#swapLogicalBtn');
    if(swapBtn)swapBtn.onclick=()=>{
      const curIdx=GAP_POOL.findIndex(g=>g.title===$('#slTitle').value);
      const nextG=GAP_POOL[(curIdx+1)%GAP_POOL.length];
      $('#slTitle').value=nextG.title;
      $('#slDetail').value=nextG.detail;
      $('#slAgent').value=nextG.agent;
      toast('Swapped to: '+nextG.title);
    };

    root.querySelectorAll('[data-freq-preset]').forEach(btn=>{
      btn.onclick=()=>{
        raw.title=$('#slTitle').value;
        raw.t=$('#slTime').value;
        raw.dur=+$('#slDur').value||45;
        raw.agent=$('#slAgent').value;
        raw.detail=$('#slDetail').value;
        draftDays=btn.dataset.freqPreset.split(',').map(Number);
        paintSlotModal();
      };
    });

    root.querySelectorAll('[data-toggle-day]').forEach(btn=>{
      btn.onclick=()=>{
        raw.title=$('#slTitle').value;
        raw.t=$('#slTime').value;
        raw.dur=+$('#slDur').value||45;
        raw.agent=$('#slAgent').value;
        raw.detail=$('#slDetail').value;
        const dNum=+btn.dataset.toggleDay;
        const idx=draftDays.indexOf(dNum);
        if(idx>=0)draftDays.splice(idx,1);
        else draftDays.push(dNum);
        draftDays.sort();
        paintSlotModal();
      };
    });

    $('#slNativeShareBtn').onclick=()=>{
      if(navigator.share){
        navigator.share({title:shareTitle,text:shareSummary}).catch(()=>{});
      } else {
        copyText(shareSummary,'Event details copied to clipboard to share!');
      }
    };
    $('#slCopyShareBtn').onclick=()=>copyText(shareSummary,'Copied event details to clipboard!');

    $('#slDeleteBtn').onclick=()=>{
      state.customSlots=state.customSlots.filter(x=>x.id!==raw.id);
      save();
      root.innerHTML='';
      render();
      toast('Block removed. Calendar refreshed to fill any open gap with a logical activity.');
    };

    $('#slSaveBtn').onclick=()=>{
      const oldT=raw.t;
      const newT=$('#slTime').value||raw.t;
      const newTitle=$('#slTitle').value.trim()||raw.title;
      const newDur=+$('#slDur').value||45;
      const newAgent=$('#slAgent').value;
      const newDetail=$('#slDetail').value.trim();
      const fbEl=$('#slFallback');
      const fbTitle=fbEl?fbEl.value.trim():'';

      let target=state.customSlots.find(x=>x.id===raw.id);
      if(!target){
        target={id:'custom_'+rid()};
        state.customSlots.push(target);
      }
      target.title=newTitle;
      target.t=newT;
      target.dur=newDur;
      target.agent=newAgent;
      target.detail=newDetail;
      target.days=draftDays.slice();
      target.isObligation=(newAgent==='personal')||!!raw.isObligation;
      if(fbTitle){
        target.fallback={title:fbTitle,detail:'Custom substitute activity when '+newTitle+' is off.',agent:'anchor'};
      }

      let refilledMsg='';
      if(oldT && oldT!==newT && Math.abs(mins(oldT)-mins(newT))>=30){
        const occupied=state.customSlots.some(x=>x.id!==target.id && Math.abs(mins(x.t)-mins(oldT))<30);
        if(!occupied){
          const fill=pickLogicalFill(mins(oldT),target);
          state.customSlots.push({
            id:'refill_'+rid(),
            t:oldT,
            dur:45,
            days:[0,1,2,3,4,5,6],
            title:fill.title,
            detail:fill.detail+' (Auto-filled after moving "'+newTitle+'" to '+fmtMin(mins(newT))+')',
            agent:fill.agent
          });
          refilledMsg=' & filled '+fmtMin(mins(oldT))+' with "'+fill.title+'"';
        }
      }

      state.customSlots.sort((a,b)=>mins(a.t)-mins(b.t));
      save();
      root.innerHTML='';
      render();
      toast('Saved "'+newTitle+'" ('+fmtFreq(target.days)+')'+refilledMsg+'!');
    };
  }

  paintSlotModal();
}

/* ---------- Block Time for Personal Obligations Outside of App ---------- */
function openBlockTimeModal(){
  const root=$('#modalRoot');
  let obDays=[selectedDayIdx];
  function paintObModal(draft){
    draft=draft||{title:'',t:'10:00',dur:60,detail:'External personal obligation — agent tasks paused during this window.',mode:'today'};
    root.innerHTML=`
      <div class="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="obModalTitle">
          <div class="hd">
            <div>
              <p class="eyebrow">External Calendar Guardrail</p>
              <h2 id="obModalTitle">Block Time for Personal Obligation</h2>
            </div>
            <button class="btn sm" type="button" data-act="close-modal">Close</button>
          </div>
          <p class="hint">Block out time for doctor appointments, kids’ school events, errands, golf tee times, or personal commitments outside the app. Aura will automatically shift overlapping blocks around your obligation.</p>
          <div class="card sun">
            <div>
              <label class="lab" for="obTitle">Obligation / Appointment Name</label>
              <input type="text" id="obTitle" value="${esc(draft.title)}" placeholder="e.g., Doctor Appointment, Son’s School Event, Errands">
            </div>
            <div class="grid-2 equal" style="gap:10px">
              <div>
                <label class="lab" for="obTime">Start Time</label>
                <input type="time" id="obTime" value="${esc(draft.t)}">
              </div>
              <div>
                <label class="lab" for="obDur">Duration (Minutes)</label>
                <input type="number" id="obDur" value="${esc(draft.dur)}" min="15" max="480" step="15">
              </div>
            </div>
            <div>
              <label class="lab" for="obDetail">Location / Notes</label>
              <input type="text" id="obDetail" value="${esc(draft.detail)}" placeholder="Location or reminder note…">
            </div>
            <div>
              <label class="lab">Which Days?</label>
              <div class="row" style="margin-bottom:6px">
                <button class="btn sm" type="button" id="obTodayOnlyBtn">Selected Day (${DAY_NAMES[selectedDayIdx]})</button>
                <button class="btn sm" type="button" id="obWeekdaysBtn">Weekdays (Mon–Fri)</button>
                <button class="btn sm" type="button" id="obAllDaysBtn">Every Day</button>
              </div>
              <div class="day-bar">
                ${DAY_NAMES.map((dn,i)=>{
                  const on=obDays.indexOf(i)>=0;
                  return `<button type="button" class="${on?'on':''}" data-ob-day="${i}">${on?'✓ ':''}${dn}</button>`;
                }).join('')}
              </div>
            </div>
          </div>
          <div class="row" style="justify-content:flex-end">
            <button class="btn" type="button" data-act="close-modal">Cancel</button>
            <button class="btn solid" type="button" id="obSaveBtn">Lock Personal Obligation &amp; Refresh Schedule</button>
          </div>
        </div>
      </div>`;

    const curDraft=()=>({title:$('#obTitle').value,t:$('#obTime').value,dur:+$('#obDur').value||60,detail:$('#obDetail').value});
    $('#obTodayOnlyBtn').onclick=()=>{obDays=[selectedDayIdx];paintObModal(curDraft());};
    $('#obWeekdaysBtn').onclick=()=>{obDays=[1,2,3,4,5];paintObModal(curDraft());};
    $('#obAllDaysBtn').onclick=()=>{obDays=[0,1,2,3,4,5,6];paintObModal(curDraft());};
    root.querySelectorAll('[data-ob-day]').forEach(btn=>{
      btn.onclick=()=>{
        const dNum=+btn.dataset.obDay,idx=obDays.indexOf(dNum);
        if(idx>=0)obDays.splice(idx,1);else obDays.push(dNum);
        obDays.sort();
        paintObModal(curDraft());
      };
    });

    $('#obSaveBtn').onclick=()=>{
      const d=curDraft();
      if(!d.title.trim()){toast('Please enter a title for your personal obligation.');return;}
      state.customSlots.push({
        id:'ob_'+rid(),
        t:d.t||'10:00',
        dur:d.dur||60,
        days:obDays.length?obDays.slice():[selectedDayIdx],
        title:d.title.trim(),
        detail:d.detail.trim()||'Blocked personal obligation outside of app.',
        agent:'personal',
        isObligation:true
      });
      state.customSlots.sort((a,b)=>mins(a.t)-mins(b.t));
      save();
      root.innerHTML='';
      render();
      toast('Blocked '+fmtMin(mins(d.t))+' for "'+d.title.trim()+'" and adjusted overlapping blocks!');
    };
  }
  paintObModal();
}

/* ---------- Universal '+' Quick Schedule Modal (Today's Agenda or Specific Future Date/Time) ---------- */
function openQuickScheduleModal(opts){
  opts=opts||{};
  const root=$('#modalRoot');if(!root)return;
  const nM=nowMin();
  const roundedNow=minToHHMM(Math.min(1380,Math.ceil(nM/15)*15));
  const tomorrow=addDaysYmd(dkey(),1);
  let mode='today';
  let selTime=opts.defaultTime||roundedNow||'17:30';
  let selDate=tomorrow;
  let recurring=false;
  let recDays=[parseYmd(selDate).getDay()];
  let title=opts.title||'Scheduled Activity';
  let detail=opts.detail||'Scheduled directly with Aura.';
  let dur=+opts.dur||45;
  const agent=opts.agent||'anchor';

  function paintQs(){
    const todayStr=dkey();
    const soonTime=minToHHMM(Math.min(1395,nM+30));
    root.innerHTML=`
      <div class="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="qsTitle">
          <div class="hd">
            <div>
              <p class="eyebrow">Add to Agenda · ${esc((AG[agent]&&AG[agent].name)||'Aura')}</p>
              <h2 id="qsTitle">Schedule Option</h2>
            </div>
            <button class="btn sm" type="button" data-act="close-modal">Close</button>
          </div>
          <div>
            <label class="lab" for="qsName">Activity / Recipe / Exercise</label>
            <input type="text" id="qsName" value="${esc(title)}">
          </div>
          <div class="subtabs" style="margin-bottom:0">
            <button type="button" id="qsModeToday" aria-pressed="${mode==='today'}">Add to Today’s Agenda</button>
            <button type="button" id="qsModeFuture" aria-pressed="${mode==='future'}">Schedule Future Day / Time</button>
          </div>
          ${mode==='today'?`
            <div class="card soft">
              <span class="lab">Quick Time Pick (${esc(todayStr)})</span>
              <div class="row">
                <button class="btn sm ${selTime===roundedNow?'indigo':''}" type="button" data-qs-time="${roundedNow}">Right Now (${fmtMin(mins(roundedNow))})</button>
                <button class="btn sm ${selTime===soonTime?'indigo':''}" type="button" data-qs-time="${soonTime}">+30m (${fmtMin(mins(soonTime))})</button>
                <button class="btn sm ${selTime==='12:00'?'indigo':''}" type="button" data-qs-time="12:00">12:00 PM</button>
                <button class="btn sm ${selTime==='16:00'?'indigo':''}" type="button" data-qs-time="16:00">4:00 PM</button>
                <button class="btn sm ${selTime==='18:00'?'indigo':''}" type="button" data-qs-time="18:00">6:00 PM</button>
              </div>
              <div class="grid-2 equal" style="gap:10px">
                <div><label class="lab" for="qsTime">Exact Time</label><input type="time" id="qsTime" value="${esc(selTime)}"></div>
                <div><label class="lab" for="qsDur">Duration (mins)</label><input type="number" id="qsDur" value="${esc(dur)}" min="10" max="360" step="5"></div>
              </div>
            </div>
          `:`
            <div class="card soft">
              <div class="grid-3" style="gap:10px">
                <div><label class="lab" for="qsDate">Date</label><input type="date" id="qsDate" value="${esc(selDate)}" min="${todayStr}"></div>
                <div><label class="lab" for="qsTime">Time</label><input type="time" id="qsTime" value="${esc(selTime)}"></div>
                <div><label class="lab" for="qsDur">Duration (mins)</label><input type="number" id="qsDur" value="${esc(dur)}" min="10" max="360" step="5"></div>
              </div>
              <label class="row" style="cursor:pointer;margin-top:4px">
                <input type="checkbox" id="qsRec" ${recurring?'checked':''} style="width:18px;height:18px;accent-color:var(--indigo-bright)">
                <span><b>Repeat weekly on selected days</b> (otherwise one-time on ${esc(selDate)})</span>
              </label>
              ${recurring?`
                <div class="day-bar">
                  ${DAY_NAMES.map((dn,i)=>{
                    const on=recDays.indexOf(i)>=0;
                    return `<button type="button" class="${on?'on':''}" data-qs-day="${i}">${on?'✓ ':''}${dn}</button>`;
                  }).join('')}
                </div>
              `:''}
            </div>
          `}
          <div>
            <label class="lab" for="qsDetail">Notes</label>
            <input type="text" id="qsDetail" value="${esc(detail)}">
          </div>
          <div class="row" style="justify-content:flex-end">
            <button class="btn" type="button" data-act="close-modal">Cancel</button>
            <button class="btn indigo" type="button" id="qsSaveBtn">Add to ${mode==='today'?'Today’s Agenda':selDate}</button>
          </div>
        </div>
      </div>`;

    const capture=()=>{
      title=($('#qsName')&&$('#qsName').value)||title;
      selTime=($('#qsTime')&&$('#qsTime').value)||selTime;
      dur=+($('#qsDur')&&$('#qsDur').value)||dur;
      detail=($('#qsDetail')&&$('#qsDetail').value)||detail;
      if($('#qsDate'))selDate=$('#qsDate').value||selDate;
      if($('#qsRec'))recurring=$('#qsRec').checked;
    };
    $('#qsModeToday').onclick=()=>{capture();mode='today';paintQs();};
    $('#qsModeFuture').onclick=()=>{capture();mode='future';paintQs();};
    root.querySelectorAll('[data-qs-time]').forEach(btn=>{
      btn.onclick=()=>{capture();selTime=btn.dataset.qsTime;paintQs();};
    });
    const recEl=$('#qsRec');
    if(recEl)recEl.onchange=()=>{capture();paintQs();};
    root.querySelectorAll('[data-qs-day]').forEach(btn=>{
      btn.onclick=()=>{
        capture();
        const dn=+btn.dataset.qsDay,idx=recDays.indexOf(dn);
        if(idx>=0){if(recDays.length>1)recDays.splice(idx,1);}else recDays.push(dn);
        recDays.sort();
        paintQs();
      };
    });

    $('#qsSaveBtn').onclick=()=>{
      capture();
      const targetDateStr=(mode==='today')?todayStr:(selDate||tomorrow);
      const targetDateObj=parseYmd(targetDateStr);
      const cleanTitle=title.trim()||'Scheduled Block';
      const isRecur=(mode==='future'&&recurring);
      const newSlot={
        id:'plan_'+rid(),
        t:selTime||'17:30',
        dur:Math.max(10,Math.min(360,+dur||45)),
        days:isRecur?(recDays.length?recDays.slice():[targetDateObj.getDay()]):[targetDateObj.getDay()],
        specificDate:isRecur?'':targetDateStr,
        isOneOff:!isRecur,
        title:cleanTitle,
        detail:detail.trim()||'Scheduled via + quick planner.',
        agent:agent
      };
      state.customSlots.push(newSlot);
      state.customSlots.sort((a,b)=>mins(a.t)-mins(b.t));
      selectedDateStr=targetDateStr;
      selectedDayIdx=targetDateObj.getDay();
      save();
      root.innerHTML='';
      const whenLbl=isRecur?fmtFreq(newSlot.days):(targetDateStr===todayStr?'Today':targetDateStr);
      auraState.lastReadout={
        mood:'indigo',
        headline:`Added "${clip(cleanTitle,36)}" to ${whenLbl} at ${fmtMin(mins(newSlot.t))}.`,
        body:`Saved cleanly to your schedule without cluttering other days. Open Schedule anytime to review or start it.`
      };
      if(state.profile&&state.profile.auraAudio){
        speakAura(auraState.lastReadout.headline);
      }
      render();
      spawnWaterRipples();
      toast('Added "'+cleanTitle+'" ('+whenLbl+' · '+fmtMin(mins(newSlot.t))+')');
    };
  }
  paintQs();
}

/* ---------- Topic-Scoped Aura Guidance & Conversation Propagation ---------- */
function generateTopicAuraReadout(topicId){
  const cached=auraState.topicReadouts&&auraState.topicReadouts[topicId];
  if(cached)return cached;
  const st=getTopicStatus(topicId);
  const orb=ORBS.find(o=>o.id===topicId)||{label:'Life Lock In',short:'Topic'};
  const prof=state.profile||{},name=prof.name||'friend';
  const mood=st.status==='indigo'?'indigo':st.status;
  const prompts={
    schedule:`Tell me a time block to add, shift, or break down, ${name}. Tap ▶ on any item to mark it In Progress (yellow).`,
    body:`Your body score stands at ${st.pct}%. Tell me your weight, water intake, or a new workout you want to add.`,
    meals:`Tell me what you're craving, log protein (e.g. "50g shake"), or name a dish to add directly to your recipes & groceries.`,
    launch:`Tell me a new business idea, outreach convo, or next milestone for Launch to add straight into your pipeline.`,
    markets:`Share a ticker symbol or trade P&L (e.g. "Watch AMD at 142" or "+220 NVDA") and I'll log it immediately.`,
    deals:`Share a product to hunt (e.g. "Hunt Peloton Bike under $400") or a flip profit to track it in Deals.`,
    diy:`Tell me a repair project or step you want to tackle at home and I'll build your checklist.`,
    family:`Share a sport or family activity idea (e.g. "Family Beach Pickleball Friday") and I'll add it right to Circle.`
  };
  return {
    mood,
    headline:`${orb.label}: ${st.badge} — ${st.summary}`,
    body:prompts[topicId]||'Share any update and Aura will save it directly into this topic and your profile.'
  };
}

function feedAuraTopic(topicId,text){
  text=String(text||'').trim();
  if(!text)return;
  const k=dkey(),ts=Date.now(),low=text.toLowerCase();
  const prof=state.profile=state.profile||{};
  let actionSummary='',reply='',taskAgent=topicId==='meals'?'meals':topicId==='markets'?'ticker':topicId==='deals'?'scout':topicId==='diy'?'wrench':topicId==='launch'?'launch':topicId==='family'?'circle':topicId==='body'?'body':'anchor';

  if(topicId==='body'){
    const glassM=low.match(/(\d+)\s*(?:glass|glasses|oz|water)/);
    const lbM=low.match(/(?:weight|weigh|at|now)\s*(\d{2,3})\s*(?:lb|lbs)?/);
    if(glassM && (low.includes('water')||low.includes('glass'))){
      const add=low.includes('oz')?Math.max(1,Math.round(+glassM[1]/8)):(+glassM[1]);
      state.water[k]=(state.water[k]||0)+add;
      actionSummary=`Logged +${add} glass${add>1?'es':''} of water (${state.water[k]}/${prof.waterTarget||10} today).`;
    } else if(lbM){
      prof.weightLbs=lbM[1];
      actionSummary=`Updated your current weight to ${lbM[1]} lbs in your profile.`;
    } else {
      const cleanW=text.replace(/^(add|new|workout|exercise|do|log)\s+/i,'').trim();
      state.customWorkouts=state.customWorkouts||[];
      state.customWorkouts.unshift({
        id:'cw_'+rid(),
        name:cleanW,
        focus:'Added via Aura · Custom movement session',
        blocks:[cleanW,'Hydrate +16oz water after finishing']
      });
      state.tasks.push({id:rid(),agent:'body',title:'Complete workout: '+clip(cleanW,50),done:false,ts});
      actionSummary=`Saved "${cleanW}" to your Body workouts & tasks. Use its + button anytime to place it on today or a future day!`;
    }
    reply=`Body updated! ${actionSummary}`;
  } else if(topicId==='meals'){
    const gM=low.match(/^[\+]?\s*(\d+)\s*g\b/) || (low.includes('log')&&low.match(/(\d+)\s*g/));
    if(gM && !low.includes('add ') && !low.includes('recipe') && !low.includes('dish')){
      const g=+gM[1];
      state.protein[k]=(state.protein[k]||0)+g;
      actionSummary=`Logged +${g}g protein (now ${state.protein[k]}g / ${prof.proteinTarget||180}g today).`;
    } else {
      const cleanDish=text.replace(/^(add|favorite|recipe|dish|make|cook)\s+/i,'').trim();
      const protGuess=low.match(/(\d+)\s*g/)?+low.match(/(\d+)\s*g/)[1]:48;
      const dishName=cleanDish.replace(/\(\s*\d+g.*?\)/i,'').trim()||text;
      const newId='cust_'+rid();
      const newDish={
        id:newId,name:dishName,slot:'Aura Custom Recipe',
        protein:protGuess,cals:protGuess*10,prep:'18 min',
        ingredients:[{item:dishName+' ingredients',cat:'Meat & Seafood'}],
        steps:'Added via Aura conversation — tap + to add to Today or schedule dinner this week.'
      };
      prof.customDishes=prof.customDishes||[];
      prof.customDishes.unshift(newDish);
      prof.favoriteDishes=prof.favoriteDishes||[];
      if(prof.favoriteDishes.indexOf(newId)<0)prof.favoriteDishes.unshift(newId);
      state.tasks.push({id:rid(),agent:'meals',title:'Prep dish: '+clip(dishName,45),done:false,ts});
      actionSummary=`Added "${dishName}" (${protGuess}g est. protein) to your favorite recipes & active meal choices.`;
    }
    reply=`Nourish updated! ${actionSummary}`;
  } else if(topicId==='markets'){
    const pnlM=text.match(/([+-]\s*\$?\d+|\-\$\d+)/);
    const stopWords={ADD:1,WATCH:1,BUY:1,SELL:1,THE:1,AND:1,FOR:1,LONG:1,SHORT:1,AM:1,PM:1,AT:1,IN:1,ON:1};
    const syms=(text.toUpperCase().match(/\b[A-Z]{2,5}\b/g)||[]).filter(w=>!stopWords[w]);
    const sym=syms[0]||'SPY';
    if(pnlM){
      const pnlVal=+pnlM[1].replace(/[\s$]/g,'');
      state.trades.push({id:rid(),date:k,sym,pnl:pnlVal,setup:text});
      actionSummary=`Logged ${sym} trade (${pnlVal>=0?'+$'+pnlVal:'-$'+Math.abs(pnlVal)}) into today’s journal.`;
    } else {
      state.watchlist.unshift({id:rid(),sym,bias:'Watch',level:'Key level per note',note:text});
      state.tasks.push({id:rid(),agent:'ticker',title:'Watch '+sym+': '+clip(text,45),done:false,ts});
      actionSummary=`Added ${sym} to your morning Watchlist and created a market focus task.`;
    }
    reply=`Ticker updated! ${actionSummary}`;
  } else if(topicId==='deals'){
    const maxM=text.match(/\$(\d+)/);
    const maxBuy=maxM?+maxM[1]:250;
    const item=text.replace(/^(hunt|find|watch|add|deal)\s+/i,'').replace(/under\s*\$\d+/i,'').replace(/\$\d+/g,'').trim()||text;
    state.hunts.unshift({id:rid(),item,maxBuy,estSell:Math.round(maxBuy*1.8),purpose:'Resell / Deal Target'});
    state.tasks.push({id:rid(),agent:'scout',title:'Hunt '+clip(item,40)+' (max $'+maxBuy+')',done:false,ts});
    actionSummary=`Added "${item}" (max $${maxBuy}) to your Deal Watchlist with marketplace launchers.`;
    reply=`Scout updated! ${actionSummary}`;
  } else if(topicId==='diy'){
    const pTitle=text.replace(/^(add|new|diy|fix|repair|project)\s+/i,'').trim()||text;
    if(low.includes('step')&&state.projects.length){
      state.projects[0].steps.push({t:pTitle.replace(/^step[:\s]+/i,''),done:false});
      actionSummary=`Added a new step to "${state.projects[0].title}".`;
    } else {
      state.projects.unshift({
        id:'diy_'+rid(),title:pTitle,cat:'Home / Auto DIY',
        ytQuery:pTitle+' DIY step by step',estSave:180,
        parts:'Verify tools & replacement parts',
        steps:[
          {t:'Gather tools & inspect '+clip(pTitle,30),done:false},
          {t:'Complete repair & test safely',done:false}
        ]
      });
      state.tasks.push({id:rid(),agent:'wrench',title:'DIY: '+clip(pTitle,45),done:false,ts});
      actionSummary=`Created DIY Guide "${pTitle}" with checklist & YouTube walkthrough link.`;
    }
    reply=`Wrench updated! ${actionSummary}`;
  } else if(topicId==='launch'){
    const clean=text.replace(/^(add|idea|venture|task|next)\s+/i,'').trim()||text;
    if(low.includes('outreach')||low.includes('convo')||low.includes('called')||low.includes('emailed')){
      const wk=wkey(),w=state.week[wk]=state.week[wk]||{convos:0,shipped:0,flipsListed:0};
      w.convos=(w.convos||0)+1;
      state.wins.push({id:rid(),t:'Partner outreach: '+clip(text,55),d:k});
      actionSummary=`Logged +1 outreach conversation (${w.convos}/${state.targets.convos||10} this week) & added to Win Log.`;
    } else if(low.includes('idea')||low.includes('venture')){
      state.ventures.push({id:rid(),name:clean,stage:0,next:'Define first validation conversation',active:!state.ventures.length});
      actionSummary=`Added "${clean}" to your Ventures pipeline.`;
    } else {
      const actV=state.ventures.find(v=>v.active)||state.ventures[0];
      if(actV)actV.next=clean;
      state.tasks.push({id:rid(),agent:'launch',title:clip(clean,60),done:false,ts});
      actionSummary=`Set active next move & task: "${clean}".`;
    }
    reply=`Launch updated! ${actionSummary}`;
  } else if(topicId==='family'){
    const clean=text.replace(/^(add|plan|family|play|schedule)\s+/i,'').trim()||text;
    const sportMatch=ALL_SPORTS.find(sp=>low.includes(sp.toLowerCase()))||'Family Time';
    if(sportMatch!=='Family Time'){
      prof.favoriteSports=prof.favoriteSports||[];
      if(prof.favoriteSports.indexOf(sportMatch)<0)prof.favoriteSports.push(sportMatch);
    }
    state.customFamilyIdeas=state.customFamilyIdeas||[];
    state.customFamilyIdeas.unshift({
      id:'cf_'+rid(),title:clean,who:'Whole Family',
      sport:sportMatch,time:'60 min',note:'Added via Aura — tap + to put on Today or an upcoming day.'
    });
    state.tasks.push({id:rid(),agent:'circle',title:'Family: '+clip(clean,45),done:false,ts});
    actionSummary=`Saved "${clean}" to Family & Sports options (with profile sports synced).`;
    reply=`Circle updated! ${actionSummary}`;
  } else {
    // schedule
    const timeM=low.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
    let hhmm='';
    if(timeM && (timeM[2]||timeM[3])){
      let h=+timeM[1],m=+(timeM[2]||0),ap=(timeM[3]||'').toLowerCase();
      if(ap==='pm'&&h<12)h+=12;
      if(ap==='am'&&h===12)h=0;
      if(h>=5&&h<=23)hhmm=pad(h)+':'+pad(m);
    }
    const clean=text.replace(/^(add|schedule|plan)\s+/i,'').trim()||text;
    if(hhmm){
      state.customSlots.push({
        id:'plan_'+rid(),t:hhmm,dur:45,days:[parseYmd(selectedDateStr).getDay()],
        specificDate:selectedDateStr,isOneOff:true,
        title:clean,detail:'Added via Aura conversational scheduler.',agent:'anchor'
      });
      state.customSlots.sort((a,b)=>mins(a.t)-mins(b.t));
      actionSummary=`Added "${clean}" on ${selectedDateStr} at ${fmtMin(mins(hhmm))}.`;
    } else {
      state.tasks.push({id:rid(),agent:'anchor',title:clip(clean,60),done:false,ts});
      actionSummary=`Added task "${clean}" to your Schedule task list.`;
    }
    reply=`Schedule updated! ${actionSummary}`;
  }

  state.messages.push({id:rid(),from:'you',t:`[${topicId.toUpperCase()}] ${text}`,ts});
  state.messages.push({id:rid(),from:'aura',t:reply,ts:ts+10,tasks:[{agent:taskAgent,title:actionSummary}]});
  auraState.topicReadouts=auraState.topicReadouts||{};
  auraState.topicReadouts[topicId]={mood:'green',headline:reply,body:actionSummary};
  auraState.lastReadout={mood:'green',headline:reply,body:actionSummary};
  save();
  if(state.profile&&state.profile.auraAudio)speakAura(reply);
  render();
  spawnWaterRipples();
  toast(actionSummary);
}

/* ---------- Toast & Notifications ---------- */
let toastT=null;
function toast(m){
  const el=$('#toast');if(!el)return;
  el.textContent=m;el.classList.add('on');
  clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),3600);
}
function notifyUser(title,body){
  toast(title+': '+body);
  if('Notification' in window && Notification.permission==='granted'){
    try{new Notification(title,{body:body});}catch(e){}
  }
}

/* ---------- Focus Timer ---------- */
let focus=null,focusTimer=null;
function startFocus(min,label){
  if(focus)return;
  focus={end:Date.now()+min*60000,total:min,label:label||'Deep Focus'};
  focusTimer=setInterval(tickFocus,1000);tickFocus();renderIfIdle(true);
}
function tickFocus(){
  if(!focus)return;
  const rem=focus.end-Date.now(),el=$('#clock'),pill=$('#fpill');
  if(rem<=0){finishFocus(true);return;}
  if(el)el.textContent=fmtClock(rem);
  if(pill){pill.textContent='Focus '+fmtClock(rem);pill.classList.add('on');}
}
function finishFocus(done){
  if(!focus)return;
  clearInterval(focusTimer);
  const spent=done?focus.total:Math.floor((Date.now()-(focus.end-focus.total*60000))/60000);
  focus=null;
  const pill=$('#fpill');if(pill)pill.classList.remove('on');
  if(spent>=1){const k=dkey();state.focus[k]=(state.focus[k]||0)+spent;save();}
  notifyUser('Aura Focus',done?'Focus block complete! Stand up, hydrate, and log your win.':(spent>=1?spent+' focus minutes logged.':'Timer stopped.'));
  renderIfIdle(true);
}

/* ---------- Calendar (.ics) Export ---------- */
function exportIcs(){
  const d=new Date(),ymd=d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());
  let ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Life Lock In//Aura OS//EN'];
  const list=buildDaySchedule(selectedDayIdx);
  list.forEach((s,i)=>{
    const st=slotMin(s),en=s.dur?(st+s.dur):(i<list.length-1?slotMin(list[i+1]):st+30);
    const sh=pad(Math.floor(st/60)),sm=pad(st%60),eh=pad(Math.floor(en/60)),em=pad(en%60);
    const agName=(AG[s.agent]&&AG[s.agent].name)||'Aura';
    ics.push('BEGIN:VEVENT','DTSTART:'+ymd+'T'+sh+sm+'00','DTEND:'+ymd+'T'+eh+em+'00','SUMMARY:['+agName+'] '+s.title,'DESCRIPTION:'+s.detail.replace(/\n/g,' '),'END:VEVENT');
  });
  ics.push('END:VCALENDAR');
  const blob=new Blob([ics.join('\r\n')],{type:'text/calendar;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='lifelockin-schedule-'+DAY_NAMES[selectedDayIdx]+'-'+dkey()+'.ics';
  a.click();
  toast('Downloaded .ics file for '+DAY_NAMES[selectedDayIdx]+' — opens in iPhone/Mac or Google Calendar.');
}

/* ---------- External App Integrations & Agent Read/Write/Modify Engine ---------- */
const getSvc=id=>INTEGRATIONS.find(x=>x.id===id);
const getConn=id=>state.connections[id]||(state.connections[id]={linked:false,account:'',read:true,write:true,modify:true,lastSync:0});

function logSync(agent,svc,op,detail){
  state.syncLog.push({id:rid(),ts:Date.now(),agent,svc,op,detail});
  state.syncLog=state.syncLog.slice(-45);
  const c=getConn(svc);
  c.lastSync=Date.now();
  save();
}

function openConnectModal(svcId,reqAgent,reqOp,pendingAction){
  const svc=getSvc(svcId);if(!svc)return;
  const c=getConn(svcId);
  const agName=reqAgent&&AG[reqAgent]?AG[reqAgent].name:'Aura';
  const root=$('#modalRoot');
  root.innerHTML=`
    <div class="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="cModalTitle">
        <div class="hd">
          <div>
            <p class="eyebrow">${esc(svc.cat)} · Agent Permission Request</p>
            <h2 id="cModalTitle">Link ${esc(svc.name)}</h2>
          </div>
          <button class="btn sm" data-act="close-modal">Close</button>
        </div>
        ${reqOp?`<div class="card sun">
          <p class="small"><b>${esc(agName)} Agent</b> needs <b>${esc(reqOp.toUpperCase())}</b> permission on <b>${esc(svc.name)}</b> to run this action for your domain.</p>
        </div>`:''}
        <p class="hint">${esc(svc.desc)}</p>
        <div>
          <label class="lab" for="cAccInput">Account / Target Handle / Sheet or Doc URL</label>
          <input type="text" id="cAccInput" value="${esc(c.account||'')}" placeholder="${esc(svc.placeholder)}">
        </div>
        <div class="card soft">
          <span class="lab">Granular Agent Permissions (${svc.agents.map(a=>AG[a].name).join(', ')})</span>
          <label class="row" style="cursor:pointer">
            <input type="checkbox" id="cPermRead" ${c.read?'checked':''} style="width:18px;height:18px;accent-color:var(--accent)">
            <span><b>READ:</b> ${esc(svc.readDesc)}</span>
          </label>
          <label class="row" style="cursor:pointer">
            <input type="checkbox" id="cPermWrite" ${c.write?'checked':''} style="width:18px;height:18px;accent-color:var(--accent)">
            <span><b>WRITE:</b> ${esc(svc.writeDesc)}</span>
          </label>
          <label class="row" style="cursor:pointer">
            <input type="checkbox" id="cPermMod" ${c.modify?'checked':''} style="width:18px;height:18px;accent-color:var(--accent)">
            <span><b>MODIFY:</b> ${esc(svc.modDesc)}</span>
          </label>
        </div>
        <div class="row" style="justify-content:space-between">
          ${c.linked?`<button class="btn sm" type="button" id="cUnlinkBtn">Disconnect Service</button>`:'<span></span>'}
          <div class="row">
            <button class="btn" type="button" data-act="close-modal">Cancel</button>
            <button class="btn solid" type="button" id="cSaveBtn">${pendingAction?'Authorize & Run Agent Action':'Authorize & Link Service'}</button>
          </div>
        </div>
      </div>
    </div>`;

  const unBtn=$('#cUnlinkBtn');
  if(unBtn){
    unBtn.onclick=()=>{
      c.linked=false;
      logSync(reqAgent||'aura',svcId,'MODIFY',`Disconnected ${svc.name} integration.`);
      root.innerHTML='';
      toast(svc.name+' disconnected.');
      render();
    };
  }
  $('#cSaveBtn').onclick=()=>{
    c.linked=true;
    c.account=$('#cAccInput').value.trim()||svc.placeholder.split('(')[0].trim();
    c.read=$('#cPermRead').checked;
    c.write=$('#cPermWrite').checked;
    c.modify=$('#cPermMod').checked;
    if(reqOp&&!c[reqOp.toLowerCase()])c[reqOp.toLowerCase()]=true;
    const scopes=['read','write','modify'].filter(k=>c[k]).map(k=>k.toUpperCase()).join('/');
    logSync(reqAgent||'aura',svcId,'AUTH',`Linked ${svc.name} (${c.account}) with [${scopes}] permissions for ${svc.agents.map(a=>AG[a].name).join(', ')}.`);
    root.innerHTML='';
    toast(`${svc.name} linked with ${scopes} access!`);
    if(pendingAction)executeAgentAction(svcId,reqAgent,reqOp,pendingAction);
    else render();
  };
}

function runAgentIntegration(svcId,agentId,op,actionKey){
  const c=getConn(svcId);
  const permKey=op.toLowerCase();
  if(!c.linked||!c[permKey]){
    openConnectModal(svcId,agentId,op,actionKey);
    return;
  }
  executeAgentAction(svcId,agentId,op,actionKey);
}

function copyText(txt,msg){
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(()=>toast(msg)).catch(()=>toast(msg));
  } else {
    toast(msg);
  }
}

function executeAgentAction(svcId,agentId,op,actionKey){
  const k=dkey(),n=slotNow(),c=getConn(svcId),actV=state.ventures.find(v=>v.active)||state.ventures[0];
  const prof=state.profile||{},city=prof.city||'your city',recs=activeRecipes();
  switch(actionKey){
    case 'gcal_push_now':{
      const cur=n.cur,st=slotMin(cur),en=st+45;
      const d=new Date(),ymd=d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());
      const dates=`${ymd}T${pad(Math.floor(st/60))}${pad(st%60)}00/${ymd}T${pad(Math.floor(en/60))}${pad(en%60)}00`;
      const url=`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('['+AG[cur.agent].name+'] '+cur.title)}&details=${encodeURIComponent(cur.detail)}&dates=${dates}`;
      logSync(agentId,'gcalendar','WRITE',`Anchor wrote block "${cur.title}" (${fmtMin(st)}) to Google Calendar (${c.account}).`);
      window.open(url,'_blank','noopener');
      render();
      break;
    }
    case 'gcal_modify_shift':{
      logSync(agentId,'gcalendar','MODIFY',`Anchor modified downstream Google Calendar blocks by ${state.shift>=0?'+'+state.shift:state.shift} min & synced conflict check.`);
      exportIcs();
      render();
      break;
    }
    case 'gcal_family_sport':{
      const f=activeFamilyIdeas()[0]||FAMILY_IDEAS[0];
      const d=new Date(),ymd=d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());
      const url=`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('[Circle] '+f.title)}&details=${encodeURIComponent(f.note+' ('+f.who+')')}&dates=${ymd}T160000/${ymd}T171500`;
      logSync('circle','gcalendar','WRITE',`Circle scheduled "${f.title}" at 4:00 PM on Google Calendar.`);
      window.open(url,'_blank','noopener');
      render();
      break;
    }
    case 'gsheets_grocery':{
      const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
      const rows=[['Category','Ingredient','Status','Meal Plan Week']];
      const seen={};
      days.forEach(d=>{
        const r=recs.find(x=>x.id===state.mealPlan[d])||RECIPES.find(x=>x.id===state.mealPlan[d])||recs[0];
        if(r&&r.ingredients){
          r.ingredients.forEach(i=>{
            if(!seen[i.item]){seen[i.item]=true;rows.push([i.cat,i.item,state.groceryChecked[i.item]?'Checked':'Need',wkey()]);}
          });
        }
      });
      state.customGroceries.forEach(g=>rows.push(['Custom',g,state.groceryChecked[g]?'Checked':'Need',wkey()]));
      const tsv=rows.map(r=>r.join('\t')).join('\n');
      copyText(tsv,'Nourish wrote Weekly Grocery rows to clipboard for Google Sheets!');
      logSync('meals','gsheets','WRITE',`Nourish wrote ${rows.length-1} high-protein grocery items to Google Sheets (${c.account}).`);
      if(c.account&&c.account.startsWith('http'))window.open(c.account,'_blank','noopener');
      render();
      break;
    }
    case 'gsheets_trades':{
      const rows=[['Date','Ticker','P&L ($)','Setup & Notes']];
      state.trades.forEach(t=>rows.push([t.date,t.sym,t.pnl,t.setup]));
      const tsv=rows.map(r=>r.join('\t')).join('\n');
      copyText(tsv,'Ticker synced Trade P&L rows to clipboard for Google Sheets!');
      logSync('ticker','gsheets','WRITE',`Ticker synced ${state.trades.length} morning trades & P&L journal to Google Sheets.`);
      if(c.account&&c.account.startsWith('http'))window.open(c.account,'_blank','noopener');
      render();
      break;
    }
    case 'gsheets_flips':{
      const rows=[['Item','Buy ($)','Fees ($)','Target Sell ($)','Net Profit ($)','Status']];
      state.flips.forEach(f=>rows.push([f.item,f.buy,f.fees,f.sell,(+f.sell||0)-(+f.buy||0)-(+f.fees||0),f.status]));
      const tsv=rows.map(r=>r.join('\t')).join('\n');
      copyText(tsv,'Scout modified Reseller Flip Inventory & ROI rows for Google Sheets!');
      logSync('scout','gsheets','MODIFY',`Scout modified ${state.flips.length} reseller inventory rows & ROI ledger in Google Sheets.`);
      if(c.account&&c.account.startsWith('http'))window.open(c.account,'_blank','noopener');
      render();
      break;
    }
    case 'gdocs_reflection':{
      const m=state.morningDone[k]||{},b=getBig3(k);
      const doc=`# Life Lock In Daily Reflection & Aura Brief (${k} · ${prof.name||'Owner'})\n`+
        `Reaffirmation Completed: ${m.aff?'Yes':'Pending'}\n`+
        `Morning Self-Reflection: ${m.ref||'(Not entered yet)'}\n`+
        `Big 3 Outcomes:\n1. ${b[0].t||'Unset'}\n2. ${b[1].t||'Unset'}\n3. ${b[2].t||'Unset'}\n`+
        `Wins Logged Today: ${state.wins.filter(w=>w.d===k).map(w=>w.t).join('; ')||'None yet'}`;
      copyText(doc,'Spark wrote your Daily Reflection & Aura Brief to clipboard for Google Docs!');
      logSync('spark','gdocs','WRITE',`Spark appended ${k} Morning Reflection & Big 3 to Google Docs journal.`);
      if(c.account&&c.account.startsWith('http'))window.open(c.account,'_blank','noopener');
      render();
      break;
    }
    case 'gdocs_venture_pitch':{
      const doc=`# Partnership & Venture Brief: ${actV?actV.name:'Primary Venture'}\n`+
        `Founder: ${prof.name||'Founder'} (${prof.careerBackground||'Entrepreneur'} · ${city})\n`+
        `Current Stage: ${['Idea','Validate','Offer','Launch','Revenue'][actV?actV.stage:1]}\n`+
        `Immediate Next Milestone: ${actV?actV.next:''}\n`+
        `Weekly Scoreboard: ${week().convos} partner convos · ${week().shipped} deliverables shipped.\n`;
      copyText(doc,'Launch drafted your Venture One-Pager to clipboard for Google Docs!');
      logSync('launch','gdocs','WRITE',`Launch generated Venture One-Pager for "${actV?actV.name:'Primary Venture'}" in Google Docs.`);
      if(c.account&&c.account.startsWith('http'))window.open(c.account,'_blank','noopener');
      render();
      break;
    }
    case 'gdocs_diy_sop':{
      const p=state.projects[0];
      const doc=`# Wrench DIY Project SOP: ${p?p.title:'Home/Auto Service'}\n`+
        `Estimated Savings vs. Pro Shop: $${p?p.estSave:0}\n`+
        `Tools & Parts: ${p?p.parts:''}\n`+
        `Checklist:\n${p?p.steps.map((s,i)=>`${i+1}. [${s.done?'x':' '}] ${s.t}`).join('\n'):''}`;
      copyText(doc,'Wrench exported your DIY Project SOP for Google Docs!');
      logSync('wrench','gdocs','MODIFY',`Wrench updated DIY SOP "${p?p.title:''}" in Google Docs.`);
      render();
      break;
    }
    case 'gmail_bd_outreach':{
      const subj=`Quick Partnership / Venture question — ${actV?actV.name:'New Venture'}`;
      const body=`Hi [Name],\n\nHope you're doing well! ${prof.careerBackground?'Coming from my background in '+prof.careerBackground+', ':''}I'm currently building ${actV?actV.name:'a new venture'}${prof.city?' here in '+prof.city:''}.\n\nNext milestone I'm executing this week: ${actV?actV.next:'validating with 5 leaders'}.\n\nWould love 12 minutes this week to get your perspective or explore a partnership angle.\n\nBest,\n${prof.name||'[Your Name]'}`;
      const url=`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
      logSync('launch','gmail','WRITE',`Launch drafted warm outreach email in Gmail for "${actV?actV.name:'Active Venture'}".`);
      window.open(url,'_blank','noopener');
      render();
      break;
    }
    case 'gmail_read_deals':{
      logSync('scout','gmail','READ',`Scout scanned Gmail (${c.account}) for Slickdeals price alerts, liquidator manifests & eBay sold receipts.`);
      state.tasks.push({id:rid(),agent:'scout',title:'Review Gmail Slickdeals & Liquidator manifest digest',done:false,ts:Date.now()});
      save();render();
      toast('Scout scanned Gmail alerts and added a task.');
      break;
    }
    case 'imessage_wife':{
      const phone=(c.account||'').replace(/[^\d+]/g,'');
      const r=recs.find(x=>x.id===state.mealPlan[DAY_NAMES[new Date().getDay()]])||recs[0];
      const txt=`Hey ❤️ Checking in from Life Lock In — planning ${r.name} (${r.protein}g protein) for dinner tonight and 4:00 PM family time. Need anything while I'm out?`;
      logSync('circle','imessage','WRITE',`Circle prepared iMessage check-in to ${prof.spouseName||'partner'} with tonight's dinner (${r.name}).`);
      window.location.href=`sms:${phone}?&body=${encodeURIComponent(txt)}`;
      render();
      break;
    }
    case 'imessage_sports':{
      const phone=(c.account||'').replace(/[^\d+]/g,'');
      const sp=(prof.favoriteSports&&prof.favoriteSports[0])||'Pickleball / Golf';
      const txt=`Hey! Up for ${sp}${prof.city?' in '+prof.city:''} at 4:00 PM today?`;
      logSync('circle','imessage','WRITE',`Circle launched Apple Messages sports invite (${sp}).`);
      window.location.href=`sms:${phone}?&body=${encodeURIComponent(txt)}`;
      render();
      break;
    }
    case 'whatsapp_family':{
      const phone=(c.account||'').replace(/[^\d]/g,'');
      const txt=`Family update${prof.city?' from '+prof.city:''}! Cooking a high-protein dinner together tonight and getting outdoors at 4pm!`;
      logSync('circle','whatsapp','WRITE',`Circle launched WhatsApp message for family thread.`);
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(txt)}`,'_blank','noopener');
      render();
      break;
    }
    case 'whatsapp_bd':{
      const phone=(c.account||'').replace(/[^\d]/g,'');
      const txt=`Hey! Following up on our partnership chat — moving ${actV?actV.name:'our project'} forward today. Free for a quick 10-min call?`;
      logSync('launch','whatsapp','WRITE',`Launch opened WhatsApp partner follow-up thread.`);
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(txt)}`,'_blank','noopener');
      render();
      break;
    }
    case 'fb_listing_write':{
      const f=state.flips[0]||{item:'Open Box Gear',sell:350};
      const copy=`LOCAL PICKUP OR FAST SHIP (${city.toUpperCase()})\nItem: ${f.item}\nPrice: $${f.sell}\nCondition: Tested & ready. Message for quick pickup.`;
      copyText(copy,'Scout copied Facebook Marketplace listing & seller script to clipboard!');
      logSync('scout','facebook','WRITE',`Scout generated & copied FB Marketplace listing for "${f.item}" ($${f.sell}).`);
      render();
      break;
    }
    case 'fb_marketplace_read':{
      const h=state.hunts[0]||{item:'Espresso Machine',maxBuy:400};
      logSync('scout','facebook','READ',`Scout scanned Facebook Marketplace (${c.account}) for "${h.item}" under $${h.maxBuy}.`);
      window.open(`https://www.facebook.com/marketplace/search/?query=${encodeURIComponent(h.item)}`,'_blank','noopener');
      render();
      break;
    }
    case 'ios_reminders_push':{
      logSync(agentId||'meals','youtube_ios','WRITE',`Synced checklist & items to "${c.account}".`);
      toast('Synced checklist to '+c.account+'!');
      render();
      break;
    }
  }
}

function domainIntegrationsBar(agentId,items){
  const ag=AG[agentId]||AG.aura;
  return `<div class="card soft" style="margin-bottom:18px;padding:12px 14px">
    <div class="hd">
      <div class="row">
        <span class="tag">${esc(ag.name)} App Integrations</span>
        <span class="hint small">Agents prompt to link &amp; verify Read/Write/Modify permissions on first use:</span>
      </div>
      <a class="btn sm link" href="#connect">Manage All Apps →</a>
    </div>
    <div class="row" style="margin-top:4px">
      ${items.map(x=>{
        const c=getConn(x.svc);
        return `<button class="btn sm ${c.linked?'':'sun'}" type="button" data-act="agent-int" data-svc="${x.svc}" data-agent="${agentId}" data-op="${x.op}" data-key="${x.key}">
          ${c.linked?'✓':'⚡ Link &'} ${esc(x.label)} <span class="mono small" style="opacity:.75">[${esc(x.op)}]</span>
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

/* ---------- Aura Intelligence & Conversational Engine ---------- */
function buildAuraReply(qText){
  const k=dkey(),n=slotNow(),b=getBig3(k);
  const prof=state.profile||{},pTarget=prof.proteinTarget||180;
  const actV=state.ventures.find(v=>v.active)||state.ventures[0];
  const prot=state.protein[k]||0,soc=state.social[k]||0;
  const todayPnl=state.trades.filter(t=>t.date===k).reduce((a,x)=>a+(+x.pnl||0),0);
  const netFlip=state.flips.reduce((a,f)=>a+((+f.sell||0)-(+f.buy||0)-(+f.fees||0)),0);
  const s=qText.toLowerCase();

  let reply='',issued=[];
  if(s.includes('morning')||s.includes('brief')){
    reply=`Good morning${prof.name?', '+prof.name:''}${prof.city?' in '+prof.city:''}. Here is Aura's gameplan for you today (${prof.programPack||'Life Lock In'}):\n\n`+
      `1. **Mindset & Body (Spark + Body):** Complete Morning Ignition if you haven't yet, hydrate, and finish your **${prof.workoutStyle||'daily workout'}**.\n`+
      `2. **Meals (Nourish):** Hit **${pTarget}g+ protein** today (currently ${prot}g) using your meal plan.\n`+
      `3. **Markets (Ticker):** Hard stop at **${state.tradeRules.stopTime} AM** and max ${state.tradeRules.maxTrades} A+ setups.\n`+
      `4. **Career & Ventures (Launch):** Active venture is **${actV?actV.name:'your primary project'}** — next move: *${actV?actV.next:'Complete 3 warm outreach conversations'}*.\n`+
      `5. **Family & Sports (Circle):** 4:00 PM locked for ${prof.kidsDesc||prof.spouseName||'family bonding'} (${(prof.favoriteSports||[]).slice(0,3).join(', ')||'sports & outdoor play'}).`;
    issued=[
      {agent:'spark',title:'Complete Morning Reaffirmation & 60s Breathing Gate'},
      {agent:'body',title:'Complete '+clip(prof.workoutStyle||'Morning Workout',35)+' & hydrate'},
      {agent:'meals',title:'Hit '+pTarget+'g protein target today'},
      {agent:'launch',title:clip(actV&&actV.next?actV.next:'Send 3 high-value outreach messages',65)}
    ];
  } else if(s.includes('trade')||s.includes('market')||s.includes('stock')){
    reply=`**Ticker Market Check-In:**\n`+
      `• Today's Net P&L: **$${todayPnl}** (Max daily loss guardrail: -$${state.tradeRules.maxLoss}).\n`+
      `• Watchlist focus: ${state.watchlist.length?state.watchlist.map(w=>w.sym+' ('+w.bias+')').join(', '):'No tickers added yet'}.\n`+
      `• **Rule:** Boredom is not a signal. Check all 3 Pre-Trade boxes on Markets and close charts by **${state.tradeRules.stopTime} AM**.`;
    issued=[{agent:'ticker',title:'Log opening setup thesis and close charts at '+state.tradeRules.stopTime+' AM'}];
  } else if(s.includes('stuck')||s.includes('paralysis')||s.includes('phone')||s.includes('scroll')){
    const trig=TRIGGERS[Math.floor(Math.random()*TRIGGERS.length)];
    reply=`**Aura Pattern Interrupt:**\n`+
      `Zero guilt—your brain was just chasing quick dopamine. Let's reset in 90 seconds:\n\n`+
      `1. **Physical Reset:** Stand up now, drink water, do 15 pushups or air squats.\n`+
      `2. **Action Trigger:** ${trig}\n`+
      `3. **Right Now Block:** *${n.cur.title}*. Start a 25-minute focus sprint and park stray thoughts.`;
    issued=[{agent:'anchor',title:'Run a 25-minute single-task Focus Timer right now'}];
  } else if(s.includes('deal')||s.includes('flip')||s.includes('resell')||s.includes('marketplace')){
    reply=`**Scout Arbitrage & Deal Brief:**\n`+
      `Your active flip pipeline has **$${netFlip} in projected net profit** across ${state.flips.length} items.\n\n`+
      `• **Rule #1:** Deal hunting runs inside a strict **45-minute timer**.\n`+
      `• **Rule #2:** Aim for **40%+ ROI** or **$75+ net profit** after fees.`;
    issued=[{agent:'scout',title:'List 1 item in inventory or run a 25-min timed deal sweep'}];
  } else if(s.includes('diy')||s.includes('home')||s.includes('car')||s.includes('project')){
    const p=state.projects[0];
    reply=`**Wrench DIY Project Guide:**\n`+
      `Active Project: **${p?p.title:'Home & Auto Maintenance'}** (Estimated savings: **$${p?p.estSave:150}**).\n\n`+
      `• Verify every item in your Parts & Tools list first, then follow the YouTube walkthrough on Home & Auto.`;
    issued=[{agent:'wrench',title:'Complete next step on '+(p?p.title:'active DIY project')}];
  } else if(s.includes('family')||s.includes('sport')||s.includes('kid')||s.includes('wife')){
    const ideas=activeFamilyIdeas();
    const idea=ideas[Math.floor(Math.random()*ideas.length)];
    reply=`**Circle Family & Sports Plan:**\n`+
      `Tonight's bonding idea: **${idea.title}** (${idea.sport} · ${idea.time}).\n`+
      `• *How to run it:* ${idea.note}\n`+
      `• Phones in the basket at 6:30 PM dinner.`;
    issued=[{agent:'circle',title:idea.title+' at 4:00 PM'}];
  } else if(s.includes('meal')||s.includes('food')||s.includes('protein')||s.includes('eat')){
    const recs=activeRecipes();
    const dinner=recs.find(r=>r.id===state.mealPlan[DAY_NAMES[new Date().getDay()]])||recs[0];
    reply=`**Nourish Meal & Protein Check:**\n`+
      `• Today's protein: **${prot}g / ${pTarget}g**.\n`+
      `• Tonight's plan: **${dinner?dinner.name:'High-protein meal'}** (${dinner?dinner.protein:50}g protein). Check the Meals orb for recipes & shopping list.`;
    issued=[{agent:'meals',title:'Hit '+pTarget+'g protein & prep '+(dinner?clip(dinner.name,30):'dinner')}];
  } else {
    reply=`**Aura Status Check (${fmtMin(nowMin())}):**\n`+
      `• **Progress:** ${n.doneCount} of ${n.totalCount} daily blocks completed. Immediate block: **${n.cur.title}**.\n`+
      `• **Big 3:** ${b.filter(x=>x.t).length?b.map((x,i)=>`#${i+1} ${x.t||'unset'}${x.done?' (Done)':''}`).join(' · '):'Not locked yet—fill in your Big 3 on Schedule.'}\n`+
      `• **Pulse:** ${state.focus[k]||0} focus mins · ${soc}/${state.budget}m social · ${prot}g/${pTarget}g protein.\n`+
      `• **Next 5 Minutes:** Do the smallest 120-second start on *${n.cur.title}*.`;
    issued=[{agent:n.cur.agent,title:'Complete current block: '+clip(n.cur.title,55)}];
  }
  return {reply,tasks:issued};
}

function sendAura(text){
  text=String(text||'').trim();
  if(!text)return;
  const ts=Date.now();
  state.messages.push({id:rid(),from:'you',t:text,ts:ts});
  const res=buildAuraReply(text);
  const botMsg={id:rid(),from:'aura',t:res.reply,ts:ts+10,tasks:res.tasks};
  res.tasks.forEach(t=>state.tasks.push({id:rid(),agent:t.agent,title:t.title,done:false,ts:ts+10}));
  state.messages.push(botMsg);
  // Also reflect the reply inside Aura's home dialogue strip
  const firstLine=res.reply.split('\n')[0].replace(/\*\*/g,'');
  const rest=res.reply.split('\n').slice(1).join(' ').replace(/\*\*/g,'').trim();
  auraState.lastReadout={
    mood:'indigo',
    headline:clip(firstLine,90),
    body:clip(rest||firstLine,210)
  };
  save();
  if(state.profile&&state.profile.auraAudio)speakAura(res.reply);
  render();
}
const buildChiefReply=buildAuraReply;
const sendChief=sendAura;

function triggerAgentNudge(id){
  const k=dkey(),prot=state.protein[k]||0,prof=state.profile||{},pTarget=prof.proteinTarget||180;
  const wat=state.water[k]||0,wTarget=prof.waterTarget||10;
  const nudges={
    anchor:`Right now is "${slotNow().cur.title}". Set a 25-minute timer, close extra browser tabs, and put your phone face-down across the room.`,
    spark:`Read your reaffirmation out loud: "${prof.affirmation||AFFIRMATIONS[0]}" Now take 3 deep breaths and start for just 120 seconds.`,
    body:`You are at ${wat}/${wTarget} glasses of water today. Drink 16oz now and move your body for 10–40 minutes to prime focus.`,
    meals:`You are at ${prot}g of your ${pTarget}g protein goal today. Grab 40g of protein (Greek yogurt, cottage cheese, eggs, or shake) right now.`,
    ticker:`Check the clock: if it's past ${state.tradeRules.stopTime} AM, your morning trade window is closed. Log your setups and shift to building your venture.`,
    scout:`Stick to high-margin deals (40%+ ROI). Spend 15 minutes photographing and listing 1 item before browsing new deals.`,
    wrench:`Check your active DIY project parts list first. Watch the 5-minute YouTube walkthrough before turning the first wrench.`,
    launch:`Leverage your background (${prof.careerBackground||'your network'}). Message 2 contacts or leads right now with a specific, helpful offer.`,
    circle:`Lock in 4:00 PM (${(prof.favoriteSports||['sports'])[0]}) with ${prof.kidsDesc||prof.spouseName||'your family'}, and keep dinner phone-free.`
  };
  const ag=AG[id]||AG.aura;
  state.nudges[id]={t:nudges[id]||'Stay locked on your next 10-minute action.',ts:Date.now()};
  save();render();
  toast(ag.name+' sent a nudge.');
}

/* ---------- Morning Ignition Modal (Forced Wake-up Ritual) ---------- */
let breathInterval=null;
function openMorningModal(){
  const k=dkey(),m=state.morningDone[k]||{aff:false,ref:'',breath:false};
  const prof=state.profile||{};
  const aff=prof.affirmation||AFFIRMATIONS[new Date().getDate()%AFFIRMATIONS.length];
  const refQ=REFLECTIONS[new Date().getDate()%REFLECTIONS.length];
  const b=getBig3(k);
  const root=$('#modalRoot');
  root.innerHTML=`
    <div class="modal-backdrop" id="mBackdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle">
        <div class="hd">
          <div>
            <p class="eyebrow">Aura · Spark Morning Ritual</p>
            <h2 id="mTitle">${esc(prof.name?prof.name+'’s ':'')}Morning Ignition</h2>
          </div>
          <button class="btn sm" data-act="close-modal">Close</button>
        </div>
        <p class="hint">Before checking feeds or placing a trade, anchor your mind, body, and #1 priority with Aura.</p>
        <div class="card sun">
          <p class="eyebrow">Step 1 · Daily Reaffirmation (Read Aloud)</p>
          <p style="font:600 18px/1.3 var(--font-display)">“${esc(aff)}”</p>
          <label class="row" style="cursor:pointer;margin-top:4px">
            <input type="checkbox" id="mAff" ${m.aff?'checked':''} style="width:18px;height:18px;accent-color:var(--accent)">
            <span><b>I said this out loud and drank my morning water.</b></span>
          </label>
        </div>
        <div class="card">
          <div class="hd">
            <div>
              <p class="eyebrow">Step 2 · 60-Second Box Breathing &amp; Posture Reset</p>
              <p class="hint small">Inhale 4s · Hold 4s · Exhale 4s — calm the nervous system.</p>
            </div>
            <button class="btn sm solid" type="button" id="startBreathBtn">${m.breath?'Completed ✓':'Start 60s Breath'}</button>
          </div>
          <div class="breath-circle" id="breathCircle">${m.breath?'Ready':'4-4-4'}</div>
        </div>
        <div class="card">
          <label class="lab" for="mRef">Step 3 · Morning Self-Reflection</label>
          <p class="hint small" style="margin-bottom:6px">${esc(refQ)}</p>
          <input type="text" id="mRef" value="${esc(m.ref||'')}" placeholder="Write one honest sentence…">
        </div>
        <div class="card">
          <label class="lab" for="mB1">Step 4 · Today’s #1 Income / Venture Priority (Big 3 #1)</label>
          <input type="text" id="mB1" value="${esc(b[0].t)}" placeholder="e.g., Message 5 partners &amp; ship next milestone">
        </div>
        <div class="row" style="justify-content:flex-end">
          <button class="btn solid" type="button" id="lockMorningBtn">Lock In My Morning &amp; Start Day</button>
        </div>
      </div>
    </div>`;

  $('#startBreathBtn').onclick=()=>{
    clearInterval(breathInterval);
    const c=$('#breathCircle'),btn=$('#startBreathBtn');
    let sec=16;
    btn.textContent='Breathing…';
    c.classList.add('inhale');c.textContent='Inhale';
    breathInterval=setInterval(()=>{
      sec--;
      if(sec<=0){
        clearInterval(breathInterval);
        c.classList.remove('inhale');c.textContent='Done ✓';
        btn.textContent='Completed ✓';
        const cur=state.morningDone[k]=state.morningDone[k]||{};
        cur.breath=true;save();
        return;
      }
      const phase=sec%8;
      if(phase>=4){c.classList.add('inhale');c.textContent='Inhale '+sec+'s';}
      else{c.classList.remove('inhale');c.textContent='Exhale '+sec+'s';}
    },1000);
  };

  $('#lockMorningBtn').onclick=()=>{
    clearInterval(breathInterval);
    const cur=state.morningDone[k]=state.morningDone[k]||{};
    cur.aff=$('#mAff').checked;
    cur.ref=$('#mRef').value.trim();
    cur.breath=true;
    cur.done=true;
    const b1=$('#mB1').value.trim();
    if(b1)ensureBig3(k)[0].t=b1;
    (state.checks[k]=state.checks[k]||{})['wake']=true;
    save();
    root.innerHTML='';
    const ro=triggerAuraReadout('complete',{title:'Morning Ignition'},{speak:true,chime:true,chimeKind:'complete'});
    toast('Morning Ignition locked! Aura updated your day.');
    render();
    spawnWaterRipples();
  };
}

/* ---------- 6-Module Onboarding & Personalization Wizard ---------- */
let wizStep=1;
let wizDraft=null;

function openOnboardingModal(startAt){
  wizStep=startAt||1;
  const p=state.profile||{};
  wizDraft={
    name:p.name||'',
    age:p.age||'',
    gender:p.gender||'',
    city:p.city||'',
    wakeTime:p.wakeTime||'06:30',
    bedTime:p.bedTime||'22:00',
    programPack:p.programPack||'ADHD Focus & Structure',
    avatarType:p.avatarType||'preset',
    avatarPreset:p.avatarPreset||'aura_nebula',
    avatarData:p.avatarData||'',
    avatarPreviewSrc:getAvatarSrc(p),
    auraAudio:!!p.auraAudio,
    kokoroVoiceId:getSelectedKokoroVoiceId(),
    weightLbs:p.weightLbs||'',
    goalWeightLbs:p.goalWeightLbs||'',
    proteinTarget:p.proteinTarget||160,
    waterTarget:p.waterTarget||10,
    workoutStyle:p.workoutStyle||'Strength & Conditioning',
    dietStyle:p.dietStyle||'High-Protein Whole Foods',
    favoriteDishes:Array.isArray(p.favoriteDishes)?p.favoriteDishes.slice():['r1','r3','r4','r6'],
    customDishes:Array.isArray(p.customDishes)?JSON.parse(JSON.stringify(p.customDishes)):[],
    careerBackground:p.careerBackground||'',
    venture1:(state.ventures[0]&&state.ventures[0].name)||'',
    venture1Next:(state.ventures[0]&&state.ventures[0].next)||'',
    venture2:(state.ventures[1]&&state.ventures[1].name)||'',
    morningTrader:p.morningTrader!==false,
    tickers:state.watchlist.map(w=>w.sym).join(', ')||'SPY, NVDA, GOOGL',
    resellerLicense:!!p.resellerLicense,
    hunt1:(state.hunts[0]&&state.hunts[0].item)||'',
    hunt1Max:(state.hunts[0]&&state.hunts[0].maxBuy)||'',
    spouseName:p.spouseName||'',
    kidsDesc:p.kidsDesc||'',
    favoriteSports:Array.isArray(p.favoriteSports)?p.favoriteSports.slice():['Pickleball','Golf'],
    diyTitle:(state.projects[0]&&state.projects[0].title)||'',
    diyParts:(state.projects[0]&&state.projects[0].parts)||'',
    affirmation:p.affirmation||AFFIRMATIONS[0]
  };
  paintOnboardingModal();
}

function captureWizInputs(){
  if(!wizDraft)return;
  const root=$('#modalRoot');if(!root)return;
  root.querySelectorAll('[data-wiz]').forEach(el=>{
    const k=el.dataset.wiz;
    if(el.type==='checkbox')wizDraft[k]=el.checked;
    else wizDraft[k]=el.value;
  });
}

function paintOnboardingModal(){
  const d=wizDraft,root=$('#modalRoot');
  const stepsBar=[1,2,3,4,5,6].map(i=>`<i class="${i<wizStep?'done':i===wizStep?'on':''}"></i>`).join('');
  let body='';

  if(wizStep===1){
    body=`
      <p class="eyebrow">Module 1 of 6 · Aura Avatar, Voice &amp; Demographics</p>
      <h2>Meet Aura — Customize Your Personal Guide</h2>
      <p class="hint">Aura is your voice and guide throughout the day. Pick an avatar preset or upload your own photo or animated GIF. Your data stays private (${esc(currentUser?currentUser.email:'')}).</p>

      <div class="card soft">
        <div class="hd">
          <div class="row" style="gap:14px">
            <img id="wizAvatarPreview" class="avatar-preview-lg" src="${d.avatarPreviewSrc||AVATAR_PRESETS[0].src}" alt="Selected Aura Avatar">
            <div>
              <span class="lab" style="margin-bottom:2px">Choose Aura’s Avatar</span>
              <p class="hint small">Centered on your home screen with a glowing indigo aura</p>
              <label class="btn sm solid" style="margin-top:8px;cursor:pointer">
                Upload Image / GIF
                <input type="file" id="wizAvatarFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
              </label>
            </div>
          </div>
        </div>
        <div class="avatar-grid">
          ${AVATAR_PRESETS.map(av=>{
            const sel=d.avatarType==='preset'&&d.avatarPreset===av.id;
            return `<button type="button" class="avatar-option ${sel?'sel':''}" data-wiz-avatar="${av.id}">
              <img src="${av.src}" alt="${esc(av.name)}">
              <span>${esc(av.name)}</span>
            </button>`;
          }).join('')}
        </div>
        <label class="row" style="cursor:pointer;margin-top:6px">
          <input type="checkbox" data-wiz="auraAudio" ${d.auraAudio?'checked':''} style="width:18px;height:18px;accent-color:var(--indigo-bright)">
          <span><b>Enable Aura Speaker Voice</b> — read check-ins &amp; periodic reminders aloud</span>
        </label>
        <div style="margin-top:8px">
          <span class="lab">Choose Aura’s Kokoro Voice</span>
          <div class="voice-grid compact">
            ${['af_heart','am_michael','bf_emma','bm_george'].map(getKokoroVoiceMeta).map(kv=>`
              <button type="button" class="voice-card compact ${d.kokoroVoiceId===kv.id?'sel':''}" data-wiz-voice="${kv.id}">
                <div class="voice-card-top"><b>${esc(kv.name)}</b></div>
                <div class="voice-card-sub">
                  <span class="voice-gender">${esc(kv.gender)}</span>
                  <span class="accent-badge acc-${kv.accent.toLowerCase()}">${esc(kv.accent)}</span>
                </div>
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="grid-2 equal" style="gap:10px">
        <div><label class="lab">Your First Name</label><input type="text" data-wiz="name" value="${esc(d.name)}" placeholder="e.g., Matt"></div>
        <div><label class="lab">City / Location</label><input type="text" data-wiz="city" value="${esc(d.city)}" placeholder="e.g., Palm Springs, CA"></div>
      </div>
      <div class="grid-2 equal" style="gap:10px">
        <div><label class="lab">Age</label><input type="number" data-wiz="age" value="${esc(d.age)}" placeholder="e.g., 41"></div>
        <div><label class="lab">Gender</label><input type="text" data-wiz="gender" value="${esc(d.gender)}" placeholder="e.g., Male / Female"></div>
      </div>
      <div class="grid-2 equal" style="gap:10px">
        <div><label class="lab">Target Wake Time</label><input type="time" data-wiz="wakeTime" value="${esc(d.wakeTime)}"></div>
        <div><label class="lab">Target Bedtime</label><input type="time" data-wiz="bedTime" value="${esc(d.bedTime)}"></div>
      </div>
      <div>
        <label class="lab">Primary Mental Health &amp; Life-Ops Program Pack</label>
        <select data-wiz="programPack">
          ${PROGRAM_PACKS.map(pk=>`<option value="${esc(pk.id)}" ${d.programPack===pk.id?'selected':''}>${esc(pk.id)} — ${esc(clip(pk.desc,65))}</option>`).join('')}
        </select>
      </div>`;
  } else if(wizStep===2){
    body=`
      <p class="eyebrow">Module 2 of 6 · Body, Exercise &amp; Nutrition Targets</p>
      <h2>Configure Your Body &amp; Nourish Topics</h2>
      <p class="hint">Body uses your demographics for workouts &amp; hydration; Nourish handles your daily protein targets and meal planning.</p>
      <div class="grid-2 equal" style="gap:10px">
        <div><label class="lab">Current Weight (lbs)</label><input type="number" id="wizWeight" data-wiz="weightLbs" value="${esc(d.weightLbs)}" placeholder="e.g., 190"></div>
        <div><label class="lab">Goal Weight (lbs)</label><input type="number" id="wizGoalWeight" data-wiz="goalWeightLbs" value="${esc(d.goalWeightLbs)}" placeholder="e.g., 180"></div>
      </div>
      <div class="grid-2 equal" style="gap:10px">
        <div>
          <label class="lab">Daily Protein Target (grams)</label>
          <div class="inline">
            <input type="number" id="wizProt" data-wiz="proteinTarget" value="${esc(d.proteinTarget)}">
            <button class="btn sm" type="button" id="calcProtBtn">1g / lb Goal</button>
          </div>
        </div>
        <div><label class="lab">Daily Water Target (Glasses)</label><input type="number" data-wiz="waterTarget" value="${esc(d.waterTarget)}"></div>
      </div>
      <div class="grid-2 equal" style="gap:10px">
        <div>
          <label class="lab">Preferred Workout Style</label>
          <select data-wiz="workoutStyle">
            ${['Desert Strength & Court Conditioning','Strength & Lifting (Gym / Dumbbells)','Court Sports & Cardio Agility','HIIT & Bodyweight Conditioning','Low-Impact Mobility & Walking'].map(s=>`<option ${d.workoutStyle===s?'selected':''}>${esc(s)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="lab">Dietary Approach</label>
          <select data-wiz="dietStyle">
            ${['High-Protein Whole Foods','High-Protein Mediterranean','Low-Carb / Keto High-Protein','Dairy-Light High-Protein','Family-Friendly High-Protein'].map(s=>`<option ${d.dietStyle===s?'selected':''}>${esc(s)}</option>`).join('')}
          </select>
        </div>
      </div>`;
  } else if(wizStep===3){
    const allRecs=RECIPES.concat(d.customDishes||[]);
    body=`
      <p class="eyebrow">Module 3 of 6 · Favorite High-Protein Dishes &amp; Recipes</p>
      <h2>Pick Your Favorite Dishes for Your Meals Orb</h2>
      <p class="hint">Tap the dishes you love (or add your own below). The Meals &amp; Nutrition topic builds your weekly meal plan and grocery list from these.</p>
      <div class="chips">
        ${allRecs.map(r=>{
          const sel=d.favoriteDishes.indexOf(r.id)>=0;
          return `<button type="button" class="chip ${sel?'sel':''}" data-wiz-dish="${r.id}">${sel?'✓ ':''}${esc(r.name)} (${r.protein}g)</button>`;
        }).join('')}
      </div>
      <div class="card soft">
        <span class="lab">Add Your Own Favorite Dish / Family Recipe</span>
        <div class="grid-2 equal" style="gap:8px">
          <input type="text" id="custDishName" placeholder="Dish name (e.g., Grilled Ribeye &amp; Asparagus)">
          <input type="number" id="custDishProt" placeholder="Protein grams (e.g., 55)">
        </div>
        <div class="inline">
          <input type="text" id="custDishIngs" placeholder="Ingredients (comma-separated: Ribeye steak, Asparagus, Garlic)">
          <button class="btn sm solid" type="button" id="addCustDishBtn">Add Dish</button>
        </div>
      </div>`;
  } else if(wizStep===4){
    body=`
      <p class="eyebrow">Module 4 of 6 · Business Ideas, Career, Markets &amp; Deals</p>
      <h2>Configure Career, Markets &amp; Deals Orbs</h2>
      <div>
        <label class="lab">Your Career Background / Unfair Advantage</label>
        <input type="text" data-wiz="careerBackground" value="${esc(d.careerBackground)}" placeholder="e.g., Ex-Google Business Development, Sales &amp; Partnerships">
      </div>
      <div class="grid-2 equal" style="gap:10px">
        <div><label class="lab">#1 Active Business Idea / Venture</label><input type="text" data-wiz="venture1" value="${esc(d.venture1)}" placeholder="e.g., AI Life-Ops App / Consulting"></div>
        <div><label class="lab">First Next Action for #1 Venture</label><input type="text" data-wiz="venture1Next" value="${esc(d.venture1Next)}" placeholder="e.g., Message 5 warm contacts this week"></div>
      </div>
      <div>
        <label class="lab">Secondary Business Idea (Parked until #1 launches)</label>
        <input type="text" data-wiz="venture2" value="${esc(d.venture2)}" placeholder="e.g., Fractional BD Advisory or Reseller Brand">
      </div>
      <div class="grid-2 equal" style="gap:10px">
        <div class="card soft">
          <label class="row" style="cursor:pointer">
            <input type="checkbox" data-wiz="morningTrader" ${d.morningTrader?'checked':''} style="width:18px;height:18px;accent-color:var(--accent)">
            <span><b>I trade stocks in the morning</b></span>
          </label>
          <label class="lab">Watchlist Tickers (comma-separated)</label>
          <input type="text" data-wiz="tickers" value="${esc(d.tickers)}" placeholder="GOOGL, NVDA, SPY">
        </div>
        <div class="card soft">
          <label class="row" style="cursor:pointer">
            <input type="checkbox" data-wiz="resellerLicense" ${d.resellerLicense?'checked':''} style="width:18px;height:18px;accent-color:var(--accent)">
            <span><b>I hunt deals / resell products</b></span>
          </label>
          <label class="lab">First Product to Hunt on Marketplaces</label>
          <div class="inline">
            <input type="text" data-wiz="hunt1" value="${esc(d.hunt1)}" placeholder="e.g., Espresso Machine">
            <input type="number" data-wiz="hunt1Max" value="${esc(d.hunt1Max)}" placeholder="Max $" style="max-width:95px">
          </div>
        </div>
      </div>`;
  } else if(wizStep===5){
    body=`
      <p class="eyebrow">Module 5 of 6 · Family, Relationships &amp; Favorite Activities</p>
      <h2>Configure Your Family &amp; Sports Orb</h2>
      <p class="hint">Circle helps you plan meaningful family bonding, partner connection, and sports sessions every afternoon and weekend.</p>
      <div class="grid-2 equal" style="gap:10px">
        <div><label class="lab">Partner / Spouse (Optional)</label><input type="text" data-wiz="spouseName" value="${esc(d.spouseName)}" placeholder="e.g., Wife (from Latvia)"></div>
        <div><label class="lab">Kids / Family Members (Optional)</label><input type="text" data-wiz="kidsDesc" value="${esc(d.kidsDesc)}" placeholder="e.g., Son (12) &amp; Daughter (7)"></div>
      </div>
      <div>
        <label class="lab">Tap Your Favorite Sports &amp; Bonding Activities</label>
        <div class="chips">
          ${ALL_SPORTS.map(sp=>{
            const sel=d.favoriteSports.indexOf(sp)>=0;
            return `<button type="button" class="chip ${sel?'sel':''}" data-wiz-sport="${esc(sp)}">${sel?'✓ ':''}${esc(sp)}</button>`;
          }).join('')}
        </div>
      </div>`;
  } else {
    body=`
      <p class="eyebrow">Module 6 of 6 · Home/Auto DIY, Reaffirmation &amp; App Connectors</p>
      <h2>Final Touches: Home/DIY, Affirmation &amp; Integrations</h2>
      <div class="grid-2 equal" style="gap:10px">
        <div><label class="lab">Current Home or Auto DIY Project</label><input type="text" data-wiz="diyTitle" value="${esc(d.diyTitle)}" placeholder="e.g., SUV Oil &amp; Filter Service or AC Tune-Up"></div>
        <div><label class="lab">Tools / Parts Needed</label><input type="text" data-wiz="diyParts" value="${esc(d.diyParts)}" placeholder="e.g., 6qt 0W-20 oil, filter, 14mm socket"></div>
      </div>
      <div>
        <label class="lab">Your Personal Morning Reaffirmation (Read Aloud at Wake-Up)</label>
        <input type="text" data-wiz="affirmation" value="${esc(d.affirmation)}" placeholder="I am a builder, a present parent and partner, and I finish what I start today.">
      </div>
      <div class="card soft">
        <span class="lab">App Connectors (Google Calendar, Sheets, Docs, Gmail, Apple Messages, WhatsApp, Facebook)</span>
        <p class="hint small">As a new user, your app connectors start clean and unlinked. Whenever an agent needs to read, write, or modify an external service—or inside the <b>Integrations</b> menu item—you’ll be prompted to link your own account.</p>
      </div>`;
  }

  root.innerHTML=`
    <div class="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true">
        <div class="wiz-steps">${stepsBar}</div>
        ${body}
        <div class="row" style="justify-content:space-between;margin-top:6px">
          <div>
            ${wizStep>1?`<button class="btn" type="button" id="wizPrevBtn">← Back</button>`:`<button class="btn link" type="button" data-act="close-modal">Skip for now</button>`}
          </div>
          <div class="row">
            ${wizStep<6?`<button class="btn solid" type="button" id="wizNextBtn">Next Module (${wizStep}/6) →</button>`:`<button class="btn solid" type="button" id="wizFinishBtn">Finish &amp; Meet Aura ✓</button>`}
          </div>
        </div>
      </div>
    </div>`;

  const wizFile=$('#wizAvatarFile');
  if(wizFile){
    wizFile.onchange=e=>{
      const f=e.target.files&&e.target.files[0];
      handleAvatarFileUpload(f,(storedVal,previewUrl)=>{
        wizDraft.avatarType='upload';
        wizDraft.avatarData=storedVal;
        wizDraft.avatarPreviewSrc=previewUrl;
        captureWizInputs();
        paintOnboardingModal();
        toast('Custom avatar ready!');
      });
    };
  }
  root.querySelectorAll('[data-wiz-avatar]').forEach(btn=>{
    btn.onclick=()=>{
      captureWizInputs();
      const id=btn.dataset.wizAvatar;
      wizDraft.avatarType='preset';
      wizDraft.avatarPreset=id;
      const pre=AVATAR_PRESETS.find(x=>x.id===id);
      if(pre)wizDraft.avatarPreviewSrc=pre.src;
      paintOnboardingModal();
    };
  });
  root.querySelectorAll('[data-wiz-voice]').forEach(btn=>{
    btn.onclick=()=>{
      captureWizInputs();
      wizDraft.kokoroVoiceId=saveSelectedKokoroVoiceId(btn.dataset.wizVoice);
      paintOnboardingModal();
      previewStudioVoice(wizDraft.kokoroVoiceId);
    };
  });

  const prev=$('#wizPrevBtn');
  if(prev)prev.onclick=()=>{captureWizInputs();wizStep--;paintOnboardingModal();};
  const next=$('#wizNextBtn');
  if(next)next.onclick=()=>{captureWizInputs();wizStep++;paintOnboardingModal();};
  const fin=$('#wizFinishBtn');
  if(fin)fin.onclick=()=>{captureWizInputs();applyOnboardingWizard();};

  const calcBtn=$('#calcProtBtn');
  if(calcBtn)calcBtn.onclick=()=>{
    captureWizInputs();
    const w=+(wizDraft.goalWeightLbs||wizDraft.weightLbs||175);
    wizDraft.proteinTarget=Math.max(100,Math.min(300,Math.round(w)));
    paintOnboardingModal();
  };

  root.querySelectorAll('[data-wiz-dish]').forEach(btn=>{
    btn.onclick=()=>{
      captureWizInputs();
      const id=btn.dataset.wizDish;
      const idx=wizDraft.favoriteDishes.indexOf(id);
      if(idx>=0)wizDraft.favoriteDishes.splice(idx,1);
      else wizDraft.favoriteDishes.push(id);
      paintOnboardingModal();
    };
  });

  const addDishBtn=$('#addCustDishBtn');
  if(addDishBtn)addDishBtn.onclick=()=>{
    captureWizInputs();
    const nm=$('#custDishName').value.trim();
    const pr=+$('#custDishProt').value||45;
    const ingStr=$('#custDishIngs').value.trim();
    if(!nm){toast('Enter a dish name first.');return;}
    const id='cust_'+rid();
    const ings=(ingStr?ingStr.split(','):[nm]).map(x=>({item:x.trim(),cat:'Meat & Seafood'})).filter(x=>x.item);
    const dish={id,name:nm,slot:'Custom Favorite',protein:pr,cals:pr*10,prep:'15 min',ingredients:ings,steps:'Custom favorite high-protein recipe.'};
    wizDraft.customDishes.push(dish);
    wizDraft.favoriteDishes.push(id);
    paintOnboardingModal();
    toast('Added '+nm+' to your favorite dishes!');
  };

  root.querySelectorAll('[data-wiz-sport]').forEach(btn=>{
    btn.onclick=()=>{
      captureWizInputs();
      const sp=btn.dataset.wizSport;
      const idx=wizDraft.favoriteSports.indexOf(sp);
      if(idx>=0)wizDraft.favoriteSports.splice(idx,1);
      else wizDraft.favoriteSports.push(sp);
      paintOnboardingModal();
    };
  });
}

function applyOnboardingWizard(){
  const d=wizDraft;if(!d)return;
  const p=state.profile;
  p.name=d.name.trim()||(currentUser?currentUser.name:'Friend');
  p.age=d.age;
  p.gender=d.gender.trim();
  p.city=d.city.trim();
  p.wakeTime=d.wakeTime||'06:30';
  p.bedTime=d.bedTime||'22:00';
  p.programPack=d.programPack;
  p.avatarType=d.avatarType||'preset';
  p.avatarPreset=d.avatarPreset||'aura_nebula';
  if(d.avatarType==='upload'&&d.avatarData){
    p.avatarData=d.avatarData;
    if(currentUser&&d.avatarPreviewSrc)avatarCache[currentUser.email]=d.avatarPreviewSrc;
  }
  p.auraAudio=!!d.auraAudio;
  p.kokoroVoiceId=getKokoroVoiceMeta(d.kokoroVoiceId).id;
  try{localStorage.setItem(KOKORO_VOICE_STORAGE_KEY,p.kokoroVoiceId);}catch(e){}
  p.auraReminderMins=Math.min(10,Math.max(1,+p.auraReminderMins||10));
  p.weightLbs=d.weightLbs;
  p.goalWeightLbs=d.goalWeightLbs;
  p.proteinTarget=+d.proteinTarget||160;
  p.waterTarget=+d.waterTarget||8;
  p.workoutStyle=d.workoutStyle;
  p.dietStyle=d.dietStyle;
  p.favoriteDishes=d.favoriteDishes.length?d.favoriteDishes:['r1','r3','r4'];
  p.customDishes=d.customDishes||[];
  p.careerBackground=d.careerBackground.trim();
  p.morningTrader=!!d.morningTrader;
  p.resellerLicense=!!d.resellerLicense;
  p.spouseName=d.spouseName.trim();
  p.kidsDesc=d.kidsDesc.trim();
  p.favoriteSports=d.favoriteSports.length?d.favoriteSports:['Pickleball'];
  p.affirmation=d.affirmation.trim()||AFFIRMATIONS[0];
  p.onboarded=true;

  state.shift=Math.max(-90,Math.min(180,mins(p.wakeTime)-mins('06:00')));

  const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  days.forEach((day,i)=>{
    state.mealPlan[day]=p.favoriteDishes[i%p.favoriteDishes.length];
  });

  if(d.venture1.trim()){
    if(state.ventures.length){
      state.ventures[0].name=d.venture1.trim();
      state.ventures[0].next=d.venture1Next.trim()||'Complete 3 validation conversations this week';
      state.ventures[0].active=true;
    } else {
      state.ventures.push({id:rid(),name:d.venture1.trim(),stage:1,next:d.venture1Next.trim()||'Complete 3 validation conversations this week',active:true});
    }
  }
  if(d.venture2.trim()&&state.ventures.length<2){
    state.ventures.push({id:rid(),name:d.venture2.trim(),stage:0,next:'Parked until active venture reaches revenue',active:false});
  }

  if(d.tickers.trim()){
    const syms=d.tickers.split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);
    if(syms.length){
      state.watchlist=syms.map(sym=>({id:rid(),sym,bias:'Watch',level:'Opening 15-min range',note:'Added during personalization setup.'}));
    }
  }

  if(d.hunt1.trim()&&!state.hunts.length){
    state.hunts.push({id:rid(),item:d.hunt1.trim(),maxBuy:+d.hunt1Max||250,estSell:(+d.hunt1Max||250)*1.8,purpose:p.resellerLicense?'Resell Flip':'Personal Deal'});
  }

  if(d.diyTitle.trim()&&!state.projects.length){
    state.projects.push({
      id:rid(),title:d.diyTitle.trim(),cat:'Home / Auto DIY',
      ytQuery:d.diyTitle.trim()+' DIY step by step',estSave:175,
      parts:d.diyParts.trim()||'Basic hand tools & replacement part',
      steps:[
        {t:'Verify all tools and replacement parts before starting',done:false},
        {t:'Watch 5-minute YouTube tutorial walkthrough',done:false},
        {t:'Complete installation & test operation',done:false}
      ]
    });
  }

  if(currentUser){
    currentUser.name=p.name;
    const accs=loadAccounts();
    if(accs[currentUser.email]){accs[currentUser.email].name=p.name;saveAccounts(accs);}
  }

  save();
  $('#modalRoot').innerHTML='';
  updateUserChip();
  updateTopbarChrome();
  triggerAuraReadout('init',null,{speak:p.auraAudio});
  render();
  toast('Your Life Lock In OS is personalized and ready!');
}
