"use client";
import {useEffect,useRef,useState} from 'react';
import { launchFlowRelayDemo, useViewportVideo, useVisibilityCallback } from '../useInView';

const iconSvg = (d, color) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`)}`;

const highlights=[
 {name:'Atomic locks',image:iconSvg('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', '#5c5f00'),quote:<> claim pending rows via conditional updateMany in SQLite WAL with 30-second stale lock recovery.</>},
 {name:'SSRF guard',image:iconSvg('<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>', '#102b03'),quote:<> checks resolved DNS IPs before every fetch and blocks private LANs, metadata ranges, and 3xx redirects.</>},
 {name:'Dual worker',image:iconSvg('<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>', '#5c5f00'),quote:<> runs in-process via Next.js instrumentation.ts or as a standalone npm run worker process.</>}
];

function DeliveryNotes({ sectionRef }){
 const [order,setOrder]=useState([0,1,2]);
 const [moving,setMoving]=useState(null);
 const timer=useRef(),finish=useRef(),inViewRef=useRef(false),orderRef=useRef(order),movingRef=useRef(null);
 orderRef.current=order; movingRef.current=moving;

 function select(id){
  clearTimeout(timer.current);
  if(movingRef.current!==null||id===orderRef.current[0])return;
  setMoving(id);
  finish.current=setTimeout(()=>{setOrder(o=>[id,...o.filter(x=>x!==id)]);setMoving(null)},800);
 }

 const schedule=()=>{
  clearTimeout(timer.current);
  if(inViewRef.current && movingRef.current===null){
   timer.current=setTimeout(()=>select(orderRef.current[2]),3500);
  }
 };

 useVisibilityCallback(sectionRef, visible => { inViewRef.current = visible; if(visible) schedule(); else clearTimeout(timer.current); });
 useEffect(()=>{if(moving===null) schedule(); return()=>clearTimeout(timer.current)},[order,moving]);
 useEffect(()=>()=>clearTimeout(finish.current),[]);

 const next=moving===null?order:[moving,...order.filter(x=>x!==moving)];
 return <div className="customers">
  <div className={`logos ${moving!==null?'moving':''}`} aria-label="Delivery highlights">
   {highlights.map((c,id)=>{const from=order.indexOf(id),to=next.indexOf(id);return <button key={id} aria-label={`Show ${c.name}`} aria-pressed={next[0]===id} onClick={()=>select(id)} className={`logo ${moving===id?'promoting':''}`} style={{left:from*32,zIndex:moving===id?4:3-from,'--dx':`${(to-from)*32}px`,transform:moving!==null&&moving!==id?`translateX(${(to-from)*32}px)`:undefined}}><img src={c.image} alt={c.name} style={{opacity:next[0]===id?1:.4}}/></button>})}
  </div>
  <div className="quotes">{highlights.map((c,id)=><p key={id} className={`quote ${next[0]===id?'active':''}`}><strong>{c.name}</strong>{c.quote}</p>)}</div>
 </div>
}

export default function App(){
 const sectionRef = useRef(null);
 const videoRef = useRef(null);
 useViewportVideo(videoRef);

 return <main ref={sectionRef} id="delivery"><section className="orchestration" aria-labelledby="title">
  <div className="content">
   <div className="intro"><div className="pills" aria-label="Delivery"><i/><i/><span>DELIVERY</span><i/></div>
   <h1 id="title">Retry outages with<br/><em>exponential backoff</em></h1>
   <p className="description">When a receiver times out or returns 503, the worker backs off at 2s, 4s, and 8s intervals up to 60s. Outbound requests enforce timeouts and a 64 KB response body cap.</p></div>
   <div className="bottom"><DeliveryNotes sectionRef={sectionRef}/><div className="actions"><button type="button" className="trial" onClick={()=>launchFlowRelayDemo('/test-sender')}>Open live demo <span className="arrow-window"><span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></span><span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></span></span></button><a className="explore" href="/test-sender">Open test sender</a></div></div>
  </div>
  <div className="media"><video ref={videoRef} src="https://assets.21st.dev/42nd/studio/773be59b37a1bb06834532512c72059a0f26ac6aa231d7cb0de0c8e89a386282/assets/orchestration.webm" poster="https://assets.21st.dev/42nd/studio/773be59b37a1bb06834532512c72059a0f26ac6aa231d7cb0de0c8e89a386282/assets/orchestration-poster.avif" loop muted playsInline preload="none" aria-label="Animated green puzzle cube routing webhook deliveries through retry paths"/></div>
 </section></main>
}
