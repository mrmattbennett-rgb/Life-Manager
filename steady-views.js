/* ---------- Navigation Drawer & Topbar Chrome Controller ---------- */
let activeOrbId=null;
let orbCloseTimer=null;
let lastPointerType='mouse';

function openDrawer(){
  const d=$('#navDrawer'),b=$('#drawerBackdrop'),m=$('#menuBtn');
  if(!d||!b)return;
  b.hidden=false;
  d.classList.add('open');
  d.setAttribute('aria-hidden','false');
  if(m)m.setAttribute('aria-expanded','true');
}

function closeDrawer(){
  const d=$('#navDrawer'),b=$('#drawerBackdrop'),m=$('#menuBtn');
  if(!d||!b)return;
  b.hidden=true;
  d.classList.remove('open');
  d.setAttribute('aria-hidden','true');
  if(m)m.setAttribute('aria-expanded','false');
}

function updateTopbarChrome(){
  const p=(state&&state.profile)||{};
  const vBtn=$('#audioToggleBtn');
  if(vBtn){
    vBtn.classList.toggle('on',!!p.auraAudio);
    vBtn.innerHTML=(p.auraAudio?'🔊':'🔇')+' <span class="vp-prefix">Aura </span>Voice';
  }
  const hBtn=$('#homeNavBtn');
  if(hBtn){
    hBtn.classList.toggle('on',VIEW==='today');
    if(VIEW==='today')hBtn.setAttribute('aria-current','page');
    else hBtn.removeAttribute('aria-current');
  }
  refreshAllAvatarImgs();
}

/* ---------- Multi-User Auth Gate & Session Controller ---------- */
let authMode='login';
let resetState={email:'',code:'',sent:false};

function updateUserChip(){
  const nm=$('#userNameDisp'),em=$('#userEmailDisp');
  if(nm&&currentUser)nm.textContent=(state.profile&&state.profile.name)||currentUser.name||'User';
  if(em&&currentUser)em.textContent=currentUser.email;
}

function loginUser(user,isNewAccount){
  currentUser=user;
  try{localStorage.setItem(SESS_KEY,user.email);}catch(e){}
  loadUserData(user);
  $('#authRoot').hidden=true;
  $('#appShell').hidden=false;
  updateUserChip();
  setSync();
  loadAvatarFromIDB(user.email);
  triggerAuraReadout('init',null,{speak:false});
  startAuraWatcher();
  route();
  updateTopbarChrome();
  if(isNewAccount||!state.profile.onboarded){
    openOnboardingModal(1);
  }
}

function logoutUser(){
  if(focus)finishFocus(false);
  stopAuraSpeech();
  closeDrawer();
  currentUser=null;
  try{localStorage.removeItem(SESS_KEY);}catch(e){}
  $('#modalRoot').innerHTML='';
  $('#appShell').hidden=true;
  $('#authRoot').hidden=false;
  authMode='login';
  renderAuthScreen();
  toast('Logged out. Your data is safely stored in your private account.');
}

function renderAuthScreen(){
  const root=$('#authRoot');if(!root)return;
  const accs=Object.values(loadAccounts());
  let formHtml='';

  if(authMode==='login'){
    formHtml=`
      <div>
        <p class="eyebrow">Private Multi-User Life OS</p>
        <h1 style="margin-top:4px">Sign in to Life Lock In</h1>
        <p class="hint">Each account keeps its own private data, Aura avatar, app integrations, meal plan, and preferences.</p>
      </div>
      <form class="stack" id="loginForm" style="gap:12px">
        <div>
          <label class="lab" for="authEmail">Username (Email Address)</label>
          <input type="email" id="authEmail" placeholder="you@example.com" required autocomplete="username">
        </div>
        <div>
          <div class="hd">
            <label class="lab" for="authPass">Password</label>
            <button class="btn sm link" type="button" id="goResetBtn">Forgot password?</button>
          </div>
          <input type="password" id="authPass" placeholder="Enter your password" required autocomplete="current-password">
        </div>
        <button class="btn indigo" type="submit">Sign In to Aura</button>
      </form>
      <div class="sec">
        <div class="hd">
          <span class="hint small">New to Life Lock In? Start fresh with guided setup:</span>
          <button class="btn sm sun" type="button" id="goSignupBtn">Create New Account</button>
        </div>
      </div>
      ${accs.length?`
        <div class="sec">
          <span class="lab">Saved Profiles on This Device (Isolated Data)</span>
          <div class="stack" style="gap:6px">
            ${accs.map(a=>`
              <div class="card soft" style="padding:10px 12px">
                <div class="hd">
                  <div>
                    <b>${esc(a.name)}</b> ${a.isFounder?'<span class="tag sun">Founder Preset</span>':'<span class="tag">Personal</span>'}
                    <p class="hint small mono">${esc(a.email)}</p>
                  </div>
                  <button class="btn sm" type="button" data-quick-email="${esc(a.email)}">${a.isFounder?'1-Click Founder Login':'Select'}</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `:''}`;
  } else if(authMode==='signup'){
    formHtml=`
      <div>
        <p class="eyebrow">Start From Scratch · Guided Personalization</p>
        <h1 style="margin-top:4px">Create Your Account</h1>
        <p class="hint">Your new account starts fresh and launches a 6-module wizard to choose your Aura avatar, voice reminders, dishes, workouts, ventures, and activities.</p>
      </div>
      <form class="stack" id="signupForm" style="gap:12px">
        <div>
          <label class="lab" for="regName">Your First Name</label>
          <input type="text" id="regName" placeholder="e.g., Alex" required>
        </div>
        <div>
          <label class="lab" for="regEmail">Username (Email Address)</label>
          <input type="email" id="regEmail" placeholder="alex@example.com" required autocomplete="username">
        </div>
        <div>
          <label class="lab" for="regPass">Create Password (min 4 chars)</label>
          <input type="password" id="regPass" placeholder="Create a password" required autocomplete="new-password">
        </div>
        <button class="btn indigo" type="submit">Create Account &amp; Meet Aura →</button>
      </form>
      <div class="sec">
        <button class="btn sm link" type="button" id="backLoginBtn">← Already have an account? Sign In</button>
      </div>`;
  } else {
    formHtml=`
      <div>
        <p class="eyebrow">Account Recovery</p>
        <h1 style="margin-top:4px">Reset Password via Email</h1>
        <p class="hint">Enter your account email address to generate a 6-digit recovery code and set a new password.</p>
      </div>
      <form class="stack" id="resetReqForm" style="gap:10px">
        <div>
          <label class="lab" for="rstEmail">Account Email Address</label>
          <div class="inline">
            <input type="email" id="rstEmail" value="${esc(resetState.email)}" placeholder="you@example.com" required>
            <button class="btn sm indigo" type="submit">Send Reset Code</button>
          </div>
        </div>
      </form>
      ${resetState.sent?`
        <div class="card indigo">
          <p class="small"><b>Recovery Email Prepared for ${esc(resetState.email)}</b></p>
          <p class="hint small">Your 6-digit recovery token is <b class="mono">${esc(resetState.code)}</b>. You can also open it in mail below:</p>
          <div class="row">
            <a class="btn sm" href="mailto:${encodeURIComponent(resetState.email)}?subject=${encodeURIComponent('Life Lock In Password Reset Code: '+resetState.code)}&body=${encodeURIComponent('Your Life Lock In 6-digit password reset code is: '+resetState.code)}">Open in Apple Mail ↗</a>
            <a class="btn sm" href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(resetState.email)}&su=${encodeURIComponent('Life Lock In Password Reset Code: '+resetState.code)}&body=${encodeURIComponent('Your Life Lock In 6-digit password reset code is: '+resetState.code)}" target="_blank" rel="noopener">Send via Gmail ↗</a>
          </div>
        </div>
        <form class="stack" id="resetConfirmForm" style="gap:10px">
          <div>
            <label class="lab" for="rstCodeIn">Enter 6-Digit Recovery Code</label>
            <input type="text" id="rstCodeIn" value="${esc(resetState.code)}" placeholder="6-digit code" required>
          </div>
          <div>
            <label class="lab" for="rstNewPass">New Password</label>
            <input type="password" id="rstNewPass" placeholder="Enter new password" required>
          </div>
          <button class="btn indigo" type="submit">Verify Code &amp; Update Password</button>
        </form>
      `:''}
      <div class="sec">
        <button class="btn sm link" type="button" id="backLoginBtn">← Back to Sign In</button>
      </div>`;
  }

  root.innerHTML=`
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="auth-lockup">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <defs>
              <linearGradient id="authCoralSlate" x1="20%" y1="10%" x2="85%" y2="85%">
                <stop offset="0%" stop-color="#F08B6D"/>
                <stop offset="55%" stop-color="#E87A5D"/>
                <stop offset="100%" stop-color="#5B677A"/>
              </linearGradient>
              <linearGradient id="authWarmCoral" x1="15%" y1="0%" x2="80%" y2="95%">
                <stop offset="0%" stop-color="#F28E71"/>
                <stop offset="65%" stop-color="#E87A5D"/>
                <stop offset="100%" stop-color="#B56A63"/>
              </linearGradient>
              <linearGradient id="authSlateBlue" x1="25%" y1="15%" x2="85%" y2="95%">
                <stop offset="0%" stop-color="#8C6D68"/>
                <stop offset="45%" stop-color="#58677B"/>
                <stop offset="100%" stop-color="#4A607A"/>
              </linearGradient>
            </defs>
            <path d="M126 39 C139 43 151 48 161 53 C162 72 160 91 154 108" fill="none" stroke="url(#authSlateBlue)" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M62 46 C53 49 45 51 39 54 C38 86 45 117 65 137 C83 153 113 149 126 128 C135 114 132 94 118 83" fill="none" stroke="url(#authCoralSlate)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M124 72 C124 47 121 25 100 25 C79 25 75 48 75 72 C75 96 61 112 76 129" fill="none" stroke="url(#authWarmCoral)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M68 96 C73 74 97 64 119 72 C141 80 151 106 141 131 C134 147 121 159 106 167" fill="none" stroke="url(#authSlateBlue)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M63 151 C72 162 82 171 93 178" fill="none" stroke="#4A607A" stroke-width="11" stroke-linecap="round"/>
            <path d="M104 159 L104 185 M104 175 L116 175 M118 175 C127 169 136 160 143 150" fill="none" stroke="#4A607A" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="100" cy="98" r="8.5" fill="#E87A5D"/>
            <path d="M95.5 103 L92.5 121 C92.2 122.8 93.6 124.5 95.5 124.5 L104.5 124.5 C106.4 124.5 107.8 122.8 107.5 121 L104.5 103 Z" fill="#E87A5D"/>
          </svg>
          <div>
            <b class="wordmark">LIFE LOCK IN</b>
            <small>Aura · The Adaptive Path</small>
          </div>
        </div>
        ${formHtml}
      </div>
    </div>`;

  const goSignup=$('#goSignupBtn');
  if(goSignup)goSignup.onclick=()=>{authMode='signup';renderAuthScreen();};
  const goReset=$('#goResetBtn');
  if(goReset)goReset.onclick=()=>{
    const emEl=$('#authEmail');
    if(emEl&&emEl.value)resetState.email=emEl.value.trim().toLowerCase();
    authMode='reset';renderAuthScreen();
  };
  const backLogin=$('#backLoginBtn');
  if(backLogin)backLogin.onclick=()=>{authMode='login';resetState.sent=false;renderAuthScreen();};

  root.querySelectorAll('[data-quick-email]').forEach(btn=>{
    btn.onclick=()=>{
      const em=btn.dataset.quickEmail;
      const acc=loadAccounts()[em];
      if(!acc)return;
      if(acc.isFounder){
        loginUser(acc,false);
        toast('Signed in to Matt’s Palm Springs Founder Account.');
      } else {
        const emIn=$('#authEmail'),pIn=$('#authPass');
        if(emIn)emIn.value=em;
        if(pIn)pIn.focus();
        toast('Enter password for '+em+' (or click Forgot password).');
      }
    };
  });

  const loginForm=$('#loginForm');
  if(loginForm)loginForm.onsubmit=e=>{
    e.preventDefault();
    const em=$('#authEmail').value.trim().toLowerCase();
    const pw=$('#authPass').value;
    const accs=loadAccounts();
    const acc=accs[em];
    if(!acc){toast('No account found for '+em+'. Click "Create New Account" below.');return;}
    if(acc.passHash!==simpleHash(pw)&&!(acc.isFounder&&pw==='steady')){
      toast('Incorrect password. Try again or click "Forgot password?".');
      return;
    }
    loginUser(acc,false);
    toast('Welcome back, '+acc.name+'!');
  };

  const signupForm=$('#signupForm');
  if(signupForm)signupForm.onsubmit=e=>{
    e.preventDefault();
    const nm=$('#regName').value.trim();
    const em=$('#regEmail').value.trim().toLowerCase();
    const pw=$('#regPass').value;
    if(pw.length<4){toast('Please choose a password with at least 4 characters.');return;}
    const accs=loadAccounts();
    if(accs[em]){toast('An account with '+em+' already exists. Please sign in.');authMode='login';renderAuthScreen();return;}
    const newUser={email:em,name:nm||em.split('@')[0],passHash:simpleHash(pw),isFounder:false,createdAt:Date.now()};
    accs[em]=newUser;
    saveAccounts(accs);
    const fresh=freshUserDefaults(em,newUser.name);
    localStorage.setItem('steady.user.'+em,JSON.stringify(fresh));
    loginUser(newUser,true);
    toast('Account created! Personalize Aura and your modules.');
  };

  const resetReqForm=$('#resetReqForm');
  if(resetReqForm)resetReqForm.onsubmit=e=>{
    e.preventDefault();
    const em=$('#rstEmail').value.trim().toLowerCase();
    const accs=loadAccounts();
    if(!accs[em]){toast('No account registered under '+em+'.');return;}
    resetState.email=em;
    resetState.code=String(Math.floor(100000+Math.random()*900000));
    resetState.sent=true;
    renderAuthScreen();
    toast('Recovery code generated for '+em+'.');
  };

  const resetConfirmForm=$('#resetConfirmForm');
  if(resetConfirmForm)resetConfirmForm.onsubmit=e=>{
    e.preventDefault();
    const code=$('#rstCodeIn').value.trim();
    const newPw=$('#rstNewPass').value;
    if(code!==resetState.code){toast('Invalid 6-digit recovery code.');return;}
    if(newPw.length<4){toast('New password must be at least 4 characters.');return;}
    const accs=loadAccounts();
    const acc=accs[resetState.email];
    if(!acc)return;
    acc.passHash=simpleHash(newPw);
    saveAccounts(accs);
    resetState={email:'',code:'',sent:false};
    loginUser(acc,false);
    toast('Password updated! You are now signed in.');
  };
}

/* ---------- Views ---------- */
let VIEW='today';

function viewToday(){
  const k=dkey(),n=slotNow(),cur=n.cur;
  const ck=state.checks[k]||{},mDone=(state.morningDone[k]||{}).done;
  const ro=auraState.lastReadout||generateAuraReadout('init',null);
  const avatarSrc=getAvatarSrc();
  const ds=new Date().toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});
  const prof=state.profile||{};

  const orbStates=ORBS.map((o,i)=>{
    const angle=(-90+i*(360/ORBS.length))*Math.PI/180;
    const oxD=(216*Math.cos(angle)).toFixed(1)+'px';
    const oyD=(162*Math.sin(angle)).toFixed(1)+'px';
    const oxM=(124*Math.cos(angle)).toFixed(1)+'px';
    const oyM=(122*Math.sin(angle)).toFixed(1)+'px';
    const st=getTopicStatus(o.id);
    return Object.assign({},o,{oxD,oyD,oxM,oyM,st});
  });

  const greenN=orbStates.filter(o=>o.st.ryg==='green').length;
  const inProgN=n.inProgressCount||0;
  const yellowN=orbStates.filter(o=>o.st.ryg==='yellow').length;
  const redN=orbStates.filter(o=>o.st.ryg==='red').length;
  const indigoOrb=orbStates.find(o=>o.st.status==='indigo');
  const curIsDone=!!ck[cur.id];
  const curInProg=!!cur.isInProgress;
  const curAg=(AG[cur.agent]&&AG[cur.agent].name)||'Aura';
  const shortName=(prof.name||'').split(' (')[0];

  return `
    <div class="home-aura-shell">
      <div class="home-ryg-bar" aria-label="Daily progress status summary">
        <span class="eyebrow">${esc(ds)}${shortName?' · '+esc(shortName):''}</span>
        <div class="ryg-counts">
          ${inProgN?`<span class="ryg-chip c-inprog"><i></i>${inProgN} In Progress</span>`:''}
          ${indigoOrb?`<span class="ryg-chip c-indigo"><i></i>Now: ${esc(indigoOrb.short)}</span>`:''}
          <span class="ryg-chip c-green"><i></i>${greenN} Ready/Done</span>
          <span class="ryg-chip c-yellow"><i></i>${yellowN} Active</span>
          ${redN?`<span class="ryg-chip c-red"><i></i>${redN} Attention</span>`:''}
        </div>
      </div>

      <section class="solar-stage" id="solarStage" aria-label="Aura Personal Guide and Orbiting Life Topics">
        <div class="orbit-ring outer"></div>
        <div class="orbit-ring"></div>

        <div class="aura-core">
          <button class="aura-avatar-btn ${auraState.speaking?'is-speaking':''}" id="auraAvatarBtn" type="button" aria-label="Tap Aura for a spoken check-in and ripple">
            <div class="aura-ripple-layer" id="auraRippleLayer" aria-hidden="true"></div>
            <div class="aura-img-wrap" id="auraImgWrap">
              <img id="auraAvatarImg" src="${esc(avatarSrc)}" alt="Aura Avatar">
            </div>
          </button>
          <span class="aura-core-label">Tap Aura</span>
        </div>

        ${orbStates.map(o=>`
          <button type="button"
            class="orb-anchor"
            data-orb="${o.id}"
            style="--ox-d:${o.oxD};--oy-d:${o.oyD};--ox-m:${o.oxM};--oy-m:${o.oyM}"
            aria-label="${esc(o.label)} — ${esc(o.st.badge)}: ${esc(o.st.summary)}">
            <span class="orb-sphere st-${o.st.status}${o.st.isExecuting?' is-exec':''}">
              <img src="${esc(o.img)}" alt="">
            </span>
            <span class="orb-caption">${esc(o.short)}</span>
          </button>
        `).join('')}

        <div class="orb-spotlight-card" id="orbSpotlight" hidden role="region" aria-live="polite"></div>
      </section>

      <section class="aura-dialogue" id="auraDialogueCard" data-mood="${esc(ro.mood)}" aria-live="polite">
        <div class="aura-speech-hd">
          <span class="ryg-pill st-${esc(ro.mood==='green'?'green':ro.mood==='red'?'red':ro.mood==='yellow'?'yellow':'indigo')}">Aura · Daily Voice</span>
          <div class="row" style="gap:6px">
            <button class="btn xs" type="button" data-act="aura-speak" title="Have Aura read this aloud">🔊 Listen</button>
            <a class="btn xs link" href="#aura">Full Conversation →</a>
          </div>
        </div>
        <div class="aura-headline" id="auraHeadline">${esc(ro.headline)}</div>
        <p class="aura-message" id="auraMessage">${esc(ro.body)}</p>

        ${!mDone&&nowMin()<720?`
          <div class="now-strip">
            <div class="now-strip-info">
              <span class="ryg-pill st-indigo">Morning Gate</span>
              <div class="now-strip-title">2-Minute Morning Ignition (Reaffirmation &amp; Breathing)</div>
            </div>
            <div class="now-strip-actions">
              <button class="btn sm indigo" type="button" data-act="open-morning">Begin Ritual</button>
            </div>
          </div>
        `:`
          <div class="now-strip${curInProg?' is-in-progress':''}">
            <div class="now-strip-info">
              <div class="row" style="gap:6px">
                <span class="ryg-pill st-${curInProg?'yellow':cur.isOverdue?'red':'indigo'}">${curInProg?'▶ IN PROGRESS':cur.isOverdue?'OVERDUE':n.before?'NEXT UP':'NOW · '+fmtMin(slotMin(cur))}</span>
                <span class="tag">${esc(curAg)}</span>
              </div>
              <div class="now-strip-title">${esc(cur.title)}</div>
            </div>
            <div class="now-strip-actions">
              <button class="btn xs ${curInProg?'in-prog-on':''}" type="button" data-act="slot-progress" data-id="${cur.id}" title="Mark actively executing (Yellow)">${curInProg?'▶ Active':'▶ In Progress'}</button>
              <button class="btn xs indigo" type="button" data-act="slot-complete" data-id="${cur.id}">${curIsDone?'✓ Undo':'✓ Complete'}</button>
              <button class="btn xs" type="button" data-act="slot-postpone" data-id="${cur.id}">⏱ +30m</button>
              <button class="btn xs" type="button" data-act="slot-miss" data-id="${cur.id}">Skip</button>
              <button class="dots-btn" type="button" data-act="slot-menu" data-id="${cur.id}" title="Edit, frequency &amp; share" aria-label="Block options">⋯</button>
            </div>
          </div>
        `}

        <form class="inline" data-form="aura-inline">
          <input type="text" placeholder="Talk to Aura (e.g. “I’m distracted”, “Market check”, “Dinner plan”)…" autocomplete="off">
          <button class="btn sm indigo" type="submit">Ask Aura</button>
        </form>
      </section>
    </div>`;
}

function bindHomeStage(){
  const stage=$('#solarStage'),spot=$('#orbSpotlight'),avBtn=$('#auraAvatarBtn');
  if(!stage)return;

  if(avBtn){
    avBtn.onclick=()=>{
      triggerAuraReadout('tap',null,{
        speak:true,
        forceSpeak:true,
        ripple:true,
        chime:true
      });
    };
  }

  function showOrbSpotlight(orbId){
    clearTimeout(orbCloseTimer);
    activeOrbId=orbId;
    stage.classList.add('has-active-orb');
    stage.querySelectorAll('.orb-anchor').forEach(el=>{
      el.classList.toggle('is-active',el.dataset.orb===orbId);
    });
    const orbDef=ORBS.find(o=>o.id===orbId);
    if(!orbDef||!spot)return;
    const st=getTopicStatus(orbId);
    spot.innerHTML=`
      <div class="spot-hd">
        <b>${esc(orbDef.label)}</b>
        <span class="ryg-pill st-${st.status}">${esc(st.badge)}</span>
      </div>
      <p>${esc(st.summary)}</p>
      <span class="spot-cta">Click orb to open ${esc(orbDef.short)} →</span>`;

    // Position spotlight adjacent to the in-place expanded orb without overlapping Aura or the orb
    const anchor=stage.querySelector(`[data-orb="${orbId}"]`);
    if(anchor && window.innerWidth>=680){
      const sr=stage.getBoundingClientRect();
      const ar=anchor.getBoundingClientRect();
      const ax=ar.left-sr.left+ar.width/2;
      const ay=ar.top-sr.top+ar.height/2;
      const cx=sr.width/2,cy=sr.height/2;
      const cands=[
        [ax+170,ay],
        [ax-170,ay],
        [ax,ay+122],
        [ax,ay-122],
        [ax-42,ay+126],
        [ax-42,ay-126],
        [ax+42,ay+126],
        [ax+42,ay-126],
        [cx+196,cy-155],
        [cx-196,cy-155]
      ];
      let best=[Math.max(115,Math.min(sr.width-115,ax+170)),Math.max(66,Math.min(sr.height-66,ay))];
      let bestScore=1e9;
      cands.forEach(([px,py])=>{
        const sx=Math.max(115,Math.min(sr.width-115,px));
        const sy=Math.max(66,Math.min(sr.height-66,py));
        // Card is 218x~128 (half 109x66); Aura img is 148x148 (half 74x74)
        const oaX=Math.max(0,194-Math.abs(sx-cx));
        const oaY=Math.max(0,150-Math.abs(sy-cy));
        // Orb expanded 1.42x is ~100x100 (half 50x50)
        const ooX=Math.max(0,164-Math.abs(sx-ax));
        const ooY=Math.max(0,118-Math.abs(sy-ay));
        const dist=Math.hypot(sx-ax,sy-ay)*0.15;
        const score=(oaX*oaY*12)+(ooX*ooY*5)+dist;
        if(score<bestScore){bestScore=score;best=[sx,sy];}
      });
      spot.style.setProperty('--spot-x',best[0].toFixed(0)+'px');
      spot.style.setProperty('--spot-y',best[1].toFixed(0)+'px');
    }

    spot.hidden=false;
    spot.onclick=()=>{location.hash=orbId;};
  }

  function scheduleClearOrb(){
    clearTimeout(orbCloseTimer);
    orbCloseTimer=setTimeout(()=>{
      activeOrbId=null;
      stage.classList.remove('has-active-orb');
      stage.querySelectorAll('.orb-anchor').forEach(el=>el.classList.remove('is-active'));
      if(spot)spot.hidden=true;
    },220);
  }

  stage.querySelectorAll('.orb-anchor').forEach(anchor=>{
    const oid=anchor.dataset.orb;
    anchor.addEventListener('pointerdown',e=>{lastPointerType=e.pointerType||'mouse';});
    anchor.addEventListener('mouseenter',()=>showOrbSpotlight(oid));
    anchor.addEventListener('mouseleave',scheduleClearOrb);
    anchor.addEventListener('focus',()=>showOrbSpotlight(oid));
    anchor.addEventListener('blur',scheduleClearOrb);
    anchor.addEventListener('click',e=>{
      e.preventDefault();
      if(lastPointerType==='touch' && activeOrbId!==oid){
        showOrbSpotlight(oid);
        return;
      }
      location.hash=oid;
    });
  });

  if(spot){
    spot.addEventListener('mouseenter',()=>clearTimeout(orbCloseTimer));
    spot.addEventListener('mouseleave',scheduleClearOrb);
  }
}

/* ---------- Guided Topic Shared Aura Focal Stage & Quick '+' Scheduler ---------- */
function renderPlusBtn(title,agent,detail,dur){
  return `<button class="plus-btn" type="button" data-act="quick-schedule" data-title="${esc(title)}" data-agent="${esc(agent||'anchor')}" data-detail="${esc(detail||'')}" data-dur="${+dur||45}" title="Add &quot;${esc(title)}&quot; to Today’s Agenda or a Future Day" aria-label="Schedule ${esc(title)}">+</button>`;
}

function renderTopicAuraStage(topicId,customPlaceholder){
  const orb=ORBS.find(o=>o.id===topicId)||{label:'Life Lock In',short:'Topic'};
  const st=getTopicStatus(topicId);
  const ro=generateTopicAuraReadout(topicId);
  const avSrc=getAvatarSrc();
  const agKey=topicId==='meals'?'meals':topicId==='markets'?'ticker':topicId==='deals'?'scout':topicId==='diy'?'wrench':topicId==='launch'?'launch':topicId==='family'?'circle':topicId==='body'?'body':'anchor';
  const agName=(AG[agKey]&&AG[agKey].name)||'Aura';
  return `
    <section class="topic-aura-hero" id="topicAuraHero" data-topic="${esc(topicId)}" data-mood="${esc(ro.mood)}">
      <div class="topic-aura-top">
        <button class="aura-avatar-btn sm ${auraState.speaking?'is-speaking':''}" id="auraAvatarBtn" type="button" aria-label="Tap Aura for spoken ${esc(orb.label)} guidance">
          <div class="aura-ripple-layer" id="auraRippleLayer" aria-hidden="true"></div>
          <div class="aura-img-wrap" id="auraImgWrap">
            <img id="auraAvatarImg" src="${esc(avSrc)}" alt="Aura Avatar">
          </div>
        </button>
        <div class="topic-aura-meta">
          <div class="topic-aura-title-row">
            <div>
              <p class="eyebrow">${esc(agName)} Topic · Guided by Aura</p>
              <h1>${esc(orb.label)}</h1>
            </div>
            <div class="row" style="gap:6px">
              <span class="ryg-pill st-${esc(st.status)}">${esc(st.badge)}</span>
              <button class="btn xs" type="button" data-act="topic-aura-speak" data-topic="${esc(topicId)}">🔊 Listen</button>
            </div>
          </div>
          <div class="aura-headline" id="auraHeadline" style="font-size:15.5px">${esc(ro.headline)}</div>
          <p class="aura-message" id="auraMessage" style="font-size:13px">${esc(ro.body)}</p>
        </div>
      </div>
      <form class="inline" data-form="topic-aura" data-topic="${esc(topicId)}">
        <input type="text" placeholder="${esc(customPlaceholder||'Tell Aura about '+orb.label+' to propagate into your profile & tasks…')}" autocomplete="off">
        <button class="btn sm indigo" type="submit">Update via Aura</button>
      </form>
    </section>`;
}

function bindTopicAuraStage(topicId){
  const btn=$('#auraAvatarBtn');
  if(!btn)return;
  btn.onclick=()=>{
    const ro=generateTopicAuraReadout(topicId);
    spawnWaterRipples();
    playAuraChime('tap');
    speakAura(ro.headline+'. '+ro.body,{force:true});
  };
}

/* ---------- Full Aura Conversation View (#aura / #chief) ---------- */
function viewAura(){
  const chips=Object.keys(QUICK).map(k=>`<button class="chip" data-act="quick" data-q="${k}">${esc(QUICK[k].label)}</button>`).join('');
  const msgs=state.messages,prof=state.profile||{},avSrc=getAvatarSrc();
  return `
    <header class="page-head">
      <div class="row" style="gap:14px">
        <img src="${esc(avSrc)}" alt="Aura Avatar" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:2.5px solid var(--indigo-bright);box-shadow:0 0 18px rgba(99,102,241,0.65)">
        <div>
          <p class="eyebrow">Aura · Personal Guide &amp; Daily Voice</p>
          <h1>Conversation with Aura</h1>
        </div>
      </div>
      <div class="row">
        <a class="btn sm" href="#prefs">Voice Studio &amp; Avatar</a>
        <button class="btn sm" data-act="clear-chat">Clear History</button>
      </div>
    </header>
    <div class="chips">${chips}</div>
    <div class="thread" id="thread">
      ${!msgs.length?`<div class="msg bot"><p class="meta"><img class="msg-av" src="${esc(avSrc)}" alt="">Aura · Ready</p><p class="body">Hello ${esc(prof.name||'friend')}. I’m Aura (${esc(prof.programPack||'Life Lock In')}). I’m here as your grounded voice throughout the day across:\n• Structure &amp; Schedule (Anchor + Spark) · Body &amp; Workouts · Meals &amp; Protein (Nourish)\n• Morning Stock Markets (Ticker) · Deals &amp; Reselling (Scout) · Home &amp; Auto DIY (Wrench)\n• Career &amp; Ventures (Launch) · Family &amp; ${(prof.favoriteSports||[]).slice(0,3).join(', ')||'Sports'} (Circle)\n\nTap any prompt above or tell me what’s pulling at your focus right now.</p></div>`:''}
      ${msgs.map(m=>{
        const you=m.from==='you',who=you?'You':'Aura';
        return `<div class="msg ${you?'you':'bot'}"><p class="meta">${!you?`<img class="msg-av" src="${esc(avSrc)}" alt="">`:''}${esc(who)} · ${esc(clockOf(m.ts))}</p><div class="body">${esc(m.t)}</div>${m.tasks&&m.tasks.length?`<div class="issued"><b>Actions Issued:</b> ${m.tasks.map(t=>`<span class="tag">${esc((AG[t.agent]||AG.aura).name)}</span> ${esc(t.title)}`).join(' · ')}</div>`:''}</div>`;
      }).join('')}
    </div>
    <form class="card" data-form="chat" style="max-width:820px">
      <label class="lab" for="chatIn">Message Aura</label>
      <textarea id="chatIn" rows="2" placeholder="Ask Aura to plan your next 90 minutes, evaluate a trade/flip, or adjust your schedule…"></textarea>
      <div class="hd">
        <span class="hint small">Aura updates your daily progression and specialist topic tasks automatically.</span>
        <button class="btn indigo" type="submit">Send to Aura</button>
      </div>
    </form>`;
}

/* ---------- Guided Topic 1: Schedule, Focus & Progression (#schedule) ---------- */
function viewSchedule(){
  const todayStr=dkey();
  const viewDate=selectedDateStr||todayStr;
  const isToday=(viewDate===todayStr);
  const viewDayIdx=parseYmd(viewDate).getDay();
  const weekDates=weekDatesFor(viewDate);
  const k=todayStr,ck=isToday?(state.checks[k]||{}):{};
  const dayList=buildDaySchedule(viewDate);
  const doneN=isToday?dayList.filter(s=>ck[s.id]).length:0;
  const pct=dayList.length?Math.round(doneN/dayList.length*100):0;
  const n=slotNow(),cur=n.cur,b=getBig3(k);
  const futureItems=(state.customSlots||[]).filter(s=>s.specificDate&&s.specificDate>todayStr).sort((a,b)=>a.specificDate.localeCompare(b.specificDate)||mins(a.t)-mins(b.t));

  return `
    <div class="topic-aura-shell">
      ${renderTopicAuraStage('schedule','Tell Aura an activity or time to add or shift (e.g. “Dentist at 2:30 PM” or “Workout at 5 PM”)…')}

      <section class="card">
        <div class="hd">
          <div>
            <h3>${DAY_NAMES[viewDayIdx]} · ${esc(viewDate)}${isToday?' (Today)':''} · ${doneN}/${dayList.length} Done</h3>
            <p class="hint small">Indigo = Next Now · Yellow = In Progress · Green = Done · Red = Overdue</p>
          </div>
          <div class="row" style="gap:6px">
            <input type="date" data-field="sched-date" value="${esc(viewDate)}" style="width:auto;min-height:32px;padding:4px 8px;font-size:12px" aria-label="Choose schedule date">
            ${!isToday?`<button class="btn xs indigo" type="button" data-act="select-date" data-date="${todayStr}">Today</button>`:''}
            <button class="btn xs sun" type="button" data-act="block-time">+ Obligation</button>
            <button class="btn xs" type="button" data-act="add-custom-slot">+ Block</button>
          </div>
        </div>

        <div class="day-bar" role="tablist" aria-label="View schedule by day">
          ${weekDates.map((ds,i)=>`<button type="button" class="${ds===viewDate?'on':''}" data-act="select-date" data-date="${ds}">${DAY_NAMES[i]} ${ds.slice(8)}${ds===todayStr?' •':''}</button>`).join('')}
        </div>
        ${isToday?`<div class="bar good"><i style="width:${pct}%"></i></div>`:''}

        <ol class="tl">
          ${dayList.map(s=>{
            const isInProg=!!s.isInProgress;
            const isCur=isToday&&!n.before&&s.id===cur.id&&!ck[s.id]&&!s.isMissed&&!isInProg;
            const agName=(AG[s.agent]&&AG[s.agent].name)||'Aura';
            const freqStr=fmtFreq(s.days,s.specificDate);
            const rowCls=[
              ck[s.id]?'done':'',
              isInProg?'in-progress':'',
              isCur?'cur':'',
              s.isOverdue?'overdue':'',
              s.isMissed?'missed':'',
              s.wasPostponed?'postponed':'',
              s.isObligation?'ob':'',
              s.isAutoFill?'autofill':''
            ].filter(Boolean).join(' ');
            return `<li class="${rowCls}">
              <span class="t">${fmtMin(slotMin(s)).replace(' am','a').replace(' pm','p')}${s.dur?`<br><small class="hint" style="font-size:10px">${s.dur}m</small>`:''}</span>
              <div>
                <div class="ttl">
                  <span>${esc(s.title)}</span>
                  ${s.isObligation?'<span class="tag sun">Obligation</span>':`<span class="tag">${esc(agName)}</span>`}
                  ${isInProg?'<span class="ryg-pill st-yellow">IN PROGRESS</span>':''}
                  ${isCur?'<span class="flag">NOW</span>':''}
                  ${s.isOverdue?'<span class="tag crit">Overdue</span>':''}
                  ${freqStr!=='Daily'&&!s.isAutoFill?`<span class="freq-pill">${esc(freqStr)}</span>`:''}
                </div>
                <p class="det">${esc(s.detail)}</p>
              </div>
              <div class="tl-ctrl">
                ${isToday&&!ck[s.id]?`<button class="btn xs ${isInProg?'in-prog-on':''}" type="button" data-act="slot-progress" data-id="${s.id}" title="${isInProg?'Executing (Yellow) — click to pause':'Mark In Progress (Yellow)'}">▶</button>`:''}
                ${isToday?`<label class="chk"><input type="checkbox" data-field="slot" data-id="${s.id}" ${ck[s.id]?'checked':''}></label>`:''}
                <button class="dots-btn" type="button" data-act="slot-menu" data-id="${s.id}" title="Edit, frequency &amp; share" aria-label="Options for ${esc(s.title)}">⋯</button>
              </div>
            </li>`;
          }).join('')}
        </ol>
      </section>

      <details class="topic-drawer-card">
        <summary><span>Upcoming Future Scheduled Items (${futureItems.length})</span><span class="hint small">Dates ahead</span></summary>
        <div class="topic-drawer-body">
          ${futureItems.length?`<ul class="list">${futureItems.map(s=>`
            <li>
              <div>
                <span class="tag indigo">${esc(s.specificDate)} · ${fmtMin(mins(s.t))}</span>
                <b>${esc(s.title)}</b>
                <p class="hint small">${esc(s.detail)}</p>
              </div>
              <div class="row" style="gap:4px">
                <button class="btn xs" type="button" data-act="select-date" data-date="${esc(s.specificDate)}">Open Day</button>
                <button class="dots-btn" type="button" data-act="slot-menu" data-id="${s.id}" aria-label="Options">⋯</button>
              </div>
            </li>`).join('')}</ul>`:'<p class="hint small">No future one-time items queued yet. Tap + on any recipe, exercise, or activity to schedule ahead.</p>'}
        </div>
      </details>

      <details class="topic-drawer-card">
        <summary><span>Big 3, Tasks, Focus Timer &amp; Calendar Export</span><span class="hint small">${state.tasks.filter(t=>!t.done).length} open tasks · ${state.focus[k]||0}m focus</span></summary>
        <div class="topic-drawer-body">
          <div>
            <span class="lab">Today’s Big 3 Outcomes</span>
            <ul class="big3">
              ${b.map((x,i)=>`<li class="${x.done?'done':''}"><label class="chk"><input type="checkbox" data-field="big3d" data-i="${i}" ${x.done?'checked':''}></label><input type="text" data-field="big3" data-i="${i}" value="${esc(x.t)}" placeholder="${i===0?'#1 Revenue / Venture / Career move':'Outcome #'+(i+1)}"></li>`).join('')}
            </ul>
          </div>
          <div>
            <div class="hd"><span class="lab" style="margin:0">Focus Timer &amp; Shift</span><div class="row"><button class="btn xs" data-act="shift" data-n="-15">−15m</button><button class="btn xs" data-act="shift" data-n="15">+15m</button><button class="btn xs" data-act="export-ics">Export .ics</button></div></div>
            ${focus?`<div class="clock" id="clock" style="font-size:34px">${fmtClock(focus.end-Date.now())}</div><button class="btn sm" data-act="focus-end">Finish Focus</button>`
            :`<div class="row" style="margin-top:6px"><button class="btn xs indigo" data-act="focus-start" data-min="25">25m Sprint</button><button class="btn xs" data-act="focus-start" data-min="45">45m Deep</button><button class="btn xs" data-act="social" data-n="5">+5m Social (${state.social[k]||0}/${state.budget}m)</button></div>`}
          </div>
          ${state.tasks.length?`<div><div class="hd"><span class="lab" style="margin:0">Active Tasks</span><button class="btn xs link" data-act="tasks-clear">Clear Done</button></div><ul class="list">${state.tasks.slice(-6).reverse().map(t=>`<li><label class="chk"><input type="checkbox" data-field="task" data-id="${t.id}" ${t.done?'checked':''}></label><div style="${t.done?'text-decoration:line-through;color:var(--ink-2)':''}"><span class="tag">${esc((AG[t.agent]||AG.aura).name)}</span> ${esc(t.title)}</div>${renderPlusBtn(t.title,t.agent,'Scheduled from task list',30)}</li>`).join('')}</ul></div>`:''}
          <form class="inline" data-form="park"><input type="text" id="parkIn" placeholder="Park a distraction for later…"><button class="btn xs" type="submit">Park</button></form>
          ${state.parking.length?`<ul class="list">${state.parking.slice(-4).reverse().map(p=>`<li><div>${esc(p.t)}</div><button class="btn xs link" data-act="park-del" data-id="${p.id}">Clear</button></li>`).join('')}</ul>`:''}
        </div>
      </details>
    </div>`;
}

/* ---------- Guided Topic 2: Body & Fitness (#body) ---------- */
function viewBody(){
  const k=dkey(),prof=state.profile||{},wTarget=prof.waterTarget||10;
  const wat=state.water[k]||0,wDone=state.workoutDone[k]||{};
  const watPct=Math.min(100,Math.round(wat/wTarget*100));
  const workouts=activeWorkouts();
  const bodyBlocks=buildDaySchedule(dkey()).filter(s=>s.agent==='body');
  const ck=state.checks[k]||{};

  return `
    <div class="topic-aura-shell">
      ${renderTopicAuraStage('body','Tell Aura your water, weight, or a workout to add (e.g. “2 glasses water” or “20 min kettlebell flow”)…')}

      <section class="card">
        <div class="hd">
          <div class="topic-metric-row">
            <span class="ryg-pill st-${wat>=wTarget?'green':wat>=wTarget*0.5?'yellow':'red'}">Hydration ${wat}/${wTarget} (${watPct}%)</span>
            ${prof.weightLbs?`<span class="tag">Weight: ${esc(prof.weightLbs)}${prof.goalWeightLbs?' → '+esc(prof.goalWeightLbs):''} lbs</span>`:''}
          </div>
          <div class="row" style="gap:6px">
            <button class="btn xs indigo" data-act="water" data-n="1">+1 Glass</button>
            <button class="btn xs" data-act="water" data-n="2">+2 Bottle</button>
            <a class="btn xs link" href="#meals">Meals →</a>
          </div>
        </div>
        <div class="bar good"><i style="width:${watPct}%"></i></div>

        <h3 style="margin-top:4px;margin-bottom:2px">Workouts &amp; Exercises (${workouts.length})</h3>
        ${workouts.map(w=>`
          <div class="card soft" style="padding:12px 14px">
            <div class="hd">
              <div>
                <b>${esc(w.name)}</b>
                <p class="hint small">${esc(w.focus)}</p>
              </div>
              <div class="row" style="gap:6px">
                ${renderPlusBtn(w.name,'body',w.focus,40)}
                <button class="btn xs ${wDone[w.id]?'solid':'indigo'}" data-act="workout-toggle" data-id="${w.id}">${wDone[w.id]?'Done ✓':'Mark Done'}</button>
              </div>
            </div>
            <details style="margin-top:4px">
              <summary class="hint small" style="cursor:pointer">Exercises &amp; drills (${(w.blocks||[]).length})</summary>
              <ul class="list" style="margin-top:6px">${(w.blocks||[]).map(b=>`<li><div>${esc(b)}</div>${renderPlusBtn(clip(b,46),'body',w.name,20)}</li>`).join('')}</ul>
            </details>
          </div>
        `).join('')}
      </section>

      <details class="topic-drawer-card">
        <summary><span>Today’s Body &amp; Recovery Blocks (${bodyBlocks.length})</span><span class="hint small">Track execution</span></summary>
        <div class="topic-drawer-body">
          <ul class="list">
            ${bodyBlocks.map(s=>{
              const inP=!!s.isInProgress;
              return `<li>
                <label class="chk"><input type="checkbox" data-field="slot" data-id="${s.id}" ${ck[s.id]?'checked':''}></label>
                <div><b>${esc(s.title)}</b> <span class="mono small">(${fmtMin(slotMin(s))})</span><p class="hint small">${esc(s.detail)}</p></div>
                <div class="row" style="gap:4px">
                  <button class="btn xs ${inP?'in-prog-on':''}" type="button" data-act="slot-progress" data-id="${s.id}" title="Mark In Progress (Yellow)">▶</button>
                  ${renderPlusBtn(s.title,'body',s.detail,s.dur||45)}
                </div>
              </li>`;
            }).join('')}
          </ul>
        </div>
      </details>
    </div>`;
}

/* ---------- Guided Topic 3: Meals & Nutrition (#meals) ---------- */
function viewMeals(){
  const k=dkey(),prof=state.profile||{},pTarget=prof.proteinTarget||180;
  const prot=state.protein[k]||0,protPct=Math.min(100,Math.round(prot/pTarget*100));
  const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const recs=activeRecipes();
  const shopMap={'Meat & Seafood':[],'Dairy & Eggs':[],'Produce':[],'Pantry':[]};
  const seen={};
  days.forEach(d=>{
    const r=recs.find(x=>x.id===state.mealPlan[d])||RECIPES.find(x=>x.id===state.mealPlan[d])||recs[0];
    if(r&&r.ingredients){
      r.ingredients.forEach(ing=>{
        if(!seen[ing.item]){seen[ing.item]=true;(shopMap[ing.cat]=shopMap[ing.cat]||[]).push(ing.item);}
      });
    }
  });
  state.customGroceries.forEach(g=>{if(!seen[g]){seen[g]=true;shopMap['Pantry'].push(g);}});

  return `
    <div class="topic-aura-shell">
      ${renderTopicAuraStage('meals','Tell Aura a dish to add or log protein (e.g. “Add Grilled Mahi Mahi Tacos 52g” or “Log 40g shake”)…')}

      <section class="card">
        <div class="hd">
          <span class="ryg-pill st-${prot>=pTarget?'green':prot>=pTarget*0.5?'yellow':'red'}">Protein Today: ${prot}g / ${pTarget}g (${protPct}%)</span>
          <div class="row" style="gap:6px">
            <button class="btn xs indigo" data-act="prot" data-n="40">+40g</button>
            <button class="btn xs" data-act="prot" data-n="25">+25g</button>
            <button class="btn xs" data-act="prot" data-n="-20">−20g</button>
          </div>
        </div>
        <div class="bar good"><i style="width:${protPct}%"></i></div>

        <div class="hd" style="margin-top:4px"><h3 style="margin:0">High-Protein Recipes (${recs.length})</h3><a class="btn xs link" href="#prefs">Manage Favorites</a></div>
        <ul class="list">
          ${recs.map(r=>`
            <li>
              <div>
                <div class="row" style="gap:6px">
                  <b>${esc(r.name)}</b>
                  <span class="tag good">${r.protein}g protein</span>
                  <span class="hint small">${esc(r.prep||'15 min')}</span>
                </div>
                <details style="margin-top:4px">
                  <summary class="hint small" style="cursor:pointer">Prep steps &amp; ingredients</summary>
                  <p class="hint small" style="margin:6px 0">${esc(r.steps||'')}</p>
                  <p class="small"><b>Ingredients:</b> ${(r.ingredients||[]).map(i=>esc(i.item)).join(' · ')}</p>
                </details>
              </div>
              ${renderPlusBtn('Prep: '+r.name,'meals',`${r.protein}g protein · ${r.prep||'20 min'}`,35)}
            </li>
          `).join('')}
        </ul>
      </section>

      <details class="topic-drawer-card">
        <summary><span>Weekly Meal Plan (Mon–Sun)</span><span class="hint small">Select nightly recipe</span></summary>
        <div class="topic-drawer-body">
          <table class="tbl">
            <thead><tr><th>Day</th><th>Selected High-Protein Recipe</th><th>Protein</th></tr></thead>
            <tbody>
              ${days.map(d=>{
                const curR=recs.find(r=>r.id===state.mealPlan[d])||RECIPES.find(r=>r.id===state.mealPlan[d])||recs[0];
                return `<tr>
                  <td><b>${d}</b></td>
                  <td><select data-field="meal-day" data-day="${d}">${recs.map(r=>`<option value="${r.id}" ${r.id===curR.id?'selected':''}>${esc(r.name)} (${r.protein}g)</option>`).join('')}</select></td>
                  <td class="mono"><b>${curR.protein}g</b></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </details>

      <details class="topic-drawer-card">
        <summary><span>Weekly Grocery Shopping List</span><span class="hint small">Auto-built from meal plan</span></summary>
        <div class="topic-drawer-body">
          <div class="row" style="justify-content:space-between">
            <form class="inline" data-form="grocery" style="flex:1"><input type="text" placeholder="Add grocery item…"><button class="btn xs" type="submit">Add</button></form>
            <button class="btn xs" data-act="copy-grocery">Copy</button>
          </div>
          ${Object.keys(shopMap).map(cat=>shopMap[cat].length?`
            <div>
              <span class="lab">${esc(cat)}</span>
              <ul class="list">
                ${shopMap[cat].map(item=>{
                  const ck=!!state.groceryChecked[item];
                  return `<li><label class="chk" style="min-height:28px;min-width:28px"><input type="checkbox" data-field="groc-chk" data-item="${esc(item)}" ${ck?'checked':''}></label><div style="${ck?'text-decoration:line-through;color:var(--ink-2)':''}">${esc(item)}</div></li>`;
                }).join('')}
              </ul>
            </div>`:'').join('')}
          <button class="btn xs link" data-act="clear-grocery-checks">Uncheck All</button>
        </div>
      </details>
    </div>`;
}

/* ---------- Guided Topic 4: Markets (#markets) ---------- */
function viewMarkets(){
  const k=dkey(),rules=state.tradeRules;
  const todayTrades=state.trades.filter(t=>t.date===k);
  const todayPnl=todayTrades.reduce((a,t)=>a+(+t.pnl||0),0);
  const allChecked=rules.checklist.every(Boolean);

  return `
    <div class="topic-aura-shell">
      ${renderTopicAuraStage('markets','Tell Aura a ticker to watch or log a trade P&L (e.g. “Watch AMD breakout 145” or “+180 NVDA”)…')}

      <section class="card">
        <div class="hd">
          <div class="topic-metric-row">
            <span class="tag ${todayPnl>=0?'good':'crit'}">Today P&amp;L: $${todayPnl}</span>
            <span class="tag sun">Hard Stop: ${esc(rules.stopTime)} AM (${todayTrades.length}/${rules.maxTrades})</span>
          </div>
          <span class="ryg-pill st-${allChecked?'green':'yellow'}">${allChecked?'Pre-Trade Cleared':'Checklist Pending'}</span>
        </div>

        <h3 style="margin-top:4px;margin-bottom:2px">Morning Watchlist &amp; Setups (${state.watchlist.length})</h3>
        <ul class="list">
          ${state.watchlist.map(w=>`
            <li>
              <div>
                <b>${esc(w.sym)}</b> <span class="tag">${esc(w.bias)}</span> · <span class="mono small">${esc(w.level)}</span>
                <p class="hint small">${esc(w.note)}</p>
              </div>
              <div class="row" style="gap:4px">
                ${renderPlusBtn('Review '+w.sym+' Trade Setup','ticker',w.level+' · '+w.note,30)}
                <a class="btn xs" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(w.sym)}" target="_blank" rel="noopener">Chart ↗</a>
                <button class="btn xs link" data-act="watch-del" data-id="${w.id}">×</button>
              </div>
            </li>
          `).join('')}
        </ul>
        <form class="grid-3" data-form="watch" style="gap:8px;margin-top:4px">
          <input type="text" name="sym" placeholder="Ticker (e.g. AAPL)" required>
          <input type="text" name="level" placeholder="Key level / trigger" required>
          <div class="inline"><input type="text" name="note" placeholder="Catalyst"><button class="btn xs indigo" type="submit">Add</button></div>
        </form>
      </section>

      <details class="topic-drawer-card">
        <summary><span>Pre-Trade 3-Step Impulse Gate</span><span class="hint small">${allChecked?'Cleared':'3 checks required'}</span></summary>
        <div class="topic-drawer-body">
          <label class="row" style="cursor:pointer"><input type="checkbox" data-field="tr-chk" data-i="0" ${rules.checklist[0]?'checked':''}> <span><b>1. Setup &amp; Catalyst:</b> Clear level + volume (no chasing).</span></label>
          <label class="row" style="cursor:pointer"><input type="checkbox" data-field="tr-chk" data-i="1" ${rules.checklist[1]?'checked':''}> <span><b>2. Defined Risk:</b> Hard stop inside $${rules.maxLoss} daily max loss.</span></label>
          <label class="row" style="cursor:pointer"><input type="checkbox" data-field="tr-chk" data-i="2" ${rules.checklist[2]?'checked':''}> <span><b>3. Time Window:</b> Before ${esc(rules.stopTime)} AM (${todayTrades.length}/${rules.maxTrades} used).</span></label>
        </div>
      </details>

      <details class="topic-drawer-card">
        <summary><span>Trade Journal &amp; Log (${state.trades.length})</span><span class="hint small">Record setups</span></summary>
        <div class="topic-drawer-body">
          <form class="grid-3" data-form="trade" style="gap:8px">
            <input type="text" name="sym" placeholder="Ticker" required>
            <input type="number" name="pnl" placeholder="P&L $ (150 or -80)" required>
            <div class="inline"><input type="text" name="setup" placeholder="Setup / lesson" required><button class="btn xs indigo" type="submit">Log</button></div>
          </form>
          <table class="tbl">
            <thead><tr><th>Date</th><th>Ticker</th><th>Setup</th><th>P&amp;L</th></tr></thead>
            <tbody>
              ${state.trades.slice().reverse().map(t=>`<tr><td class="mono small">${esc(t.date.slice(5))}</td><td><b>${esc(t.sym)}</b></td><td class="small">${esc(t.setup)}</td><td class="mono"><span class="tag ${(+t.pnl)>=0?'good':'crit'}">${(+t.pnl)>=0?'+$'+t.pnl:'-$'+Math.abs(t.pnl)}</span></td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </details>
    </div>`;
}

/* ---------- Guided Topic 5: Deals & Arbitrage (#deals) ---------- */
function viewDeals(){
  const totalProfit=state.flips.reduce((a,f)=>a+((+f.sell||0)-(+f.buy||0)-(+f.fees||0)),0);
  return `
    <div class="topic-aura-shell">
      ${renderTopicAuraStage('deals','Tell Aura a deal or flip to hunt (e.g. “Hunt Standing Desk under $180”)…')}

      <section class="card">
        <div class="hd">
          <span class="tag good">Pipeline Net Profit: $${totalProfit}</span>
          <button class="btn xs indigo" data-act="focus-start" data-min="30">Start 30m Hunt Timer</button>
        </div>
        <h3 style="margin-top:4px;margin-bottom:2px">Deal Watchlist Targets (${state.hunts.length})</h3>
        ${state.hunts.length?`<ul class="list">
          ${state.hunts.map(h=>{
            const q=encodeURIComponent(h.item);
            const estMargin=h.estSell>0?(h.estSell-h.maxBuy):0;
            return `<li>
              <div>
                <b>${esc(h.item)}</b> <span class="tag">${esc(h.purpose)}</span>
                <p class="hint small">Max Buy: <b class="mono">$${h.maxBuy}</b>${h.estSell?` · Est. Resale: <b class="mono">$${h.estSell}</b> (+$${estMargin})`:''}</p>
                <div class="row" style="margin-top:6px;gap:4px">
                  <a class="btn xs" href="https://www.facebook.com/marketplace/search/?query=${q}" target="_blank" rel="noopener">FB ↗</a>
                  <a class="btn xs" href="https://offerup.com/search?q=${q}" target="_blank" rel="noopener">OfferUp ↗</a>
                  <a class="btn xs" href="https://www.ebay.com/sch/i.html?_nkw=${q}&LH_Sold=1&LH_Complete=1" target="_blank" rel="noopener">eBay Sold ↗</a>
                  <button class="btn xs link" data-act="hunt-del" data-id="${h.id}">Remove</button>
                </div>
              </div>
              ${renderPlusBtn('Deal Hunt: '+h.item,'scout',`Max buy $${h.maxBuy} · Timed 30m Scout sweep`,30)}
            </li>`;
          }).join('')}
        </ul>`:'<p class="hint small">Tell Aura above or add a product target below.</p>'}
        <form class="grid-3" data-form="hunt" style="gap:8px;margin-top:4px">
          <input type="text" name="item" placeholder="Product to hunt" required>
          <input type="number" name="maxBuy" placeholder="Max buy $" required>
          <div class="inline"><input type="number" name="estSell" placeholder="Resale $"><button class="btn xs indigo" type="submit">Add</button></div>
        </form>
      </section>

      <details class="topic-drawer-card">
        <summary><span>Reseller Flip Inventory &amp; ROI (${state.flips.length})</span><span class="hint small">$${totalProfit} est. net</span></summary>
        <div class="topic-drawer-body">
          <form class="grid-3" data-form="flip" style="gap:8px">
            <input type="text" name="item" placeholder="Item" required>
            <input type="number" name="buy" placeholder="Buy $" required>
            <input type="number" name="fees" placeholder="Fees $" value="25" required>
            <input type="number" name="sell" placeholder="Sell $" required>
            <select name="status"><option>Sourced / Prep</option><option>Listed (FB + eBay)</option><option>Sold</option></select>
            <button class="btn xs indigo" type="submit">Add Flip</button>
          </form>
          <table class="tbl">
            <thead><tr><th>Item</th><th>Buy+Fees</th><th>Sell</th><th>Net/ROI</th><th>Status</th></tr></thead>
            <tbody>
              ${state.flips.map(f=>{
                const cost=(+f.buy||0)+(+f.fees||0),net=(+f.sell||0)-cost,roi=cost>0?Math.round(net/cost*100):100;
                return `<tr><td><b>${esc(f.item)}</b></td><td class="mono">$${cost}</td><td class="mono">$${f.sell}</td><td class="mono"><span class="tag ${net>0?'good':'crit'}">+$${net} (${roi}%)</span></td><td><button class="btn xs link" data-act="flip-cycle" data-id="${f.id}">${esc(f.status)}</button></td></tr>`;
              }).join('')}
            </tbody>
          </table>
          <div class="row" style="gap:6px"><a class="btn xs" href="https://bstock.com/" target="_blank" rel="noopener">B-Stock ↗</a><a class="btn xs" href="https://slickdeals.net/" target="_blank" rel="noopener">Slickdeals ↗</a><a class="btn xs" href="https://www.liquidation.com/" target="_blank" rel="noopener">Liquidation.com ↗</a></div>
        </div>
      </details>
    </div>`;
}

/* ---------- Guided Topic 6: Home & Auto DIY (#diy) ---------- */
function viewDiy(){
  const totalSaved=state.projects.reduce((a,p)=>a+(+p.estSave||0),0);
  const p=state.projects[0];
  return `
    <div class="topic-aura-shell">
      ${renderTopicAuraStage('diy','Tell Aura a home or car project to add (e.g. “Replace bathroom faucet” or “Step: buy 1/2-inch wrench”)…')}

      <section class="card">
        <div class="hd">
          <span class="tag good">Sweat Equity Saved: $${totalSaved}</span>
          ${p?`<a class="btn xs indigo" href="https://www.youtube.com/results?search_query=${encodeURIComponent(p.ytQuery||p.title)}" target="_blank" rel="noopener">YouTube Guide ↗</a>`:''}
        </div>
        ${p?`
          <div class="hd">
            <div><span class="tag">${esc(p.cat)}</span> <h2 style="margin-top:4px">${esc(p.title)}</h2></div>
            ${renderPlusBtn('DIY: '+p.title,'wrench','Parts: '+p.parts,60)}
          </div>
          <p class="hint small"><b>Tools &amp; Parts:</b> ${esc(p.parts)}</p>
          <ul class="list">
            ${p.steps.map((s,idx)=>`
              <li>
                <label class="chk" style="min-height:30px;min-width:30px"><input type="checkbox" data-field="diy-step" data-pid="${p.id}" data-idx="${idx}" ${s.done?'checked':''}></label>
                <div style="${s.done?'text-decoration:line-through;color:var(--ink-2)':''}">${esc(s.t)}</div>
                ${!s.done?renderPlusBtn('DIY Step: '+clip(s.t,44),'wrench',p.title,30):''}
              </li>
            `).join('')}
          </ul>
          <form class="inline" data-form="diy-step-add" data-pid="${p.id}"><input type="text" placeholder="Add next step…" autocomplete="off"><button class="btn xs" type="submit">Add Step</button></form>
        `:'<p class="hint small">No active DIY projects yet. Tell Aura above or open the drawer below.</p>'}
      </section>

      <details class="topic-drawer-card">
        <summary><span>Other Projects (${Math.max(0,state.projects.length-1)}) &amp; New DIY Guide</span><span class="hint small">Expand</span></summary>
        <div class="topic-drawer-body">
          ${state.projects.slice(1).map(op=>`
            <div class="card soft">
              <div class="hd"><div><b>${esc(op.title)}</b> <span class="tag good">~$${op.estSave}</span></div><div class="row" style="gap:4px">${renderPlusBtn('DIY: '+op.title,'wrench',op.parts,60)}<a class="btn xs" href="https://www.youtube.com/results?search_query=${encodeURIComponent(op.ytQuery||op.title)}" target="_blank" rel="noopener">Video ↗</a></div></div>
              <p class="hint small">${esc(op.parts)}</p>
            </div>
          `).join('')}
          <form class="stack" data-form="diy-new" style="gap:8px">
            <span class="lab">Create New DIY Project</span>
            <input type="text" name="title" placeholder="Project Title" required>
            <div class="grid-2 equal" style="gap:8px"><select name="cat"><option>Home Maintenance</option><option>Auto Maintenance</option><option>Yard / Pool</option><option>Garage / Build</option></select><input type="number" name="save" placeholder="Est. Savings $" required></div>
            <input type="text" name="parts" placeholder="Tools & parts needed" required>
            <input type="text" name="steps" placeholder="Steps (comma-separated)" required>
            <button class="btn sm indigo" type="submit">Create DIY Guide</button>
          </form>
        </div>
      </details>
    </div>`;
}

/* ---------- Guided Topic 7: Career & Ventures (#launch) ---------- */
function viewLaunch(){
  const w=week(),g=+state.bridge.goal||0,e=+state.bridge.earned||0,pct=g?Math.min(100,Math.round(e/g*100)):0;
  const stages=['Idea','Validate','Offer','Launch','Revenue'];
  const actV=state.ventures.find(v=>v.active)||state.ventures[0];

  return `
    <div class="topic-aura-shell">
      ${renderTopicAuraStage('launch','Tell Aura a partner outreach, next action, or business idea (e.g. “Logged outreach convo with founder”)…')}

      <section class="card">
        <div class="hd">
          <div class="topic-metric-row">
            <span class="tag indigo">Convos: ${w.convos||0}/${state.targets.convos}</span>
            <span class="tag">Shipped: ${w.shipped||0}/${state.targets.shipped}</span>
          </div>
          <div class="row" style="gap:4px">
            <button class="btn xs indigo" data-act="wk" data-k="convos" data-n="1">+1 Convo</button>
            <button class="btn xs" data-act="wk" data-k="shipped" data-n="1">+1 Shipped</button>
          </div>
        </div>

        ${actV?`
          <div class="card soft">
            <div class="hd">
              <span class="tag indigo">ACTIVE VENTURE · Focus Rule</span>
              ${renderPlusBtn('Deep Work: '+clip(actV.next||actV.name,42),'launch',actV.name,60)}
            </div>
            <input type="text" data-field="v-name" data-id="${actV.id}" value="${esc(actV.name)}" style="font-weight:700">
            <div class="stages">
              ${stages.map((s,i)=>`<button type="button" data-act="v-stage" data-id="${actV.id}" data-n="${i}" aria-pressed="${actV.stage===i}">${s}</button>`).join('')}
            </div>
            <div>
              <label class="lab">Immediate Next Action</label>
              <input type="text" data-field="v-next" data-id="${actV.id}" value="${esc(actV.next)}">
            </div>
          </div>
        `:'<p class="hint small">Tell Aura above or open Ventures below to define your #1 active venture.</p>'}
      </section>

      <details class="topic-drawer-card">
        <summary><span>All Ventures &amp; Parked Ideas (${state.ventures.length})</span><span class="hint small">Switch active or schedule</span></summary>
        <div class="topic-drawer-body">
          ${state.ventures.map(v=>`
            <div class="card soft">
              <div class="hd">
                <b>${esc(v.name)}</b>
                <div class="row" style="gap:4px">
                  ${renderPlusBtn('Venture: '+clip(v.name,42),'launch',v.next,45)}
                  <button class="btn xs ${v.active?'indigo':''}" data-act="v-active" data-id="${v.id}">${v.active?'Active':'Make Active'}</button>
                  <button class="btn xs link" data-act="v-del" data-id="${v.id}">×</button>
                </div>
              </div>
              <p class="hint small">${esc(v.next)}</p>
            </div>
          `).join('')}
          <form class="inline" data-form="venture"><input type="text" placeholder="Park a new business idea…"><button class="btn xs" type="submit">Add Idea</button></form>
        </div>
      </details>

      <details class="topic-drawer-card">
        <summary><span>Monthly Cashflow Target ($${e.toLocaleString()} / $${g.toLocaleString()})</span><span class="hint small">${pct}%</span></summary>
        <div class="topic-drawer-body">
          <div class="grid-2 equal" style="gap:10px">
            <div><label class="lab">Monthly Target ($)</label><input type="text" data-field="bridge-goal" value="${esc(state.bridge.goal)}"></div>
            <div><label class="lab">Earned So Far ($)</label><input type="text" data-field="bridge-earned" value="${esc(state.bridge.earned)}"></div>
          </div>
          <div class="bar good"><i style="width:${pct}%"></i></div>
        </div>
      </details>
    </div>`;
}

/* ---------- Guided Topic 8: Family & Sports (#family) ---------- */
function viewFamily(){
  const prof=state.profile||{},ideas=activeFamilyIdeas();
  const famHeader=[prof.spouseName,prof.kidsDesc].filter(Boolean).join(' · ')||'Family & Friends';

  return `
    <div class="topic-aura-shell">
      ${renderTopicAuraStage('family','Tell Aura a family outing or sport to add (e.g. “Family Pickleball at 4:30 PM” or “Board game night”)…')}

      <section class="card">
        <div class="hd">
          <div><h3 style="margin:0">Family &amp; Sports Activities (${ideas.length})</h3><span class="hint small">${esc(famHeader)}</span></div>
          <a class="btn xs link" href="#prefs">Edit Sports</a>
        </div>
        <ul class="list">
          ${ideas.map(f=>`
            <li>
              <div>
                <span class="tag">${esc(f.sport)}</span> <span class="tag sun">${esc(f.who)}</span> · <span class="mono small">${esc(f.time)}</span>
                <div style="font-weight:600;margin-top:4px">${esc(f.title)}</div>
                <p class="hint small">${esc(f.note)}</p>
              </div>
              <div class="row" style="gap:4px">
                ${renderPlusBtn(f.title,'circle',f.note,60)}
                <button class="btn xs indigo" data-act="fam-schedule" data-id="${f.id}">Log</button>
              </div>
            </li>
          `).join('')}
        </ul>
      </section>

      <details class="topic-drawer-card">
        <summary><span>Family Connection &amp; Sports Memory Log (${state.familyLog.length})</span><span class="hint small">Save moments</span></summary>
        <div class="topic-drawer-body">
          <form class="stack" data-form="family-log" style="gap:8px">
            <div class="grid-2 equal" style="gap:8px"><input type="text" name="who" placeholder="Who (Partner, Kids)" required><input type="text" name="activity" placeholder="Activity / Sport" required></div>
            <div class="inline"><input type="text" name="note" placeholder="Highlight from today…" required><button class="btn xs indigo" type="submit">Save</button></div>
          </form>
          <ul class="list">
            ${state.familyLog.slice().reverse().map(l=>`<li><div><b>${esc(l.activity)}</b> <span class="tag">${esc(l.who)}</span> <span class="mono small">${esc(l.date.slice(5))}</span><p class="hint small">${esc(l.note)}</p></div></li>`).join('')}
          </ul>
        </div>
      </details>
    </div>`;
}

function viewConnect(){
  const linkedCount=INTEGRATIONS.filter(x=>getConn(x.id).linked).length;
  return `
    <header class="page-head">
      <div>
        <p class="eyebrow">Connected Ecosystem · Google Workspace, Apple, WhatsApp &amp; Marketplaces</p>
        <h1>App Integrations &amp; Agent Permissions (${linkedCount}/${INTEGRATIONS.length} Linked)</h1>
      </div>
      <div class="row">
        <button class="btn sm indigo" data-act="link-all-demo">Quick-Link All Services</button>
      </div>
    </header>
    <p class="lede">Grant or revoke granular <b>READ</b>, <b>WRITE</b>, and <b>MODIFY</b> permissions per app so Aura and your 9 domain agents can read schedules/alerts, write docs/sheets/messages, and modify calendars or inventory on your behalf.</p>
    ${domainIntegrationsBar('anchor',[
      {svc:'gcalendar',op:'WRITE',key:'gcal_push_now',label:'Google Calendar: Push Current Block'},
      {svc:'gcalendar',op:'MODIFY',key:'gcal_modify_shift',label:'Google Calendar: Sync Shifted Schedule'},
      {svc:'gdocs',op:'WRITE',key:'gdocs_reflection',label:'Google Docs: Append Morning Reflection'},
      {svc:'imessage',op:'WRITE',key:'imessage_wife',label:'Apple Messages: Partner & Dinner Check-In'}
    ])}
    <div class="grid-2">
      <div class="stack">
        ${INTEGRATIONS.map(svc=>{
          const c=getConn(svc.id);
          const scopes=['read','write','modify'].filter(k=>c[k]).map(k=>k.toUpperCase());
          return `<section class="card" style="${c.linked?'border-color:var(--indigo-bright)':''}">
            <div class="hd">
              <div>
                <span class="tag ${c.linked?'good':'sun'}">${c.linked?'LINKED ✓':'NOT LINKED'}</span>
                <span class="tag">${esc(svc.cat)}</span>
                <h2 style="margin-top:6px">${esc(svc.name)}</h2>
              </div>
              <button class="btn sm ${c.linked?'':'indigo'}" data-act="open-connect" data-svc="${svc.id}">${c.linked?'Permissions / Account':'Link Service'}</button>
            </div>
            <p class="hint">${esc(svc.desc)}</p>
            <div class="row">
              <span class="small"><b>Agents:</b> ${svc.agents.map(a=>`<span class="tag">${esc((AG[a]||AG.aura).name)}</span>`).join(' ')}</span>
            </div>
            <div class="card soft" style="padding:10px 12px">
              <div class="hd">
                <span class="mono small"><b>Scopes:</b> ${c.linked?(scopes.length?scopes.join(' · '):'NONE'):'Awaiting user authorization'}</span>
                ${c.account?`<span class="hint small mono">${esc(clip(c.account,36))}</span>`:''}
              </div>
              <div class="small" style="display:grid;gap:3px;margin-top:4px;color:var(--ink-2)">
                <div>• <b>READ:</b> ${esc(svc.readDesc)}</div>
                <div>• <b>WRITE:</b> ${esc(svc.writeDesc)}</div>
                <div>• <b>MODIFY:</b> ${esc(svc.modDesc)}</div>
              </div>
            </div>
          </section>`;
        }).join('')}
      </div>
      <div class="stack">
        <section class="card">
          <div class="hd">
            <h3>Live Agent Read / Write / Modify Audit Log</h3>
            <button class="btn sm link" data-act="clear-synclog">Clear Log</button>
          </div>
          <p class="hint small">Every time Aura or an agent reads, writes, or modifies a connected service, the operation is recorded below.</p>
          <ul class="list">
            ${state.syncLog.slice().reverse().map(l=>{
              const svc=getSvc(l.svc);
              return `<li>
                <div>
                  <span class="tag">${esc((AG[l.agent]||AG.aura).name)}</span>
                  <span class="tag ${l.op==='WRITE'||l.op==='AUTH'?'good':l.op==='MODIFY'?'warn':''}">${esc(l.op)}</span>
                  <b>${esc(svc?svc.name:l.svc)}</b> · <span class="mono small">${esc(timeAgo(l.ts))}</span>
                  <p class="hint small" style="margin-top:2px">${esc(l.detail)}</p>
                </div>
              </li>`;
            }).join('')}
          </ul>
        </section>
      </div>
    </div>`;
}

function renderVoiceStudioPanel(p,voices){
  const provider=(['voicestudio','gemini','browser'].includes(p.voiceProvider))?p.voiceProvider:'voicestudio';
  const curGeminiVoice=p.auraGeminiVoice||'Aoede';
  const vsUrl=String(p.vsUrl||'http://127.0.0.1:3900').trim().replace(/\/+$/,'')||'http://127.0.0.1:3900';
  const vsVoiceId=p.vsVoiceId||'default';
  const vsModel=p.vsModel||'tts-1';
  const vsSteps=Math.min(128,Math.max(1,Math.round(+p.vsQualitySteps||16)));
  const rate=Math.min(2.0,Math.max(0.5,parseFloat(p.auraVoiceRate)||1.0));
  const pitchSt=(p.auraVoicePitch===undefined||p.auraVoicePitch===''||isNaN(parseFloat(p.auraVoicePitch)))?0:Math.min(6,Math.max(-6,parseFloat(p.auraVoicePitch)));
  const emotion=(p.auraVoiceEmotion===undefined||p.auraVoiceEmotion===''||isNaN(parseFloat(p.auraVoiceEmotion)))?50:Math.min(100,Math.max(0,Math.round(parseFloat(p.auraVoiceEmotion))));
  const emMeta=voiceEmotionMeta(emotion);
  const vsGuidance=vsEmotionToGuidance(emotion);
  const vsList=getVoiceStudioVoiceList();
  const clonedCount=vsList.filter(v=>v.type==='profile').length;

  let statusClass='st-wait',statusText='○ VoiceStudio Ready to Connect';
  if(provider==='voicestudio'){
    if(vsRuntime.status==='connected'){
      statusClass='st-ok';
      statusText='● VoiceStudio Live'+(clonedCount?(' · '+clonedCount+' Cloned'):(' · '+vsList.length+' Voices'));
    } else if(vsRuntime.status==='connecting'){
      statusClass='st-wait';
      statusText='◌ Connecting to VoiceStudio…';
    } else if(vsRuntime.status==='error'){
      statusClass='st-err';
      statusText='⚠ Offline · Fallback Active';
    }
  } else if(provider==='gemini'){
    statusClass=p.geminiApiKey?'st-ok':'st-wait';
    statusText=p.geminiApiKey?'● Gemini HD Active':'○ Add Key for HD (Browser Fallback)';
  } else {
    statusClass='st-ok';
    statusText='● Device Natural ('+voices.length+')';
  }

  const origins=Array.from(new Set([location.origin,'https://lifelockin.com'].filter(x=>x&&x!=='null'))).join(',');
  const corsCmd=`OMNIVOICE_ALLOWED_ORIGINS=${origins} voicestudio`;

  const engineOptions=['tts-1','tts-1-hd','voxcpm2','omnivoice'];
  if(Array.isArray(vsRuntime.engines)){
    vsRuntime.engines.forEach(en=>{
      const eid=typeof en==='string'?en:(en&&(en.id||en.name));
      if(eid&&!engineOptions.includes(eid))engineOptions.push(eid);
    });
  }
  if(vsModel&&!engineOptions.includes(vsModel))engineOptions.unshift(vsModel);

  let providerBody='';
  if(provider==='voicestudio'){
    providerBody=`
      <div class="vs-conn-box">
        <div class="vs-conn-top">
          <div>
            <b>Open-Source VoiceStudio Connection</b>
            <p class="hint small" style="margin:2px 0 0">${vsRuntime.status==='error'&&vsRuntime.error?`<span style="color:#f87171">${esc(vsRuntime.error)}</span>`:(vsRuntime.status==='connected'?`Connected (${esc(vsRuntime.protocol||'voicestudio.speech.v1')}) — ${vsList.length} voices ready.`:'Point to your local or self-hosted debpalash/VoiceStudio server (default port 3900).')}</p>
          </div>
          <button class="btn xs indigo" type="button" id="vsConnectBtn" data-act="vs-connect">⚡ Connect &amp; Load Voices</button>
        </div>
        <div class="grid-2 equal" style="gap:10px">
          <div>
            <label class="lab" for="vsUrlIn">VoiceStudio Server URL</label>
            <input type="url" id="vsUrlIn" data-field="prof" data-k="vsUrl" value="${esc(vsUrl)}" placeholder="http://127.0.0.1:3900">
          </div>
          <div>
            <label class="lab" for="vsModelSel">Engine / Model &amp; Steps</label>
            <div class="row" style="gap:6px">
              <select id="vsModelSel" data-field="prof" data-k="vsModel" style="flex:1">
                ${engineOptions.map(m=>`<option value="${esc(m)}" ${vsModel===m?'selected':''}>${esc(m==='tts-1'?'tts-1 (OmniVoice Default)':(m==='voxcpm2'?'voxcpm2 (Voice Design)':m))}</option>`).join('')}
              </select>
              <select id="vsStepsSel" data-field="prof-float" data-k="vsQualitySteps" style="width:128px">
                <option value="16" ${vsSteps<=16?'selected':''}>16 steps · Fast</option>
                <option value="24" ${vsSteps>16&&vsSteps<=24?'selected':''}>24 steps · Balanced</option>
                <option value="32" ${vsSteps>24?'selected':''}>32 steps · HD</option>
              </select>
            </div>
          </div>
        </div>
        <details class="vs-setup-drawer">
          <summary style="cursor:pointer;font:600 12px/1.3 var(--font-ui);color:#c7d2fe">Setup Guide, Optional Auth, Instant Voice Clone &amp; CORS Origins</summary>
          <div style="display:grid;gap:10px;margin-top:10px">
            <div class="grid-2 equal" style="gap:10px">
              <div>
                <label class="lab" for="vsApiKeyIn">OMNIVOICE_API_KEY (Optional)</label>
                <input type="password" id="vsApiKeyIn" data-field="prof" data-k="vsApiKey" value="${esc(p.vsApiKey||'')}" placeholder="Optional Bearer / xi-api-key">
              </div>
              <div>
                <label class="lab" for="vsPinIn">6-Digit PIN (Optional)</label>
                <input type="password" id="vsPinIn" data-field="prof" data-k="vsPin" maxlength="6" value="${esc(p.vsPin||'')}" placeholder="Optional X-OmniVoice-Pin">
              </div>
            </div>
            <div class="card soft" style="padding:10px">
              <span class="lab">Instant Voice Clone (POST /elevenlabs/v1/voices/add)</span>
              <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">
                <input type="text" id="vsCloneName" placeholder="Cloned voice name (e.g., Aura Coach)" style="flex:1;min-width:140px">
                <input type="text" id="vsCloneLang" value="en" placeholder="Lang" style="width:58px">
                <input type="file" id="vsCloneFile" accept="audio/*" style="flex:1;min-width:160px">
                <button class="btn xs indigo" type="button" id="vsCloneBtn">＋ Clone Voice</button>
              </div>
            </div>
            <div>
              <div class="hd" style="margin-bottom:4px">
                <span class="lab" style="margin:0">Run VoiceStudio with Browser Origin Access</span>
                <button class="btn xs" type="button" data-act="vs-copy-cors">Copy CORS Command</button>
              </div>
              <pre class="vs-code-block" id="vsCorsSnippet">brew tap debpalash/tap &amp;&amp; brew install --cask debpalash/tap/voicestudio
${esc(corsCmd)}</pre>
            </div>
          </div>
        </details>
      </div>

      <div>
        <span class="lab">1. Voice Selector (${vsRuntime.status==='connected'?'Live VoiceStudio Profiles &amp; Aliases':'Starter Presets — Connect to Load Cloned Voices'})</span>
        <div class="voice-grid">
          ${vsList.map(v=>{
            const sel=vsVoiceId===v.id;
            const playing=auraState.speaking && auraState.previewingVoiceId===v.id;
            const pillTxt=v.type==='profile'?'Clone':(v.type==='engine'?'Engine':'Alias');
            return `<button type="button" class="voice-card ${sel?'sel':''}${playing?' is-playing':''}" data-act="select-vs-voice" data-voice="${esc(v.id)}">
              <div class="voice-card-top">
                <b>${esc(v.name)}</b>
                <span class="voice-type-pill ${v.type==='profile'?'clone':''}">${pillTxt}</span>
              </div>
              <small>${esc(v.style||v.description||'VoiceStudio voice')}</small>
              <span class="voice-card-sample">“${esc(v.sample||'Ready to speak with Studio Controls.')}”</span>
              <div class="voice-card-foot">
                <span>${sel?'✓ Selected':'Select'}</span>
                <span class="voice-play-txt">▶ Preview</span>
                <span class="voice-eq" aria-hidden="true"><i></i><i></i><i></i></span>
              </div>
            </button>`;
          }).join('')}
        </div>
      </div>

      <div>
        <label class="lab" for="vsDesignPromptIn">Voice Design / Style Instruction (Optional · Sent as instruct &amp; VoxCPM2 description)</label>
        <input type="text" id="vsDesignPromptIn" data-field="prof" data-k="vsDesignPrompt" value="${esc(p.vsDesignPrompt||'')}" placeholder="e.g., Warm, grounded executive coach with calm clarity">
      </div>`;
  } else if(provider==='gemini'){
    providerBody=`
      <div class="card soft" style="padding:10px 12px">
        <div class="hd">
          <label class="lab" for="geminiKeyIn" style="margin:0">Gemini API Key (Ultra-Realistic HD Voice)</label>
          <a class="btn xs link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Get Free Key ↗</a>
        </div>
        <input type="password" id="geminiKeyIn" data-field="prof" data-k="geminiApiKey" value="${esc(p.geminiApiKey||'')}" placeholder="Google AI Studio key for live Gemini 2.5 Flash TTS voices…">
        <p class="hint small">Stored privately in your browser only. Without a key, Aura filters out robotic voices and matches your selected persona with a natural device voice.</p>
      </div>
      <div>
        <span class="lab">1. Gemini Persona Selector (Click Any Card to Preview Sample)</span>
        <div class="voice-grid">
          ${GEMINI_VOICES.map(gv=>{
            const sel=curGeminiVoice===gv.id;
            const playing=auraState.speaking && auraState.previewingVoiceId===gv.id;
            return `<button type="button" class="voice-card ${sel?'sel':''}${playing?' is-playing':''}" data-act="pref-gemini-voice" data-voice="${gv.id}">
              <div class="voice-card-top">
                <b>${esc(gv.name)}</b>
                <span class="voice-gender">${esc(gv.gender)}</span>
              </div>
              <small>${esc(gv.style)}</small>
              <span class="voice-card-sample">“${esc(gv.sample)}”</span>
              <div class="voice-card-foot">
                <span>${sel?'✓ Selected':'Select'}</span>
                <span class="voice-play-txt">▶ Preview</span>
                <span class="voice-eq" aria-hidden="true"><i></i><i></i><i></i></span>
              </div>
            </button>`;
          }).join('')}
        </div>
      </div>`;
  } else {
    const shownVoices=voices.slice(0,11);
    const curBrowser=p.auraVoiceName||'';
    providerBody=`
      <div>
        <span class="lab">1. Browser Natural Voice Selector (${voices.length} Non-Robotic System Voices)</span>
        <div class="voice-grid">
          <button type="button" class="voice-card ${!curBrowser?'sel':''}" data-act="select-browser-voice" data-voice="">
            <div class="voice-card-top"><b>Auto Natural Match</b><span class="voice-type-pill">Auto</span></div>
            <small>Picks highest-scoring neural/natural voice matching your persona.</small>
            <div class="voice-card-foot"><span>${!curBrowser?'✓ Selected':'Select'}</span><span class="voice-play-txt">▶ Preview</span><span class="voice-eq" aria-hidden="true"><i></i><i></i><i></i></span></div>
          </button>
          ${shownVoices.map(v=>{
            const sel=curBrowser===v.name;
            const playing=auraState.speaking && auraState.previewingVoiceId===v.name;
            return `<button type="button" class="voice-card ${sel?'sel':''}${playing?' is-playing':''}" data-act="select-browser-voice" data-voice="${esc(v.name)}">
              <div class="voice-card-top">
                <b>${esc(v.name)}</b>
                <span class="voice-type-pill">${esc(v.lang||'en')}</span>
              </div>
              <small>${v.localService?'On-device local voice':'Enhanced / neural service voice'}</small>
              <div class="voice-card-foot">
                <span>${sel?'✓ Selected':'Select'}</span>
                <span class="voice-play-txt">▶ Preview</span>
                <span class="voice-eq" aria-hidden="true"><i></i><i></i><i></i></span>
              </div>
            </button>`;
          }).join('')}
        </div>
      </div>`;
  }

  return `
    <div class="sec" style="display:grid;gap:12px">
      <label class="row" style="cursor:pointer">
        <input type="checkbox" data-field="prof-bool" data-k="auraAudio" ${p.auraAudio?'checked':''} style="width:18px;height:18px;accent-color:var(--indigo-bright)">
        <span><b>Enable Aura Speaker Audio</b> (Speak readouts &amp; check-ins aloud)</span>
      </label>

      <div class="voice-studio-panel" id="voiceStudioPanel">
        <div class="hd">
          <div>
            <p class="eyebrow" style="color:#A5B4FC">Voice Studio · Open-Source Speech Engine</p>
            <h4 style="margin:2px 0 0;font:700 16px/1.2 var(--font-display)">debpalash/VoiceStudio, Cloned Voices &amp; Delivery Controls</h4>
          </div>
          <div class="row" style="gap:6px">
            <span class="vs-status-pill ${statusClass}" id="vsStatusPill">${statusText}</span>
            <button class="btn xs" type="button" id="studioStopBtn" data-act="studio-stop" ${auraState.speaking?'':'disabled'}>■ Stop</button>
            <button class="btn xs indigo" type="button" data-act="studio-preview">▶ Preview</button>
          </div>
        </div>

        <div class="vs-provider-tabs" role="tablist" aria-label="Voice Provider">
          <button type="button" class="vs-provider-tab ${provider==='voicestudio'?'active':''}" data-act="set-voice-provider" data-provider="voicestudio">VoiceStudio (Open Source)</button>
          <button type="button" class="vs-provider-tab ${provider==='gemini'?'active':''}" data-act="set-voice-provider" data-provider="gemini">Gemini HD</button>
          <button type="button" class="vs-provider-tab ${provider==='browser'?'active':''}" data-act="set-voice-provider" data-provider="browser">Browser Natural</button>
        </div>

        ${providerBody}

        <div class="studio-controls">
          <div class="hd">
            <span class="lab" style="margin:0">2. Studio Controls</span>
            <div class="row" style="gap:6px">
              <button class="btn xs indigo" type="button" data-act="studio-preview">▶ Preview Current Settings</button>
              <button class="btn xs" type="button" data-act="studio-reset">↺ Reset Studio</button>
            </div>
          </div>

          <div class="studio-slider-row">
            <div class="studio-slider-hd">
              <label class="lab" for="studioSpeedSlider" style="margin:0">Speaking Speed</label>
              <span class="studio-val" id="studioSpeedVal">${rate.toFixed(2)}x</span>
            </div>
            <input class="studio-range" id="studioSpeedSlider" type="range" min="0.5" max="2.0" step="0.05" value="${esc(rate)}" data-field="prof-float" data-k="auraVoiceRate">
            <div class="studio-ticks"><span>0.5x Slower</span><span>1.0x Normal</span><span>2.0x Faster</span></div>
          </div>

          <div class="studio-slider-row">
            <div class="studio-slider-hd">
              <label class="lab" for="studioPitchSlider" style="margin:0">Pitch</label>
              <span class="studio-val" id="studioPitchVal">${esc(voicePitchLabel(pitchSt))}</span>
            </div>
            <input class="studio-range" id="studioPitchSlider" type="range" min="-6" max="6" step="0.5" value="${esc(pitchSt)}" data-field="prof-float" data-k="auraVoicePitch">
            <div class="studio-ticks"><span>-6 st Deeper</span><span>0 st Natural</span><span>+6 st Brighter</span></div>
          </div>

          <div class="studio-slider-row">
            <div class="studio-slider-hd">
              <label class="lab" for="studioEmotionSlider" style="margin:0">Stability / Emotion</label>
              <span class="studio-val" id="studioEmotionVal">${emotion}% · ${esc(emMeta.label)}${provider==='voicestudio'?' · Guidance '+vsGuidance.toFixed(2):''}</span>
            </div>
            <input class="studio-range" id="studioEmotionSlider" type="range" min="0" max="100" step="5" value="${esc(emotion)}" data-field="prof-float" data-k="auraVoiceEmotion">
            <div class="studio-ticks"><span>0% Stable (Guidance 3.0)</span><span>50% Balanced (2.1)</span><span>100% Expressive (1.2)</span></div>
          </div>
        </div>
      </div>

      <div class="grid-2 equal" style="gap:10px">
        <div>
          <label class="lab">Device Natural Voice Fallback (${voices.length} Natural Voices)</label>
          <select data-field="prof" data-k="auraVoiceName">
            <option value="">Auto-Match Selected Persona</option>
            ${voices.map(v=>`<option value="${esc(v.name)}" ${p.auraVoiceName===v.name?'selected':''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="lab">Reminder / Idle Check Interval (Max 10 min)</label>
          <select data-field="prof-float" data-k="auraReminderMins">
            ${[2,5,8,10].map(m=>`<option value="${m}" ${Math.min(10,+p.auraReminderMins||10)===m?'selected':''}>Every ${m} minutes${m===10?' (Max)':''}</option>`).join('')}
          </select>
        </div>
      </div>

      <label class="row" style="cursor:pointer">
        <input type="checkbox" data-field="prof-bool" data-k="auraReminders" ${p.auraReminders!==false?'checked':''} style="width:18px;height:18px;accent-color:var(--indigo-bright)">
        <span><b>Periodic Attention Reminders</b> (Upcoming, overdue, or idle nudges while app is open)</span>
      </label>
    </div>`;
}

function viewPrefs(){
  const p=state.profile||{};
  const allRecs=RECIPES.concat(p.customDishes||[]);
  const curAvSrc=getAvatarSrc();
  const voices=getAuraVoices();

  return `
    <header class="page-head">
      <div>
        <p class="eyebrow">Personalization &amp; Account Settings · ${esc(currentUser?currentUser.email:'')}</p>
        <h1>Preferences, Voice Studio &amp; Avatar</h1>
      </div>
      <div class="row">
        <button class="btn indigo" data-act="open-wizard">Launch 6-Module Setup Wizard</button>
        <button class="btn" data-act="export-json">Export My Private Data</button>
      </div>
    </header>
    <div class="grid-2">
      <div class="stack">
        <section class="card indigo">
          <div class="hd">
            <h3>Aura Avatar, Voice Studio &amp; Reminders</h3>
            <span class="tag indigo">Home Focal Point</span>
          </div>
          <div class="hd">
            <div class="row" style="gap:14px">
              <img id="prefAvatarPreviewImg" class="avatar-preview-lg" src="${esc(curAvSrc)}" alt="Current Aura Avatar">
              <div>
                <b>Circular Personal Avatar</b>
                <p class="hint small">Centered on your home screen with a glowing indigo aura. Supports PNG, JPG, WebP, or animated GIF.</p>
                <div class="row" style="margin-top:8px">
                  <label class="btn sm indigo" style="cursor:pointer">
                    Import Image / GIF
                    <input type="file" id="prefAvatarFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
                  </label>
                </div>
              </div>
            </div>
          </div>
          <div class="avatar-grid">
            ${AVATAR_PRESETS.map(av=>{
              const sel=(p.avatarType||'preset')==='preset' && (p.avatarPreset||'aura_nebula')===av.id;
              return `<button type="button" class="avatar-option ${sel?'sel':''}" data-act="pref-avatar-preset" data-preset="${av.id}">
                <img src="${av.src}" alt="${esc(av.name)}">
                <span>${esc(av.name)}</span>
              </button>`;
            }).join('')}
          </div>
          ${renderVoiceStudioPanel(p,voices)}
        </section>

        <section class="card">
          <h3>Module 1 · Demographics, Location &amp; Daily Rhythm</h3>
          <div class="grid-2 equal" style="gap:10px">
            <div><label class="lab">Display Name</label><input type="text" data-field="prof" data-k="name" value="${esc(p.name||'')}"></div>
            <div><label class="lab">City / Location</label><input type="text" data-field="prof" data-k="city" value="${esc(p.city||'')}"></div>
          </div>
          <div class="grid-2 equal" style="gap:10px">
            <div><label class="lab">Age</label><input type="number" data-field="prof" data-k="age" value="${esc(p.age||'')}"></div>
            <div><label class="lab">Gender</label><input type="text" data-field="prof" data-k="gender" value="${esc(p.gender||'')}"></div>
          </div>
          <div class="grid-2 equal" style="gap:10px">
            <div><label class="lab">Wake Time</label><input type="time" data-field="prof" data-k="wakeTime" value="${esc(p.wakeTime||'06:00')}"></div>
            <div><label class="lab">Bedtime</label><input type="time" data-field="prof" data-k="bedTime" value="${esc(p.bedTime||'22:00')}"></div>
          </div>
          <div>
            <label class="lab">Active Mental Health &amp; Life-Ops Program Pack</label>
            <select data-field="prof" data-k="programPack">
              ${PROGRAM_PACKS.map(pk=>`<option value="${esc(pk.id)}" ${p.programPack===pk.id?'selected':''}>${esc(pk.id)}</option>`).join('')}
            </select>
          </div>
        </section>
      </div>

      <div class="stack">
        <section class="card">
          <h3>Module 2 &amp; 3 · Body, Meals &amp; Favorite Dishes</h3>
          <div class="grid-2 equal" style="gap:10px">
            <div><label class="lab">Current Weight (lbs)</label><input type="number" data-field="prof" data-k="weightLbs" value="${esc(p.weightLbs||'')}"></div>
            <div><label class="lab">Goal Weight (lbs)</label><input type="number" data-field="prof" data-k="goalWeightLbs" value="${esc(p.goalWeightLbs||'')}"></div>
          </div>
          <div class="grid-2 equal" style="gap:10px">
            <div><label class="lab">Daily Protein Target (g)</label><input type="number" data-field="prof-num" data-k="proteinTarget" value="${esc(p.proteinTarget||180)}"></div>
            <div><label class="lab">Daily Water Target (Glasses)</label><input type="number" data-field="prof-num" data-k="waterTarget" value="${esc(p.waterTarget||10)}"></div>
          </div>
          <div class="grid-2 equal" style="gap:10px">
            <div><label class="lab">Workout Style</label><input type="text" data-field="prof" data-k="workoutStyle" value="${esc(p.workoutStyle||'')}"></div>
            <div><label class="lab">Dietary Approach</label><input type="text" data-field="prof" data-k="dietStyle" value="${esc(p.dietStyle||'')}"></div>
          </div>
          <div>
            <label class="lab">Favorite High-Protein Dishes (Tap to toggle in Meals)</label>
            <div class="chips">
              ${allRecs.map(r=>{
                const sel=(p.favoriteDishes||[]).indexOf(r.id)>=0;
                return `<button type="button" class="chip ${sel?'sel':''}" data-act="pref-dish" data-id="${r.id}">${sel?'✓ ':''}${esc(r.name)} (${r.protein}g)</button>`;
              }).join('')}
            </div>
          </div>
          <form class="card soft" data-form="pref-custom-dish">
            <span class="lab">Add a New Custom Favorite Dish</span>
            <div class="grid-2 equal" style="gap:8px">
              <input type="text" name="name" placeholder="Dish name (e.g., Grilled Salmon &amp; Rice)" required>
              <input type="number" name="protein" placeholder="Protein (g)" required>
            </div>
            <div class="inline">
              <input type="text" name="ings" placeholder="Ingredients (comma-separated for shopping list)" required>
              <button class="btn sm indigo" type="submit">Add Dish</button>
            </div>
          </form>
        </section>

        <section class="card">
          <h3>Module 4 &amp; 5 · Career, Family &amp; Favorite Activities</h3>
          <div>
            <label class="lab">Career Background / Superpower</label>
            <input type="text" data-field="prof" data-k="careerBackground" value="${esc(p.careerBackground||'')}">
          </div>
          <div class="grid-2 equal" style="gap:10px">
            <div><label class="lab">Partner / Spouse</label><input type="text" data-field="prof" data-k="spouseName" value="${esc(p.spouseName||'')}"></div>
            <div><label class="lab">Kids / Family Members</label><input type="text" data-field="prof" data-k="kidsDesc" value="${esc(p.kidsDesc||'')}"></div>
          </div>
          <div>
            <label class="lab">Favorite Sports &amp; Bonding Activities (Tap to toggle)</label>
            <div class="chips">
              ${ALL_SPORTS.map(sp=>{
                const sel=(p.favoriteSports||[]).indexOf(sp)>=0;
                return `<button type="button" class="chip ${sel?'sel':''}" data-act="pref-sport" data-sport="${esc(sp)}">${sel?'✓ ':''}${esc(sp)}</button>`;
              }).join('')}
            </div>
          </div>
          <div>
            <label class="lab">Personal Morning Reaffirmation</label>
            <input type="text" data-field="prof" data-k="affirmation" value="${esc(p.affirmation||'')}">
          </div>
        </section>

        <section class="card">
          <h3>Account Security &amp; Session (${esc(currentUser?currentUser.email:'')})</h3>
          <form class="inline" data-form="change-pass">
            <input type="password" name="newpass" placeholder="Enter new password to update…" required>
            <button class="btn sm indigo" type="submit">Update Password</button>
          </form>
          <div class="row" style="justify-content:flex-end;margin-top:8px">
            <button class="btn sm" type="button" data-act="logout">Log Out / Switch User</button>
          </div>
        </section>
      </div>
    </div>`;
}

function bindPrefsListeners(){
  const fileEl=$('#prefAvatarFile');
  if(fileEl){
    fileEl.onchange=e=>{
      const f=e.target.files&&e.target.files[0];
      handleAvatarFileUpload(f,(storedVal,previewUrl)=>{
        state.profile.avatarType='upload';
        state.profile.avatarData=storedVal;
        if(currentUser)avatarCache[currentUser.email]=previewUrl;
        save();
        updateTopbarChrome();
        render();
        toast('Custom Aura avatar saved!');
      });
    };
  }
  const spSl=$('#studioSpeedSlider'),spVal=$('#studioSpeedVal');
  if(spSl&&spVal){
    spSl.addEventListener('input',()=>{
      const v=Math.min(2.0,Math.max(0.5,parseFloat(spSl.value)||1.0));
      spVal.textContent=v.toFixed(2)+'x';
    });
  }
  const piSl=$('#studioPitchSlider'),piVal=$('#studioPitchVal');
  if(piSl&&piVal){
    piSl.addEventListener('input',()=>{
      const v=Math.min(6,Math.max(-6,parseFloat(piSl.value)||0));
      piVal.textContent=voicePitchLabel(v);
    });
  }
  const emSl=$('#studioEmotionSlider'),emVal=$('#studioEmotionVal');
  if(emSl&&emVal){
    emSl.addEventListener('input',()=>{
      const v=Math.min(100,Math.max(0,Math.round(parseFloat(emSl.value)||0)));
      const isVs=((state.profile&&state.profile.voiceProvider)||'voicestudio')==='voicestudio';
      emVal.textContent=v+'% · '+voiceEmotionMeta(v).label+(isVs?(' · Guidance '+vsEmotionToGuidance(v).toFixed(2)):'');
    });
  }
  const cloneBtn=$('#vsCloneBtn');
  if(cloneBtn){
    cloneBtn.onclick=()=>{
      const nm=($('#vsCloneName')&&$('#vsCloneName').value)||'';
      const f=$('#vsCloneFile')&&$('#vsCloneFile').files&&$('#vsCloneFile').files[0];
      const lang=($('#vsCloneLang')&&$('#vsCloneLang').value)||'en';
      cloneBtn.disabled=true;
      toast('Cloning voice in VoiceStudio…');
      cloneVoiceInVoiceStudio(nm,f,lang)
        .then(()=>toast('Cloned "'+nm.trim()+'" and selected in VoiceStudio!'))
        .catch(err=>{cloneBtn.disabled=false;toast((err&&err.message)||'Voice clone failed.');});
    };
  }
}

function hubSvg(){
  const cx=190,cy=165,R=118,r=28,open={};
  state.tasks.forEach(t=>{if(!t.done)open[t.agent]=(open[t.agent]||0)+1;});
  let lines='',nodes='';
  ORDER.forEach((id,i)=>{
    const a=(-90+i*(360/ORDER.length))*Math.PI/180,x=(cx+R*Math.cos(a)).toFixed(1),y=(cy+R*Math.sin(a)).toFixed(1);
    lines+=`<line class="hub-line" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`;
    nodes+=`<circle class="hub-node" cx="${x}" cy="${y}" r="${r}"/><text class="hub-t" x="${x}" y="${y}">${AG[id].name}</text>`;
    if(open[id]){const bx=(+x+r*0.75).toFixed(1),by=(+y-r*0.75).toFixed(1);nodes+=`<circle class="hub-badge" cx="${bx}" cy="${by}" r="9"/><text class="hub-bt" x="${bx}" y="${by}">${open[id]}</text>`;}
  });
  return `<svg viewBox="0 0 380 330" role="img" aria-label="Aura connected to 9 specialist agents">${lines}${nodes}<circle class="hub-aura" cx="${cx}" cy="${cy}" r="36"/><text class="hub-ct" x="${cx}" y="${cy}">Aura</text></svg>`;
}

function viewTeam(){
  return `
    <header class="page-head">
      <div><p class="eyebrow">Multi-Agent Backbone &amp; Brand Architecture</p><h1>Aura + 9 Specialist Agents</h1></div>
      <div class="row">
        <button class="btn sm" data-act="export-json">Backup Data (.json)</button>
      </div>
    </header>
    <div class="grid-2">
      <div class="stack">
        <section class="card">
          <h3>Brand Identity · LIFE LOCK IN — The Adaptive Path</h3>
          <p class="hint"><b>The Adaptive Path</b> intertwines a protective outer shield with a fluid padlock shackle and central keyhole—paired with <b>Aura</b>, your glowing indigo personal guide, and clear RYG task clarity.</p>
          <div class="grid-2 equal" style="gap:8px;margin-top:4px">
            <div class="card soft" style="padding:10px;border-left:4px solid #6366F1"><b>Aura Indigo</b><span class="mono small">#6366F1 · Active Focus &amp; Avatar</span></div>
            <div class="card soft" style="padding:10px;border-left:4px solid #E87A5D"><b>Warm Coral</b><span class="mono small">#E87A5D · Human Warmth</span></div>
            <div class="card soft" style="padding:10px;border-left:4px solid #4A607A"><b>Calming Slate Blue</b><span class="mono small">#4A607A · Grounding</span></div>
            <div class="card soft" style="padding:10px;border-left:4px solid #2B2B2B"><b>Deep Charcoal</b><span class="mono small">#2B2B2B · Soothing Backdrop</span></div>
          </div>
        </section>
        <section class="card">
          <h3>Live Aura Agent Topology</h3>
          <div class="hub">${hubSvg()}</div>
          <p class="hint small">iOS &amp; Desktop Install Tip: On iPhone Safari, tap <b>Share → Add to Home Screen</b> to run Life Lock In full-screen like a native iOS app.</p>
        </section>
        <section class="card">
          <h3>Multi-User Privacy &amp; Program Packs</h3>
          <p class="hint">Every user who creates an account gets their own isolated data store, custom 6-module onboarding, and selectable Program Pack:</p>
          <ul class="list">
            ${PROGRAM_PACKS.map(pk=>`<li><div><b>${esc(pk.id)}</b><p class="hint small">${esc(pk.desc)}</p></div></li>`).join('')}
          </ul>
        </section>
      </div>
      <div class="stack">
        ${ORDER.map(id=>{
          const a=AG[id],nu=state.nudges[id];
          return `<section class="card">
            <div class="hd">
              <div><h2>${esc(a.name)}</h2><p class="eyebrow">${esc(a.role)}</p></div>
              <button class="btn sm indigo" data-act="nudge" data-agent="${id}">Get Nudge</button>
            </div>
            <p class="hint">${esc(a.owns)}</p>
            ${nu?`<div class="nudge"><small>Latest Nudge · ${esc(timeAgo(nu.ts))}</small>${esc(nu.t)}</div>`:''}
          </section>`;
        }).join('')}
      </div>
    </div>`;
}

function foot(){
  const prof=state.profile||{};
  return `<footer class="foot">
    <span><b>LIFE LOCK IN — Aura</b> · Private Account: ${esc(currentUser?currentUser.email:'Guest')}${prof.city?' · '+esc(prof.city):''} · Coaching &amp; productivity architecture (not medical or financial advice; in a US crisis call/text 988).</span>
    <span>lifelockin.com · iOS &amp; Desktop Ready</span>
  </footer>`;
}

/* ---------- Render & Routing ---------- */
const main=$('#main');
function isTyping(){const a=document.activeElement;return !!a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.type!=='checkbox';}

function renderDrawerNav(){
  const openTasks=state.tasks.filter(t=>!t.done).length;
  const linkedCount=INTEGRATIONS.filter(x=>getConn(x.id).linked).length;
  const groups=[
    {id:'core',label:'Core Guide'},
    {id:'topics',label:'Actionable Topics'},
    {id:'system',label:'Settings & Network'}
  ];
  $('#nav').innerHTML=groups.map(g=>{
    const items=VIEWS.filter(v=>v.group===g.id);
    return `<div class="nav-group-label">${esc(g.label)}</div>`+items.map(v=>{
      const dot=v.orbId?`<span class="nav-dot st-${getTopicStatus(v.orbId).status}"></span>`:'';
      const badge=v.id==='schedule'&&openTasks?`<span class="badge">${openTasks}</span>`:v.id==='connect'?`<span class="badge">${linkedCount}/${INTEGRATIONS.length}</span>`:'';
      return `<a href="#${v.id}"${v.id===VIEW?' aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${v.icon}</svg><span>${esc(v.label)}</span>${badge||dot}</a>`;
    }).join('');
  }).join('');
}

function render(){
  if(!currentUser){
    $('#appShell').hidden=true;
    $('#authRoot').hidden=false;
    renderAuthScreen();
    return;
  }
  $('#authRoot').hidden=true;
  $('#appShell').hidden=false;
  updateUserChip();
  updateTopbarChrome();
  const fn={
    today:viewToday,
    aura:viewAura,
    chief:viewAura,
    schedule:viewSchedule,
    body:viewBody,
    meals:viewMeals,
    markets:viewMarkets,
    deals:viewDeals,
    diy:viewDiy,
    launch:viewLaunch,
    family:viewFamily,
    connect:viewConnect,
    prefs:viewPrefs,
    team:viewTeam
  }[VIEW]||viewToday;

  main.innerHTML=fn()+(VIEW==='today'?'':foot());
  renderDrawerNav();
  if(VIEW==='today')bindHomeStage();
  else if(['schedule','body','meals','launch','markets','deals','diy','family'].indexOf(VIEW)>=0)bindTopicAuraStage(VIEW);
  if(VIEW==='prefs')bindPrefsListeners();
  if(VIEW==='aura'||VIEW==='chief'){const t=$('#thread');if(t&&t.lastElementChild)t.lastElementChild.scrollIntoView({block:'nearest'});}
}

function renderIfIdle(force){if(force||!isTyping())render();}
function route(){
  if(!currentUser){render();return;}
  let h=location.hash.replace('#','');
  if(h==='chief')h='aura';
  const v=VIEWS.some(x=>x.id===h)?h:'today';
  const changed=v!==VIEW;VIEW=v;
  closeDrawer();
  render();
  if(changed)window.scrollTo(0,0);
}

window.addEventListener('hashchange',route);
window.addEventListener('keydown',e=>{if(e.key==='Escape')closeDrawer();});

const menuBtn=$('#menuBtn');
if(menuBtn)menuBtn.addEventListener('click',openDrawer);
const closeBtn=$('#drawerCloseBtn');
if(closeBtn)closeBtn.addEventListener('click',closeDrawer);
const backdropEl=$('#drawerBackdrop');
if(backdropEl)backdropEl.addEventListener('click',closeDrawer);
const navEl=$('#nav');
if(navEl)navEl.addEventListener('click',e=>{if(e.target.closest('a'))closeDrawer();});

const homeNavBtn=$('#homeNavBtn');
if(homeNavBtn)homeNavBtn.addEventListener('click',()=>{if(VIEW==='today')window.scrollTo({top:0,behavior:'smooth'});});

const audioBtn=$('#audioToggleBtn');
if(audioBtn)audioBtn.addEventListener('click',()=>{
  state.profile.auraAudio=!state.profile.auraAudio;
  save();
  updateTopbarChrome();
  if(state.profile.auraAudio){
    playAuraChime('tap');
    const ro=auraState.lastReadout||generateAuraReadout('init',null);
    speakAura('Aura speaker audio enabled. '+ro.headline,{force:true});
    toast('Aura speaker voice ON.');
  } else {
    stopAuraSpeech();
    toast('Aura speaker voice muted.');
  }
});

$('#wakeBtn').addEventListener('click',()=>{closeDrawer();openMorningModal();});
const lBtn=$('#logoutBtn');
if(lBtn)lBtn.addEventListener('click',logoutUser);

/* ---------- Interactive Events ---------- */
function act(a,el){
  const d=el.dataset,k=dkey();
  switch(a){
    case 'logout':logoutUser();break;
    case 'open-morning':openMorningModal();break;
    case 'open-wizard':openOnboardingModal(1);break;
    case 'dismiss-guide':state.profile.showGuide=false;save();render();break;
    case 'show-guide':state.profile.showGuide=true;save();location.hash='today';render();break;
    case 'close-modal':clearInterval(breathInterval);$('#modalRoot').innerHTML='';break;
    case 'slot-menu':openSlotMenuModal(d.id);break;
    case 'slot-complete':completeSlot(d.id);break;
    case 'slot-progress':toggleInProgressSlot(d.id);break;
    case 'slot-postpone':postponeSlot(d.id,30);break;
    case 'slot-miss':markMissedSlot(d.id);break;
    case 'quick-schedule':{
      openQuickScheduleModal({
        title:d.title||'Activity',
        agent:d.agent||'anchor',
        detail:d.detail||'',
        dur:+d.dur||45
      });
      break;
    }
    case 'select-date':{
      if(d.date){
        selectedDateStr=d.date;
        selectedDayIdx=parseYmd(d.date).getDay();
        render();
      }
      break;
    }
    case 'aura-speak':{
      const ro=auraState.lastReadout||generateAuraReadout('tap',null);
      spawnWaterRipples();
      speakAura(ro.headline+'. '+ro.body,{force:true});
      break;
    }
    case 'topic-aura-speak':{
      const ro=generateTopicAuraReadout(d.topic||VIEW);
      spawnWaterRipples();
      speakAura(ro.headline+'. '+ro.body,{force:true});
      break;
    }
    case 'set-voice-provider':{
      state.profile.voiceProvider=d.provider||'voicestudio';
      stopAuraSpeech();
      save();
      render();
      toast('Voice provider switched to '+(state.profile.voiceProvider==='voicestudio'?'VoiceStudio (Open Source)':(state.profile.voiceProvider==='gemini'?'Gemini HD':'Browser Natural'))+'.');
      break;
    }
    case 'vs-connect':{
      toast('Connecting to VoiceStudio…');
      connectVoiceStudio()
        .then(rt=>toast('Connected to VoiceStudio ('+rt.voices.length+' voices loaded).'))
        .catch(err=>toast((err&&err.message)||'VoiceStudio connection failed.'));
      break;
    }
    case 'vs-copy-cors':{
      const origins=Array.from(new Set([location.origin,'https://lifelockin.com'].filter(x=>x&&x!=='null'))).join(',');
      const cmd=`OMNIVOICE_ALLOWED_ORIGINS=${origins} voicestudio`;
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(cmd).then(()=>toast('Copied OMNIVOICE_ALLOWED_ORIGINS command!')).catch(()=>toast(cmd));
      } else {
        toast('Command ready: '+cmd);
      }
      break;
    }
    case 'select-vs-voice':{
      const vid=d.voice||'default';
      const vObj=getVoiceStudioVoiceList().find(v=>v.id===vid)||{id:vid,name:vid};
      state.profile.voiceProvider='voicestudio';
      state.profile.vsVoiceId=vObj.id;
      state.profile.vsVoiceName=vObj.name;
      save();
      if($('#voiceStudioPanel')){
        document.querySelectorAll('.voice-card[data-voice]').forEach(btn=>{
          const isSel=btn.dataset.voice===state.profile.vsVoiceId;
          btn.classList.toggle('sel',isSel);
          const lbl=btn.querySelector('.voice-card-foot span:first-child');
          if(lbl)lbl.textContent=isSel?'✓ Selected':'Select';
        });
      } else {
        render();
      }
      previewStudioVoice(vObj.id,null,{provider:'voicestudio'});
      toast('Previewing '+vObj.name+'…');
      break;
    }
    case 'select-browser-voice':{
      const bName=d.voice||'';
      state.profile.voiceProvider='browser';
      state.profile.auraVoiceName=bName;
      save();
      if($('#voiceStudioPanel')){
        document.querySelectorAll('.voice-card[data-voice]').forEach(btn=>{
          const isSel=btn.dataset.voice===bName;
          btn.classList.toggle('sel',isSel);
          const lbl=btn.querySelector('.voice-card-foot span:first-child');
          if(lbl)lbl.textContent=isSel?'✓ Selected':'Select';
        });
      } else {
        render();
      }
      previewStudioVoice(bName,null,{provider:'browser'});
      toast('Previewing '+(bName||'Auto Natural Voice')+'…');
      break;
    }
    case 'pref-gemini-voice':{
      state.profile.auraGeminiVoice=d.voice||'Aoede';
      save();
      if($('#voiceStudioPanel')){
        document.querySelectorAll('.voice-card[data-voice]').forEach(btn=>{
          const isSel=btn.dataset.voice===state.profile.auraGeminiVoice;
          btn.classList.toggle('sel',isSel);
          const lbl=btn.querySelector('.voice-card-foot span:first-child');
          if(lbl)lbl.textContent=isSel?'✓ Selected':'Select';
        });
      } else {
        render();
      }
      const gv=previewStudioVoice(state.profile.auraGeminiVoice,null,{provider:'gemini'});
      toast('Previewing '+gv.name+'…');
      break;
    }
    case 'pref-avatar-preset':{
      state.profile.avatarType='preset';
      state.profile.avatarPreset=d.preset;
      save();
      updateTopbarChrome();
      render();
      toast('Aura avatar updated!');
      break;
    }
    case 'studio-preview':
    case 'test-aura-voice':{
      const uIn=$('#vsUrlIn');if(uIn&&uIn.value)state.profile.vsUrl=String(uIn.value).trim().replace(/\/+$/,'')||'http://127.0.0.1:3900';
      const dIn=$('#vsDesignPromptIn');if(dIn)state.profile.vsDesignPrompt=dIn.value||'';
      const spSl=$('#studioSpeedSlider');if(spSl)state.profile.auraVoiceRate=Math.min(2.0,Math.max(0.5,parseFloat(spSl.value)||1.0));
      const piSl=$('#studioPitchSlider');if(piSl){const pv=parseFloat(piSl.value);if(!isNaN(pv))state.profile.auraVoicePitch=Math.min(6,Math.max(-6,pv));}
      const emSl=$('#studioEmotionSlider');if(emSl){const ev=parseFloat(emSl.value);if(!isNaN(ev))state.profile.auraVoiceEmotion=Math.min(100,Math.max(0,Math.round(ev)));}
      save();
      const vObj=previewStudioVoice();
      toast('Previewing '+(vObj&&vObj.name?vObj.name:'Aura')+' with current Studio Controls…');
      break;
    }
    case 'studio-stop':{
      stopAuraSpeech();
      toast('Voice preview stopped.');
      break;
    }
    case 'studio-reset':{
      state.profile.auraVoiceRate=1.0;
      state.profile.auraVoicePitch=0;
      state.profile.auraVoiceEmotion=50;
      state.profile.vsQualitySteps=16;
      state.profile.vsDesignPrompt='';
      save();
      render();
      toast('Voice Studio controls reset.');
      break;
    }
    case 'block-time':openBlockTimeModal();break;
    case 'select-day':{
      selectedDayIdx=+d.day;
      const wd=weekDatesFor(selectedDateStr);
      if(wd[selectedDayIdx])selectedDateStr=wd[selectedDayIdx];
      render();
      break;
    }
    case 'add-custom-slot':{
      const newId='slot_'+rid();
      state.customSlots.push({
        id:newId,t:'15:00',dur:45,days:[0,1,2,3,4,5,6],
        title:'New Custom Activity Block',
        detail:'Added to your schedule — customize time, days, and agent.',
        agent:'anchor'
      });
      state.customSlots.sort((a,b)=>mins(a.t)-mins(b.t));
      save();render();
      openSlotMenuModal(newId);
      break;
    }
    case 'reset-slots':{
      state.customSlots=JSON.parse(JSON.stringify(SLOTS));
      save();render();
      toast('Schedule reset to default wake-to-bed template.');
      break;
    }
    case 'slot':completeSlot(d.id);break;
    case 'focus-start':startFocus(+d.min);break;
    case 'focus-end':finishFocus(false);break;
    case 'park-del':state.parking=state.parking.filter(p=>p.id!==d.id);save();render();break;
    case 'prot':state.protein[k]=Math.max(0,(state.protein[k]||0)+(+d.n));save();render();toast('Protein updated: '+state.protein[k]+'g');break;
    case 'water':state.water[k]=Math.max(0,(state.water[k]||0)+(+d.n));save();render();break;
    case 'social':state.social[k]=Math.max(0,(state.social[k]||0)+(+d.n));save();render();break;
    case 'shift':state.shift=Math.max(-90,Math.min(180,(state.shift||0)+(+d.n)));save();render();toast('Schedule shifted to start at '+fmtMin(mins(SLOTS[0].t)+state.shift));break;
    case 'export-ics':exportIcs();break;
    case 'enable-notif':
      if(!('Notification' in window))toast('Browser notifications not supported in this view.');
      else Notification.requestPermission().then(p=>toast(p==='granted'?'Aura notifications enabled!':'Notification permission: '+p));
      break;
    case 'tasks-clear':state.tasks=state.tasks.filter(t=>!t.done);save();render();break;
    case 'quick':{const q=QUICK[d.q];if(!q)break;location.hash='aura';sendAura(q.text);break;}
    case 'clear-chat':state.messages=[];save();render();break;
    case 'workout-toggle':{
      const w=state.workoutDone[k]=state.workoutDone[k]||{};
      w[d.id]=!w[d.id];
      if(w[d.id]){
        (state.checks[k]=state.checks[k]||{})['workout']=true;
        triggerAuraReadout('complete',{title:'Daily Workout'},{speak:true,chime:true,chimeKind:'complete'});
      }
      save();render();toast('Workout logged!');
      break;
    }
    case 'copy-grocery':{
      const items=Array.from(document.querySelectorAll('[data-field="groc-chk"]')).map(x=>(x.checked?'[x] ':'[ ] ')+x.dataset.item).join('\n');
      if(navigator.clipboard)navigator.clipboard.writeText(items).then(()=>toast('Weekly grocery list copied to clipboard!'));
      else toast('Grocery list ready.');
      break;
    }
    case 'clear-grocery-checks':state.groceryChecked={};save();render();break;
    case 'watch-del':state.watchlist=state.watchlist.filter(w=>w.id!==d.id);save();render();break;
    case 'hunt-del':state.hunts=state.hunts.filter(h=>h.id!==d.id);save();render();break;
    case 'flip-cycle':{
      const order=['Sourced / Prep','Listed (FB + eBay)','Sold'];
      const f=state.flips.find(x=>x.id===d.id);
      if(f){f.status=order[(order.indexOf(f.status)+1)%order.length];save();render();}
      break;
    }
    case 'v-stage':{const v=state.ventures.find(x=>x.id===d.id);if(v){v.stage=+d.n;save();render();}break;}
    case 'v-active':state.ventures.forEach(x=>{x.active=x.id===d.id;});save();render();toast('Active venture updated.');break;
    case 'v-del':state.ventures=state.ventures.filter(x=>x.id!==d.id);save();render();break;
    case 'wk':{const wk=wkey(),w=state.week[wk]=state.week[wk]||{convos:0,shipped:0,flipsListed:0};w[d.k]=Math.max(0,(w[d.k]||0)+(+d.n));save();render();break;}
    case 'fam-schedule':{
      const f=activeFamilyIdeas().find(x=>x.id===d.id);
      if(f){
        state.familyLog.push({id:rid(),date:k,who:f.who,activity:f.title,note:f.note});
        (state.checks[k]=state.checks[k]||{})['family_sport']=true;
        save();render();toast('Logged family bonding: '+f.title);
      }
      break;
    }
    case 'nudge':triggerAgentNudge(d.agent);break;
    case 'open-connect':openConnectModal(d.svc,d.agent||'aura');break;
    case 'agent-int':runAgentIntegration(d.svc,d.agent,d.op,d.key);break;
    case 'link-all-demo':{
      INTEGRATIONS.forEach(it=>{
        const c=getConn(it.id);
        c.linked=true;c.read=true;c.write=true;c.modify=true;
        if(!c.account)c.account=it.placeholder.split('(')[0].trim();
      });
      logSync('aura','gcalendar','AUTH','Authorized all 8 external app integrations with READ/WRITE/MODIFY permissions.');
      render();
      toast('All 8 services linked with Read/Write/Modify permissions!');
      break;
    }
    case 'clear-synclog':state.syncLog=[];save();render();break;
    case 'pref-dish':{
      const list=state.profile.favoriteDishes=state.profile.favoriteDishes||[];
      const idx=list.indexOf(d.id);
      if(idx>=0){if(list.length>1)list.splice(idx,1);else toast('Keep at least 1 favorite dish selected.');}
      else list.push(d.id);
      save();render();
      break;
    }
    case 'pref-sport':{
      const list=state.profile.favoriteSports=state.profile.favoriteSports||[];
      const idx=list.indexOf(d.sport);
      if(idx>=0)list.splice(idx,1);
      else list.push(d.sport);
      save();render();
      break;
    }
    case 'export-json':{
      const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='lifelockin-'+(currentUser?currentUser.email.split('@')[0]:'backup')+'-'+dkey()+'.json';a.click();
      toast('Private account backup downloaded.');
      break;
    }
  }
}

function field(f,el){
  const d=el.dataset,k=dkey();
  switch(f){
    case 'slot':{completeSlot(d.id);break;}
    case 'big3':ensureBig3(k)[+d.i].t=el.value.trim();save();break;
    case 'big3d':ensureBig3(k)[+d.i].done=el.checked;save();render();break;
    case 'task':{const t=state.tasks.find(x=>x.id===d.id);if(t){t.done=el.checked;save();render();}break;}
    case 'meal-day':state.mealPlan[d.day]=el.value;save();render();break;
    case 'groc-chk':state.groceryChecked[d.item]=el.checked;save();render();break;
    case 'tr-chk':state.tradeRules.checklist[+d.i]=el.checked;save();render();break;
    case 'diy-step':{const p=state.projects.find(x=>x.id===d.pid);if(p&&p.steps[+d.idx]){p.steps[+d.idx].done=el.checked;save();render();}break;}
    case 'v-name':{const v=state.ventures.find(x=>x.id===d.id);if(v){v.name=el.value.trim();save();}break;}
    case 'v-next':{const v=state.ventures.find(x=>x.id===d.id);if(v){v.next=el.value.trim();save();}break;}
    case 'bridge-goal':state.bridge.goal=el.value.replace(/[^\d]/g,'');save();render();break;
    case 'bridge-earned':state.bridge.earned=el.value.replace(/[^\d]/g,'');save();render();break;
    case 'prof':{
      state.profile[d.k]=(d.k==='vsUrl')?(el.value.trim().replace(/\/+$/,'')||'http://127.0.0.1:3900'):el.value.trim();
      if(d.k==='wakeTime')state.shift=Math.max(-90,Math.min(180,mins(el.value)-mins('06:00')));
      if(d.k==='name'&&currentUser){
        currentUser.name=state.profile.name;
        const accs=loadAccounts();
        if(accs[currentUser.email]){accs[currentUser.email].name=state.profile.name;saveAccounts(accs);}
        updateUserChip();
      }
      save();
      if(d.k==='geminiApiKey')render();
      toast('Preference saved.');
      break;
    }
    case 'prof-num':{
      state.profile[d.k]=+el.value||0;
      save();render();
      toast('Target updated.');
      break;
    }
    case 'prof-bool':{
      state.profile[d.k]=el.checked;
      save();updateTopbarChrome();
      if(d.k==='auraAudio'&&!el.checked)stopAuraSpeech();
      toast('Setting updated.');
      break;
    }
    case 'prof-float':{
      const rawNum=parseFloat(el.value);
      let val=isNaN(rawNum)?0:rawNum;
      if(d.k==='auraReminderMins')val=Math.min(10,Math.max(1,val||10));
      else if(d.k==='auraVoiceRate')val=Math.min(2.0,Math.max(0.5,val||1.0));
      else if(d.k==='auraVoicePitch')val=Math.min(6,Math.max(-6,val));
      else if(d.k==='auraVoiceEmotion')val=Math.min(100,Math.max(0,Math.round(val)));
      else if(d.k==='vsQualitySteps')val=Math.min(128,Math.max(1,Math.round(val||16)));
      state.profile[d.k]=val;
      save();
      toast('Setting updated.');
      break;
    }
    case 'sched-date':{
      if(el.value){
        selectedDateStr=el.value;
        selectedDayIdx=parseYmd(el.value).getDay();
        render();
      }
      break;
    }
  }
}

function form(f,el){
  const k=dkey();
  switch(f){
    case 'park':{const inp=el.querySelector('input'),v=inp.value.trim();if(v){state.parking.push({id:rid(),t:v,d:k});save();render();toast('Parked for later—stay on your current block.');}break;}
    case 'win':{const inp=el.querySelector('input'),v=inp.value.trim();if(v){state.wins.push({id:rid(),t:v,d:k});save();render();toast('Win logged!');}break;}
    case 'chat':{const inp=el.querySelector('textarea'),v=inp.value.trim();if(v){inp.value='';sendAura(v);}break;}
    case 'aura-inline':{const inp=el.querySelector('input'),v=inp.value.trim();if(v){inp.value='';sendAura(v);spawnWaterRipples();}break;}
    case 'topic-aura':{const inp=el.querySelector('input'),v=inp.value.trim();if(v){inp.value='';feedAuraTopic(el.dataset.topic||VIEW,v);}break;}
    case 'grocery':{const inp=el.querySelector('input'),v=inp.value.trim();if(v){state.customGroceries.push(v);save();render();}break;}
    case 'watch':{
      const sym=el.sym.value.trim().toUpperCase(),level=el.level.value.trim(),note=el.note.value.trim();
      if(sym){state.watchlist.push({id:rid(),sym,bias:'Watch',level,note});save();render();}
      break;
    }
    case 'trade':{
      const sym=el.sym.value.trim().toUpperCase(),pnl=+el.pnl.value,setup=el.setup.value.trim();
      if(sym){state.trades.push({id:rid(),date:k,sym,pnl,setup});save();render();toast('Trade logged.');}
      break;
    }
    case 'hunt':{
      const item=el.item.value.trim(),maxBuy=+el.maxBuy.value,estSell=+el.estSell.value||0;
      if(item){state.hunts.push({id:rid(),item,maxBuy,estSell,purpose:estSell>0?'Resell Flip':'Personal / Family'});save();render();}
      break;
    }
    case 'flip':{
      const item=el.item.value.trim(),buy=+el.buy.value,fees=+el.fees.value,sell=+el.sell.value,status=el.status.value;
      if(item){state.flips.push({id:rid(),item,buy,fees,sell,status});save();render();toast('Added to Reseller Inventory.');}
      break;
    }
    case 'diy-step-add':{
      const pid=el.dataset.pid,inp=el.querySelector('input'),v=inp.value.trim();
      const p=state.projects.find(x=>x.id===pid);
      if(p&&v){p.steps.push({t:v,done:false});save();render();}
      break;
    }
    case 'diy-new':{
      const title=el.title.value.trim(),cat=el.cat.value,estSave=+el.save.value||100,parts=el.parts.value.trim();
      const steps=el.steps.value.split(',').map(s=>s.trim()).filter(Boolean).map(t=>({t,done:false}));
      if(title){state.projects.unshift({id:rid(),title,cat,ytQuery:title+' DIY step by step',estSave,parts,steps:steps.length?steps:[{t:'Verify parts and tools',done:false}]});save();render();toast('DIY Guide created!');}
      break;
    }
    case 'venture':{
      const inp=el.querySelector('input'),v=inp.value.trim();
      if(v){state.ventures.push({id:rid(),name:v,stage:0,next:'Define first validation conversation',active:!state.ventures.length});save();render();}
      break;
    }
    case 'family-log':{
      const who=el.who.value.trim(),activity=el.activity.value.trim(),note=el.note.value.trim();
      if(activity){state.familyLog.push({id:rid(),date:k,who,activity,note});save();render();toast('Family moment saved!');}
      break;
    }
    case 'pref-custom-dish':{
      const nm=el.name.value.trim(),pr=+el.protein.value||45,ings=el.ings.value.split(',').map(x=>({item:x.trim(),cat:'Meat & Seafood'})).filter(x=>x.item);
      if(nm){
        const id='cust_'+rid();
        state.profile.customDishes=state.profile.customDishes||[];
        state.profile.customDishes.push({id,name:nm,slot:'Custom Favorite',protein:pr,cals:pr*10,prep:'15 min',ingredients:ings,steps:'Custom favorite high-protein recipe.'});
        state.profile.favoriteDishes=state.profile.favoriteDishes||[];
        state.profile.favoriteDishes.push(id);
        save();render();
        toast('Added '+nm+' to your favorite dishes!');
      }
      break;
    }
    case 'change-pass':{
      const pw=el.newpass.value;
      if(pw.length<4){toast('Password must be at least 4 characters.');return;}
      if(currentUser){
        const accs=loadAccounts();
        if(accs[currentUser.email]){
          accs[currentUser.email].passHash=simpleHash(pw);
          saveAccounts(accs);
          el.reset();
          toast('Password updated for '+currentUser.email+'!');
        }
      }
      break;
    }
  }
}

document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&main.contains(b)){if(b.tagName==='A')return;act(b.dataset.act,b);}else if(b&&$('#modalRoot').contains(b)){act(b.dataset.act,b);}});
document.addEventListener('change',e=>{const f=e.target.closest('[data-field]');if(f&&main.contains(f))field(f.dataset.field,f);});
document.addEventListener('submit',e=>{const f=e.target.closest('form[data-form]');if(f&&main.contains(f)){e.preventDefault();form(f.dataset.form,f);}});

if('speechSynthesis' in window){
  window.speechSynthesis.onvoiceschanged=()=>{if(VIEW==='prefs')renderIfIdle(false);};
}

/* ---------- Boot Session or Prompt Login ---------- */
(function initApp(){
  const sessUser=loadSessionUser();
  if(sessUser){
    loginUser(sessUser,false);
  } else {
    render();
  }
})();