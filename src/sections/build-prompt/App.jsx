"use client";
import {useEffect,useRef,useState} from 'react';
import { launchFlowRelayDemo, useVisibilityCallback } from '../useInView';

const examples = [
  '{"event":"order.placed","priority":"standard","order":{"id":"NF-4095","items":[{"sku":"WALNUT-PANEL-72","qty":6}]}}',
  '{"event":"order.placed","priority":"rush","order":{"id":"NF-4096","total_cents":215000},"customer":{"company":"Birchwood Trim"}}',
  '{"event":"order.draft_saved","priority":"standard","quote":{"id":"QT-940","total_cents":38900}}'
];
const presets = [
  ['Standard order (retry)', '{"event":"order.placed","priority":"standard","order":{"id":"NF-4095","items":[{"sku":"WALNUT-PANEL-72","qty":6}]}}'],
  ['Rush order (dead letter)', '{"event":"order.placed","priority":"rush","order":{"id":"NF-4096","total_cents":215000},"customer":{"company":"Birchwood Trim"}}'],
  ['Draft quote (filtered)', '{"event":"order.draft_saved","priority":"standard","quote":{"id":"QT-940","total_cents":38900}}']
];
function Arrow(){return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-7 7 7-7-7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}

export default function App(){
  const [value,setValue]=useState('');
  const [focused,setFocused]=useState(false);
  const [selected,setSelected]=useState(null);
  const sectionRef=useRef(null), input=useRef(null), panel=useRef(null), pulse=useRef(null);
  const visibleRef=useRef(false), timersRef=useRef({tick:null,blink:null});
  const cycle=useRef({index:0,count:0,deleting:false,visible:true,started:false});
  const stateRef=useRef({focused:false,value:''});
  stateRef.current={focused,value};

  const stopTyping=()=>{
    clearTimeout(timersRef.current.tick);
    clearInterval(timersRef.current.blink);
    timersRef.current={tick:null,blink:null};
  };

  const stopPulse=()=>{
    pulse.current?.cancel();
    pulse.current=null;
  };

  // Update placeholder directly on DOM input element (0 React re-renders per character!)
  const startTyping=()=>{
    stopTyping();
    const {focused:f, value:v} = stateRef.current;
    if(!visibleRef.current || f || v.trim()){
      if(input.current) input.current.placeholder = v.trim() ? '' : examples[cycle.current.index].slice(0,cycle.current.count);
      return;
    }
    const c=cycle.current;
    const render=()=>{ if(input.current) input.current.placeholder = examples[c.index].slice(0,c.count)+(c.visible?'|':''); };
    c.visible=true; render();
    const tick=()=>{
      const text=examples[c.index];
      c.count=Math.max(0,Math.min(text.length,c.count+(c.deleting?-1:1)));
      render();
      let delay=c.deleting?24:36;
      if(!c.deleting&&c.count===text.length){c.deleting=true;delay=1600;}
      else if(c.deleting&&c.count===0){c.deleting=false;c.index=(c.index+1)%examples.length;delay=500;}
      timersRef.current.tick=setTimeout(tick,delay);
    };
    timersRef.current.tick=setTimeout(tick,c.started?36:400);
    c.started=true;
    timersRef.current.blink=setInterval(()=>{c.visible=!c.visible;render()},500);
  };

  const syncPulse=()=>{
    const {focused:f, value:v} = stateRef.current;
    if(!visibleRef.current || f || v.trim()){stopPulse();return;}
    if(!pulse.current && panel.current){
      pulse.current=panel.current.animate(
        [{transform:'scale(1)'},{transform:'scale(1.008)'}],
        {duration:1100,direction:'alternate',iterations:Infinity,easing:'ease-in-out'}
      );
    }
  };

  useVisibilityCallback(sectionRef, visible => {
    visibleRef.current = visible;
    if(visible){ startTyping(); syncPulse(); }
    else { stopTyping(); stopPulse(); }
  });

  useEffect(()=>{ startTyping(); syncPulse(); return ()=>{stopTyping();stopPulse()}; },[focused,value]);

  const change=e=>{
    const next=e.target.value;setValue(next);stopPulse();
    if(selected!==null&&next!==presets[selected][1])setSelected(null);
    if(!next.trim()){cycle.current={...cycle.current,count:0,deleting:false,visible:true,started:false};setFocused(false);}
  };
  const choose=i=>{
    setValue(presets[i][1]);setSelected(i);stopPulse();
    input.current.focus();requestAnimationFrame(()=>{const n=presets[i][1].length;input.current.setSelectionRange(n,n)});
  };
  const submit=async e=>{
    e.preventDefault();
    await launchFlowRelayDemo('/test-sender');
  };

  return <main ref={sectionRef} id="playground"><section className="build-section" aria-labelledby="build-title"><div className="content"><h1 id="build-title">What webhook do you want to test?</h1><form onSubmit={submit} className="prompt-form"><div className="prompt-wrap"><textarea ref={input} aria-label="Test webhook JSON payload" name="prompt" rows="2" value={value} placeholder="|" onChange={change} onFocus={()=>{setFocused(true);stopPulse()}} onBlur={()=>setFocused(false)} onPointerDown={()=>setFocused(true)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey)submit(e)}}/><div ref={panel} className="prompt-panel"/><button className="submit mobile-submit" type="submit" aria-label="Send in Test Sender"><Arrow/></button></div><div className="prompt-toolbar" role="group" aria-label="Webhook presets"><div className="presets">{presets.map(([label],i)=><button key={label} type="button" className={'preset'+(selected===i?' selected':'')} onClick={()=>choose(i)}>{label}</button>)}</div><button className="submit desktop-submit" type="submit" aria-label="Send in Test Sender"><Arrow/></button></div></form></div></section></main>
}
