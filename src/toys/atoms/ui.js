/** DOM for the atoms toy: one canvas, the Back control and a live region. */
export const ATOMS_CSS = `
#atoms-toy{position:fixed;inset:0;z-index:500;overflow:hidden;background:#fdf3ea;
  font-family:'Trebuchet MS','Segoe UI',Arial,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;
  --sat:env(safe-area-inset-top,0px);--sab:env(safe-area-inset-bottom,0px);--sal:env(safe-area-inset-left,0px)}
#atoms-toy canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block}
#atoms-toy .atm-back{position:absolute;top:calc(8px + var(--sat));left:max(12px,var(--sal));min-height:48px;min-width:48px;padding:0 18px;
  font:inherit;font-size:1rem;color:#fff;cursor:pointer;touch-action:manipulation;
  background:rgba(20,28,64,.78);border:1px solid rgba(255,255,255,.35);border-radius:30px;z-index:20}
#atoms-toy .atm-back:focus-visible{outline:3px solid #ffd54f;outline-offset:2px}
#atoms-toy .atm-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
#atoms-toy .atm-sab{position:absolute;bottom:0;left:0;width:0;height:var(--sab);visibility:hidden}
`;

export function buildUI(onBack) {
  const root = document.createElement('div');
  root.id = 'atoms-toy';
  const style = document.createElement('style');
  style.textContent = ATOMS_CSS;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Balls with hands. Drag them from the bottom and put them together.');
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'atm-back';
  back.setAttribute('aria-label', 'Back to the toy menu');
  back.textContent = '← Back';
  back.style.minHeight = '48px';
  back.addEventListener('click', onBack);
  const live = document.createElement('div');
  live.className = 'atm-live';
  live.setAttribute('aria-live', 'polite');
  const sab = document.createElement('div');
  sab.className = 'atm-sab';
  root.append(style, canvas, back, live, sab);
  return { root, canvas, back, live, sab };
}
