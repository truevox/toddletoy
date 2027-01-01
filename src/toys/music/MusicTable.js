import { AudioEngine } from '../../game/audio/AudioEngine.js';
import { INSTRUMENTS, musicSound, padName } from './sounds.js';

const COLORS = ['#ff9b87', '#ffc67e', '#f9e57d', '#a6d98c', '#84dcd1', '#88c2ff', '#b8a2ee', '#efa6d6'];
const CSS = `
#music-table {position:fixed;inset:0;z-index:1000;box-sizing:border-box;background:radial-gradient(ellipse at 30% 0%,#41355c,#171d39 75%);color:white;font-family:Arial,sans-serif;display:flex;flex-direction:column;gap:clamp(8px,2vh,18px);padding:max(10px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));overflow:auto;overscroll-behavior:contain}
#music-table * {box-sizing:border-box}
#music-table header {display:flex;align-items:center;gap:12px;justify-content:space-between;flex-shrink:0}
#music-table h1 {font-size:clamp(1.25rem,4vw,2rem);margin:0;line-height:1.2}
#music-table button {font:inherit;cursor:pointer;min-height:44px;min-width:44px;user-select:none;-webkit-tap-highlight-color:transparent}
#music-table button:focus-visible {outline:3px solid white;outline-offset:3px}
#music-table .mt-back,#music-table .mt-bank {border:1px solid #ffffff55;background:#ffffff12;color:white;border-radius:14px;padding:8px 12px}
#music-table .mt-banks {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;flex-shrink:0}
#music-table .mt-bank {font-weight:700;font-size:clamp(.85rem,3vw,1.1rem);padding:6px}
#music-table .mt-bank[aria-pressed=true] {background:#eee2ff;color:#34234a;border-color:white}
#music-table .mt-pads {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(64px,1fr);gap:clamp(8px,2vw,18px);flex:1;min-height:160px;touch-action:none;user-select:none}
#music-table .mt-pad {border:0;border-radius:clamp(12px,3vw,24px);background:var(--pad);color:#27203b;box-shadow:inset 0 -7px 0 #0002;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:4px;touch-action:none;padding:8px;position:relative}
#music-table .mt-pad .mt-symbol {font-size:clamp(1.7rem,6vw,4rem)}
#music-table .mt-pad .mt-name {font-size:clamp(.75rem,2.6vw,1rem);font-weight:700}
#music-table .mt-pad.is-playing {filter:brightness(1.22);box-shadow:inset 0 0 0 4px white,0 0 18px var(--pad);transform:scale(.97)}
#music-table .mt-pads[data-bank=drums] .mt-pad {border-radius:45%}
#music-table .mt-help {text-align:center;font-size:.85rem;color:#e0d9f5;margin:0;flex-shrink:0}
@media (max-height:500px) and (min-width:600px) {#music-table .mt-pads {grid-template-columns:repeat(8,minmax(0,1fr));min-height:88px}#music-table .mt-pads[data-bank=drums]{grid-template-columns:repeat(4,minmax(0,1fr))}#music-table .mt-pad .mt-symbol{font-size:2rem}}
@media (prefers-reduced-motion:reduce) {#music-table .mt-pad.is-playing{transform:none}}
`;
function button(cls, label, text) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.setAttribute('aria-label', label); b.textContent = text;
    return b;
}
export class MusicTable {
    constructor(router, configManager, { makeEngine = opts => new AudioEngine(opts) } = {}) {
        this.router = router; this.configManager = configManager; this.makeEngine = makeEngine;
        this.root = null; this.engine = null; this.visible = false; this.bank = 'marimba';
        this.pointers = new Map(); this.flashes = new Map(); this.epoch = 0;
        this.onVisibility = () => { if (document.hidden) this.silence(); };
        this.onBlur = () => this.silence();
    }
    build() {
        const root = document.createElement('section'); root.id = 'music-table'; root.setAttribute('aria-label', 'Music Table');
        const style = document.createElement('style'); style.textContent = CSS; root.append(style);
        const header = document.createElement('header');
        const back = button('mt-back','Back to toy box','← Back'); back.onclick = () => this.router.navigate('/');
        const title = document.createElement('h1'); title.textContent = '🎵 Music Table'; header.append(back,title);
        root.append(header);
        this.banks = document.createElement('div'); this.banks.className = 'mt-banks'; this.banks.setAttribute('role','group'); this.banks.setAttribute('aria-label','Instruments');
        for (const b of INSTRUMENTS) {
            const control = button('mt-bank', b.name, b.icon + ' ' + b.name);
            control.dataset.bank = b.id; control.onclick = () => this.select(b.id);
            this.banks.append(control);
        }
        this.pads = document.createElement('div'); this.pads.className = 'mt-pads'; this.pads.setAttribute('role','group'); this.pads.setAttribute('aria-label','Play notes');
        const padAt = (x,y) => { const hit = document.elementFromPoint(x,y)?.closest('.mt-pad'); return hit && this.pads.contains(hit) ? hit : null; };
        this.pads.addEventListener('pointerdown', e => {
            if (!this.visible || e.button !== 0) return;
            const pad = e.target.closest('.mt-pad'); if (!pad) return;
            e.preventDefault();
            this.pointers.set(e.pointerId,pad);
            try { this.pads.setPointerCapture(e.pointerId); } catch { /* synthetic input */ }
            this.play(pad);
        });
        this.pads.addEventListener('pointermove', e => {
            if (!this.pointers.has(e.pointerId)) return;
            const pad = padAt(e.clientX,e.clientY);
            if (pad === this.pointers.get(e.pointerId)) return;
            this.pointers.set(e.pointerId,pad);
            if (pad) this.play(pad);
        });
        for (const event of ['pointerup','pointercancel','lostpointercapture']) this.pads.addEventListener(event,e=>this.pointers.delete(e.pointerId));
        this.pads.addEventListener('click',e=>{ if(e.detail === 0){const pad=e.target.closest('.mt-pad');if(pad)this.play(pad);} });
        const help=document.createElement('p'); help.className='mt-help'; help.textContent='Tap or slide your fingers. Make any music you like.';
        root.append(this.banks,this.pads,help); this.root=root; document.body.append(root);
        this.select(this.bank);
    }
    select(bank) {
        const b = INSTRUMENTS.find(i=>i.id===bank); if(!b)return;
        this.silence(); this.bank=bank;
        for(const control of this.banks.children) control.setAttribute('aria-pressed',String(control.dataset.bank===bank));
        this.pads.dataset.bank=bank; this.pads.replaceChildren();
        for(let i=0;i<b.count;i++){
            const p=button('mt-pad',b.name+' '+padName(bank,i),'');
            p.dataset.index=String(i);p.style.setProperty('--pad',COLORS[i]);
            const icon=document.createElement('span');icon.className='mt-symbol';icon.setAttribute('aria-hidden','true');icon.textContent=bank==='drums'?['🥁','🪘','🪇','🎶'][i]:bank==='bells'?'🔔':'♪';
            const label=document.createElement('span');label.className='mt-name';label.textContent=padName(bank,i);
            p.append(icon,label);this.pads.append(p);
        }
    }
    play(pad) {
        if(!this.visible||!this.engine||!this.pads.contains(pad))return;
        const spec=musicSound(this.bank,Number(pad.dataset.index));if(!spec)return;
        clearTimeout(this.flashes.get(pad));pad.classList.add('is-playing');
        this.flashes.set(pad,setTimeout(()=>{pad.classList.remove('is-playing');this.flashes.delete(pad);},180));
        const engine=this.engine, epoch=this.epoch;
        const ctx=engine.unlock();
        if(!ctx)return;
        if(ctx.state==='running') {engine.play(spec);return;}
        // First touch can unlock a suspended browser context asynchronously. Only
        // retain this immediate note, never a backlog or notes from a departed toy.
        if(this.pending)return;
        this.pending=true;
        Promise.resolve(ctx.resume()).then(()=>{
            if(this.engine===engine&&this.epoch===epoch&&this.visible&&ctx.state==='running')engine.play(spec);
        }).catch(()=>{}).finally(()=>{if(this.engine===engine&&this.epoch===epoch)this.pending=false;});
    }
    silence() {
        this.epoch++; this.pending=false;
        for(const id of this.pointers.keys()) {try {if(this.pads?.hasPointerCapture(id))this.pads.releasePointerCapture(id);}catch{/* detached */}}
        this.pointers.clear();
        for(const [p,t] of this.flashes){clearTimeout(t);p.classList.remove('is-playing');}
        this.flashes.clear();this.engine?.stopAll();
    }
    show() {
        if(this.visible)return;
        if(!this.root)this.build();
        this.visible=true;this.root.style.display='flex';
        this.engine=this.makeEngine({getConfig:()=>this.configManager.getAudioConfig(),gestureTarget:null});
        document.addEventListener('visibilitychange',this.onVisibility);window.addEventListener('blur',this.onBlur);
    }
    hide() {
        this.visible=false;this.silence();this.engine?.destroy();this.engine=null;
        document.removeEventListener('visibilitychange',this.onVisibility);window.removeEventListener('blur',this.onBlur);
        if(this.root)this.root.style.display='none';
    }
    destroy(){this.hide();this.root?.remove();this.root=null;}
}
