"use client";
import {useRef,useState} from 'react';
import { launchFlowRelayDemo, useViewportVideo } from '../useInView';

const iconSvg = (d, color) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`)}`;

const highlights = {
 dlq:{name:'Dead letters',image:iconSvg('<path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/>', '#cc089e'),quote:'park exhausted deliveries with their exact HTTP status code, latency, and response body snippet.'},
 replay:{name:'One-click replay',image:iconSvg('<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>', '#46022f'),quote:'sets X-FlowRelay-Replay: true and dispatches immediately so you get instant status feedback.'},
 audit:{name:'Attempt history',image:iconSvg('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>', '#cc089e'),quote:'preserves every previous DeliveryAttempt row alongside the replay so nothing disappears from the audit trail.'}
};

export default function App(){
 const [order,setOrder]=useState(['dlq','replay','audit']);
 const selected=order[0];
 const videoRef = useRef(null);
 useViewportVideo(videoRef);

 function select(id){if(id!==selected)setOrder(old=>[id,...old.filter(x=>x!==id)]);}
 return <main id="recovery"><section className="activation" aria-label="Dead letter recovery">
  <div className="copy">
   <div className="introduction">
    <div className="tag" aria-label="Recovery"><i/><i/><i/><span>RECOVERY</span></div>
    <h1>Replay dead letters <em>in a single click</em></h1>
    <p className="description">When a downstream API stays down past max attempts, FlowRelay moves the delivery to Dead Letters instead of dropping it. Fix the receiver, click Replay, and keep every historical attempt logged.</p>
   </div>
   <div className="bottom">
    <div className="customer">
     <div className="logos" aria-label="Recovery highlights">{Object.entries(highlights).map(([id,c])=><button key={id} className={'logo '+(id===selected?'active':'')} style={{transform:`translateX(${order.indexOf(id)*32}px)`,zIndex:3-order.indexOf(id)}} onClick={()=>select(id)} aria-label={`Read ${c.name}`} aria-pressed={selected===id}><img src={c.image} alt={c.name}/></button>)}</div>
     <div className="quotes" aria-live="polite">{Object.entries(highlights).map(([id,c])=><p key={id} className={'quote '+(id===selected?'selected':'')} aria-hidden={id!==selected}><strong>{c.name}</strong> {c.quote}</p>)}</div>
    </div>
    <div className="buttons"><button type="button" className="button primary" onClick={()=>launchFlowRelayDemo('/dead-letters')}>Open dead letters <span className="arrow-track"><svg viewBox="0 0 16 16"><path d="M2 8h11M8 3l5 5-5 5"/></svg><svg viewBox="0 0 16 16"><path d="M2 8h11M8 3l5 5-5 5"/></svg></span></button><a className="button secondary" href="/dead-letters">Inspect queue</a></div>
   </div>
  </div>
  <div className="visual"><div className="video-frame"><video ref={videoRef} src="https://assets.21st.dev/42nd/studio/6206812edc002133865e4097d4025b940fdd2b5600b11befc110921494510e88/assets/execution.webm" poster="https://assets.21st.dev/42nd/studio/6206812edc002133865e4097d4025b940fdd2b5600b11befc110921494510e88/assets/execution.avif" muted loop playsInline preload="none" aria-label="Pink mechanical wheel catching failed deliveries into dead-letter recovery buckets"/></div></div>
 </section></main>
}
