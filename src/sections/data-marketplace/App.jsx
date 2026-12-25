"use client";
import {useEffect,useRef,useState} from 'react';
import { launchFlowRelayDemo, useViewportVideo, useVisibilityCallback } from '../useInView';

const iconSvg = (d, color) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`)}`;

const highlights = [
  {name:'HMAC-SHA256', logo:iconSvg('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', '#395afa'), quote:<>verifies X-FlowRelay-Signature against raw bytes with timingSafeEqual and rejects invalid requests with 401.</>},
  {name:'Idempotency', logo:iconSvg('<path d="M20 6 9 17l-5-5"/>', '#001433'), quote:<>enforces a unique (endpointId, idempotencyKey) index in SQLite so duplicate upstream retries return 200 without re-queuing.</>},
  {name:'Header scrub', logo:iconSvg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>', '#2648ec'), quote:<>strips Cookie and Authorization headers before storing the full inbound request body in SQLite WAL.</>}
];

function FeatureStories({ sectionRef }){
  const [order,setOrder]=useState([0,1,2]);
  const [active,setActive]=useState(0);
  const refs=useRef([]), busy=useRef(false), timer=useRef(), orderRef=useRef(order), alive=useRef(true);
  const inViewRef=useRef(false);
  const rotateRef=useRef();

  function schedule(){clearTimeout(timer.current);if(!inViewRef.current)return;timer.current=setTimeout(()=>rotateRef.current(orderRef.current[2]),3500)}
  function rotate(id){
    clearTimeout(timer.current);
    if(busy.current)return;
    const previous=orderRef.current;
    if(previous[0]===id)return;
    busy.current=true;
    const next=[id,...previous.filter(v=>v!==id)];
    setActive(id);
    const animations=previous.map((v,index)=>{
      const target=next.indexOf(v), dx=(target-index)*32;
      const node=refs.current[v];
      if(!node)return {finished:Promise.resolve(),cancel:()=>{}};
      if(v!==id)return node.animate([{transform:'translateX(0)'},{transform:`translateX(${dx}px)`}],{duration:800,easing:'cubic-bezier(.87,0,.13,1)',fill:'forwards'});
      node.style.zIndex=0;
      setTimeout(()=>{if(alive.current&&node)node.style.zIndex=4},480);
      return node.animate([
        {transform:'translateX(0) scale(1)',offset:0},
        {transform:`translateX(${dx*.06}px) scale(.8)`,offset:.25},
        {transform:`translateX(${dx-10.8}px) scale(.8)`,offset:.7},
        {transform:`translateX(${dx}px) scale(1)`,offset:1}
      ],{duration:800,easing:'cubic-bezier(.87,0,.13,1)',fill:'forwards'});
    });
    Promise.all(animations.map(a=>a.finished)).then(()=>{
      if(!alive.current)return;
      orderRef.current=next;setOrder(next);
      requestAnimationFrame(()=>{animations.forEach(a=>a.cancel());busy.current=false;schedule()});
    });
  }
  rotateRef.current=rotate;
  useVisibilityCallback(sectionRef, visible => { inViewRef.current = visible; if(visible) schedule(); else clearTimeout(timer.current); });
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;clearTimeout(timer.current)}},[]);

  return <div className="stories">
    <div className="logos" aria-label="Ingestion highlights">
      {highlights.map((c,id)=><button key={c.name} ref={el=>refs.current[id]=el} className={'logo '+(active===id?'selected':'')} style={{left:order.indexOf(id)*32,zIndex:3-order.indexOf(id)}} onClick={()=>rotate(id)} aria-label={`Show ${c.name}`} aria-pressed={active===id}><img src={c.logo} alt={c.name}/></button>)}
    </div>
    <div className="quotes" aria-live="polite">
      {highlights.map((c,id)=><p key={c.name} className={'quote '+(active===id?'visible':'')}><strong>{c.name}</strong> {c.quote}</p>)}
    </div>
  </div>
}

export default function App(){
 const sectionRef = useRef(null);
 const videoRef = useRef(null);
 useViewportVideo(videoRef);

 return <main ref={sectionRef} id="ingest"><section className="marketplace" aria-labelledby="marketplace-title">
  <div className="copy">
   <div className="intro">
    <div className="data-tag" aria-label="Ingest"><i/><i/><i/><span>INGEST</span></div>
    <h1 id="marketplace-title">Verify and store every <span>inbound webhook</span></h1>
    <p className="description">Give every upstream service a dedicated ingest URL and rotatable signing secret. FlowRelay verifies HMAC-SHA256 signatures, deduplicates idempotency keys, and saves raw requests to SQLite.</p>
   </div>
   <div className="bottom"><FeatureStories sectionRef={sectionRef}/>
    <div className="buttons">
     <button type="button" className="button primary" onClick={()=>launchFlowRelayDemo('/events')}>Open live demo <span className="arrow-track"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg></span></button>
     <a className="button secondary" href="/events">Inspect events</a>
    </div>
   </div>
  </div>
  <div className="visual"><video ref={videoRef} src="https://assets.21st.dev/42nd/studio/9e0be2107ed68475e9c965d588c0d4faf3b60c92920f771a70358cad5976817e/assets/data.webm" poster="https://assets.21st.dev/42nd/studio/9e0be2107ed68475e9c965d588c0d4faf3b60c92920f771a70358cad5976817e/assets/data-poster.avif" muted playsInline loop preload="none" aria-label="Animated blue magnifying glass inspecting inbound webhook packets"/></div>
 </section></main>
}
