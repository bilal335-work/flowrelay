"use client";
import React, {useEffect, useRef, useState} from 'react';
import { launchFlowRelayDemo, useViewportVideo, useVisibilityCallback } from '../useInView';

const iconSvg = (d, color) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`)}`;

const highlights = [
  {name:'Filter rules', logo:iconSvg('<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>', '#b53d0a'), quote:'match nested JSON paths like order.items.0.sku using equals, not_equals, contains, and exists.'},
  {name:'Field mapping', logo:iconSvg('<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/>', '#381005'), quote:'reshapes payloads in MERGE or MAPPED_ONLY mode and attaches custom outbound headers per destination.'},
  {name:'Filtered audit', logo:iconSvg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>', '#8f2f08'), quote:'stores unmatched webhooks with status FILTERED so you always know why a destination did not fire.'}
];

function RoutingStories({ sectionRef }){
  const [order,setOrder]=useState([0,1,2]);
  const [active,setActive]=useState(0);
  const nodes=useRef({});
  const busy=useRef(false);
  const timer=useRef(null);
  const alive=useRef(true);
  const inViewRef=useRef(false);
  const orderRef=useRef(order);
  const select=useRef(null);

  select.current=(id)=>{
    if(busy.current || id===orderRef.current[0]) return;
    clearTimeout(timer.current);busy.current=true;
    const old=orderRef.current;
    const next=[id,...old.filter(n=>n!==id)];
    setActive(id);
    const ease='cubic-bezier(.87,0,.13,1)';
    const animations=old.map((n,i)=>{
      const dx=(next.indexOf(n)-i)*32;
      const node=nodes.current[n];
      if(!node)return {finished:Promise.resolve(),cancel:()=>{}};
      if(n===id){
        node.style.zIndex='0';
        setTimeout(()=>{if(alive.current&&node)node.style.zIndex='4'},480);
        return node.animate([
          {transform:'translateX(0) scale(1)',offset:0,easing:'ease-out'},
          {transform:`translateX(${dx*.2}px) scale(.8)`,offset:.25,easing:ease},
          {transform:`translateX(${dx-10.8}px) scale(.8)`,offset:.7,easing:'ease-out'},
          {transform:`translateX(${dx}px) scale(1)`,offset:1}
        ],{duration:800,fill:'forwards'});
      }
      return node.animate([{transform:'translateX(0)'},{transform:`translateX(${dx}px)`}],{duration:800,easing:ease,fill:'forwards'});
    });
    Promise.all(animations.map(a=>a.finished)).then(()=>{
      if(!alive.current)return;
      orderRef.current=next;setOrder(next);
      requestAnimationFrame(()=>{animations.forEach(a=>a.cancel());busy.current=false;if(inViewRef.current)timer.current=setTimeout(()=>select.current(orderRef.current.at(-1)),3500)});
    });
  };

  useVisibilityCallback(sectionRef, visible => {
    inViewRef.current = visible;
    clearTimeout(timer.current);
    if(visible) timer.current = setTimeout(()=>select.current(orderRef.current.at(-1)), 3500);
  });
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;clearTimeout(timer.current)}},[]);

  return <div className="stories">
    <div className="logos" aria-label="Routing highlights">{order.map((id,i)=><button key={id} ref={el=>nodes.current[id]=el} style={{zIndex:3-i}} className={'logo '+(active===id?'selected':'')} onClick={()=>select.current(id)} aria-label={`Show ${highlights[id].name}`} aria-pressed={active===id}><img src={highlights[id].logo} alt={highlights[id].name}/></button>)}</div>
    <div className="quotes" aria-live="polite">{highlights.map((c,i)=><p key={c.name} className={'quote '+(active===i?'active':'')} aria-hidden={active!==i}><strong>{c.name}</strong> {c.quote}</p>)}</div>
  </div>
}

export default function App(){
 const sectionRef = useRef(null);
 const videoRef = useRef(null);
 useViewportVideo(videoRef);

 return <main ref={sectionRef} id="routing"><section className="business-agents" aria-labelledby="agents-title">
   <div className="copy-panel">
    <div className="intro">
     <div className="tag" aria-label="Routing"><i/><i/><i/><span>ROUTING</span></div>
     <h1 id="agents-title">Filter and reshape payloads <span>per destination</span></h1>
     <p className="description">Fan out one inbound endpoint to multiple receivers. Evaluate dot-path filter rules, map nested JSON into flat schemas, inject custom headers, and re-sign every outbound body.</p>
    </div>
    <div className="bottom"><RoutingStories sectionRef={sectionRef}/><div className="actions">
     <button type="button" className="button primary" onClick={()=>launchFlowRelayDemo('/endpoints')}>Open live demo <span className="arrow-track"><svg viewBox="0 0 24 24"><path d="M4 12h16M13 5l7 7-7 7"/></svg><svg viewBox="0 0 24 24"><path d="M4 12h16M13 5l7 7-7 7"/></svg></span></button>
     <a className="button secondary" href="/endpoints">Configure endpoints</a>
    </div></div>
   </div>
   <div className="visual-panel"><div className="robot"><video ref={videoRef} src="https://assets.21st.dev/42nd/studio/19792cc2cd502e8d44d7462dbb4a2332a548dbb03a8a31cba42387848b7139cd/assets/agents.webm" loop muted playsInline preload="metadata" aria-label="Animated retro robot transforming outbound payloads"/></div></div>
 </section></main>
}
