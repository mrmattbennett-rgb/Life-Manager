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
