/** DOM for the atoms toy: one canvas, the Back control, keyboard buttons for the tray and a live region. */
import { ELEMENTS } from './rules.js';
import { NAMES } from './names.js';

export const ATOMS_CSS = `
#atoms-toy{position:fixed;inset:0;z-index:500;overflow:hidden;background:#fdf3ea;
  font-family:'Trebuchet MS','Segoe UI',Arial,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;
  --sat:env(safe-area-inset-top,0px);--sab:env(safe-area-inset-bottom,0px);--sal:env(safe-area-inset-left,0px)}
#atoms-toy canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block}
#atoms-toy .atm-back{position:absolute;top:calc(8px + var(--sat));left:max(12px,var(--sal));min-height:48px;min-width:48px;padding:0 18px;
  font:inherit;font-size:1rem;color:#fff;cursor:pointer;touch-action:manipulation;
  background:rgba(20,28,64,.78);border:1px solid rgba(255,255,255,.35);border-radius:30px;z-index:20}
#atoms-toy .atm-ring{position:absolute;top:calc(8px + var(--sat));right:max(12px,env(safe-area-inset-right,0px));min-height:48px;min-width:48px;padding:0 16px;font:inherit;color:white;background:#514488;border:1px solid #fff8;border-radius:30px;z-index:20;touch-action:manipulation;cursor:pointer}
#atoms-toy .atm-ring[aria-pressed=true]{background:#f8d66f;color:#382d51}
#atoms-toy .atm-ring:focus-visible,#atoms-toy .atm-back:focus-visible{outline:3px solid #ffd54f;outline-offset:2px}
#atoms-toy .atm-tray{position:absolute;padding:0;border:0;border-radius:50%;background:transparent;color:transparent;pointer-events:none;transform:translate(-50%,-50%)}
#atoms-toy .atm-tray:focus-visible{outline:4px solid #5b3fb5;outline-offset:6px}
#atoms-toy .atm-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
#atoms-toy .atm-sab{position:absolute;bottom:0;left:0;width:0;height:var(--sab);visibility:hidden}
`;

export function buildUI(onBack, onPop, onRing) {
  const root = document.createElement('div');
  root.id = 'atoms-toy';
  const style = document.createElement('style');
  style.textContent = ATOMS_CSS;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Balls with hands that hold each other.');
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'atm-back';
  back.setAttribute('aria-label', 'Back to the toy menu');
  back.textContent = '← Back';
  back.style.minHeight = '48px';
  back.addEventListener('click', onBack);
  const ring=document.createElement('button');
  ring.type='button';ring.className='atm-ring';ring.textContent='◯ Bond';
  ring.setAttribute('aria-label','Make a bond or close a ring');ring.setAttribute('aria-pressed','false');
  ring.addEventListener('click',onRing);
  const live = document.createElement('div');
  live.className = 'atm-live';
  live.setAttribute('aria-live', 'polite');
  const sab = document.createElement('div');
  sab.className = 'atm-sab';
  // The balls are drawn on the canvas; these let a keyboard reach them. Pointers pass through.
  const tray = ELEMENTS.map((el, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'atm-tray';
    b.setAttribute('aria-label', NAMES[el].en);
    b.addEventListener('click', () => onPop(i));
    return b;
  });
  root.append(style, canvas, back, ring, ...tray, live, sab);
  return { root, canvas, back, ring, tray, live, sab };
}
