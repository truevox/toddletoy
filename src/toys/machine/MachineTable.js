import { MachineWorld, STEP } from './model.js';

const CSS = `
#machine-table{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;gap:6px;padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box;background:#594b40;color:#fff8e9;font-family:Arial,sans-serif;overflow:auto;overscroll-behavior:contain}
#machine-table *{box-sizing:border-box}
#machine-table header,#machine-table .mt-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0}
#machine-table h1{font-size:clamp(1.2rem,4vw,2rem);margin:0 auto 0 0}
#machine-table button{font:inherit;min-width:44px;min-height:44px;padding:5px 10px;border:1px solid #d5c1a5;border-radius:12px;background:#796451;color:white;cursor:pointer;touch-action:manipulation}
#machine-table button[aria-pressed=true]{background:#ffe0a5;color:#503821;font-weight:bold}
#machine-table button:disabled{opacity:.45;cursor:default}
#machine-table button:focus-visible,#machine-table .mt-board:focus-visible{outline:3px solid #ffe4a3;outline-offset:2px}
#machine-table .mt-board{position:relative;flex:1;min-height:150px;overflow:hidden;border:5px solid #bd9a70;border-radius:19px;box-shadow:inset 0 3px 7px #0005;background-color:#ead8b7;background-image:radial-gradient(#a98c6650 1px,transparent 1px);background-size:14px 14px;touch-action:none;user-select:none}
#machine-table canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#machine-table .mt-help{margin:0;text-align:center;font-size:clamp(.76rem,2.3vw,.95rem);flex-shrink:0;min-height:1.25em}
@media(max-height:500px){#machine-table{padding:5px;gap:4px}#machine-table .mt-help{font-size:.72rem}}
`;
const BELT_KINDS = new Set(['pulley','motor','fan']);
const button = (label, text) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', label); b.textContent = text;
    return b;
};
const normalize = a => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
};

export class MachineTable {
    constructor(router) {
        this.router = router;
        this.world = new MachineWorld();
        this.mode = 'move';
        this.root = null;
        this.visible = false;
        this.pointers = new Map();
        this.raf = null;
        this.last = 0;
        this.acc = 0;
        this.cursor = null;
        this.keyboardPartId = null;
        this.pendingBeltId = null;
        this.resize = () => this.layout();
        this.blur = () => this.cancel();
        this.visibility = () => {
            if (document.hidden) { this.cancel(); this.stop(); }
            else if (this.visible) this.wake();
        };
        this.frame = now => {
            this.raf = null;
            if (!this.visible || document.hidden) return;
            this.acc += this.last ? Math.min(.05, (now - this.last) / 1000) : 0;
            this.last = now;
            while (this.acc >= STEP) { this.world.step(STEP); this.acc -= STEP; }
            this.draw();
            this.raf = requestAnimationFrame(this.frame);
        };
    }
    build() {
        const root = document.createElement('section');
        root.id = 'machine-table';
        root.setAttribute('aria-label', 'Machine Table');
        const style = document.createElement('style');
        style.textContent = CSS;
        root.append(style);

        const header = document.createElement('header');
        const title = document.createElement('h1');
        title.textContent = '⚙️ Machine Table';
        const back = button('Back to toy box', '← Back');
        back.onclick = () => this.router.navigate('/');
        const reset = button('Reset machine motion', '↻ Reset');
        reset.onclick = () => { this.cancel(); this.world.reset(); this.keyboardPartId = null; this.pendingBeltId = null; this.status('Machine stopped. Your parts and connections are still here.'); this.draw(); };
        header.append(back, title, reset);
        root.append(header);

        const tools = document.createElement('div');
        tools.className = 'mt-tools';
        tools.setAttribute('role', 'group');
        tools.setAttribute('aria-label', 'Machine parts and tools');
        this.tools = [];
        const choices = [
            ['move','Move parts','↖ Move'],
            ['smallGear','Small gear','⚙ Small'],
            ['largeGear','Large gear','⚙ Large'],
            ['pulley','Pulley','◉ Pulley'],
            ['crank','Hand crank','↻ Crank'],
            ['motor','Motor','▣ Motor'],
            ['fan','Fan','✿ Fan'],
            ['belt','Connect belt','〰 Belt'],
            ['delete','Remove part','✕ Remove']
        ];
        for (const [mode, label, text] of choices) {
            const b = button(label, text);
            b.dataset.mode = mode;
            b.onclick = () => this.select(mode);
            tools.append(b);
            this.tools.push(b);
        }
        this.motorButton = button('Start or stop motor', '▶ Start motor');
        this.motorButton.disabled = true;
        this.motorButton.onclick = () => {
            if (!this.world.motor()) return;
            const running = this.world.toggleMotor();
            this.status(running
                ? 'Motor running! Gears turn opposite ways; an open belt turns both wheels the same way.'
                : 'Motor stopped. Drag the hand crank to turn the machine yourself.');
            this.draw();
        };
        const clear = button('Clear all machine parts', '✕ Clear');
        clear.onclick = () => {
            this.cancel(); this.world.clear(); this.pendingBeltId = null; this.keyboardPartId = null;
            this.status('Fresh workbench. Add a motor, gears, pulleys or a hand crank.');
            this.draw();
        };
        tools.append(this.motorButton, clear);
        root.append(tools);

        const board = document.createElement('div');
        board.className = 'mt-board';
        board.tabIndex = 0;
        board.setAttribute('role', 'group');
        board.setAttribute('aria-label', 'Machine workbench. Arrow keys move the cursor or selected part. Space or Enter uses the selected tool.');
        this.canvas = document.createElement('canvas');
        this.canvas.setAttribute('aria-hidden', 'true');
        board.append(this.canvas);
        this.ctx = this.canvas.getContext('2d');
        this.board = board;
        board.addEventListener('pointerdown', e => this.down(e));
        board.addEventListener('pointermove', e => this.move(e));
        for (const event of ['pointerup','pointercancel','lostpointercapture']) board.addEventListener(event, e => this.up(e.pointerId));
        board.addEventListener('keydown', e => this.key(e));
        board.addEventListener('blur', () => { this.cursor = null; this.draw(); });
        this.help = document.createElement('p');
        this.help.className = 'mt-help';
        this.help.setAttribute('aria-live', 'polite');
        this.help.textContent = 'Add gears and pulleys. Meshing gears turn opposite ways; an open belt turns wheels together.';
        root.append(board, this.help);
        document.body.append(root);
        this.root = root;
        this.select('move');
    }
    status(message) { if (this.help) this.help.textContent = message; }
    select(mode) {
        this.cancel();
        this.mode = mode;
        this.pendingBeltId = null;
        this.keyboardPartId = null;
        for (const b of this.tools) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
        const messages = {
            move: 'Drag parts to move them. Drag the knob on a hand crank to turn it.',
            smallGear: 'Place a small gear near another gear to mesh their teeth.',
            largeGear: 'Place a large gear near another gear to mesh their teeth.',
            pulley: 'Place pulleys, then choose Belt and tap two pulleys to connect them.',
            crank: 'Place a hand crank, then drag its handle to drive connected gears.',
            motor: 'Place one motor. Connect it to gears or pulleys, then start it.',
            fan: 'Place a fan and connect it to a motor or pulley with a belt.',
            belt: 'Tap one pulley, motor or fan, then another to connect an open belt.',
            delete: 'Tap a part to remove it. Its connected gears and belts will disconnect.'
        };
        this.status(messages[mode] || messages.move);
        this.draw();
    }
    pos(e) {
        const r = this.board.getBoundingClientRect();
        return { x: e.clientX - r.left - this.board.clientLeft, y: e.clientY - r.top - this.board.clientTop };
    }
    action(p) {
        if (this.mode === 'belt') {
            const part = this.world.at(p.x, p.y);
            if (!part || !BELT_KINDS.has(part.kind)) {
                this.pendingBeltId = null;
                this.status('Choose a pulley, motor or fan to connect with a belt.');
                return;
            }
            if (this.pendingBeltId === null) {
                this.pendingBeltId = part.id;
                this.status('Now tap a second pulley, motor or fan.');
            } else if (this.world.connectBelt(this.pendingBeltId, part.id)) {
                this.pendingBeltId = null;
                this.status('Belt connected! Both wheels turn in the same direction.');
            } else {
                this.pendingBeltId = part.id;
                this.status('That connection would make a closed loop. Choose a different part.');
            }
            this.draw();
            return;
        }
        if (this.mode === 'delete') {
            const part = this.world.at(p.x, p.y);
            if (part) { this.world.remove(part.id); this.status('Part removed.'); }
            this.draw();
            return;
        }
        if (this.mode === 'move') {
            const part = this.world.at(p.x, p.y);
            if (part) {
                this.keyboardPartId = part.id;
                this.status('Part selected. Use arrow keys to move it; press Space to deselect.');
            }
            this.draw();
            return;
        }
        const part = this.world.add(this.mode, p.x, p.y);
        if (part) {
            this.status(part.kind === 'motor'
                ? 'Motor added. Mesh a gear or connect a pulley/fan with a belt, then start the motor.'
                : part.kind === 'crank'
                    ? 'Hand crank added. Drag its handle to turn connected gears.'
                    : 'Part added. Move gears until their teeth meet, or use Belt to connect pulleys.');
        } else if (this.mode === 'motor') {
            this.status('There is already a motor on this workbench. Move it or remove it first.');
        } else {
            this.status('The workbench is full. Remove a part to make room.');
        }
        this.draw();
    }
    down(e) {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        this.cursor = null;
        const p = this.pos(e);
        if (this.mode === 'belt' || this.mode === 'delete') { this.action(p); return; }
        if (this.mode === 'move') {
            const part = this.world.at(p.x, p.y);
            if (!part) return;
            if (this.world.isCrankHandleHit(part, p.x, p.y)) {
                this.pointers.set(e.pointerId, { part, type: 'crank', previous: Math.atan2(p.y - part.y, p.x - part.x) });
            } else {
                // Preserve the exact grab point so a part does not jump its
                // centre underneath a small finger when grabbed at its edge.
                this.pointers.set(e.pointerId, { part, type: 'move', dx: p.x - part.x, dy: p.y - part.y });
            }
        } else {
            const part = this.world.add(this.mode, p.x, p.y);
            if (!part) { this.action(p); return; }
            this.pointers.set(e.pointerId, { part, type: 'move', dx: 0, dy: 0 });
        }
        this.board.setPointerCapture(e.pointerId);
        this.draw();
    }
    move(e) {
        const drag = this.pointers.get(e.pointerId);
        if (!drag) return;
        e.preventDefault();
        const p = this.pos(e);
        if (drag.type === 'move') this.world.move(drag.part.id, p.x - drag.dx, p.y - drag.dy);
        else {
            const angle = Math.atan2(p.y - drag.part.y, p.x - drag.part.x);
            this.world.turnCrank(drag.part.id, normalize(angle - drag.previous));
            drag.previous = angle;
        }
        this.draw();
    }
    up(id) {
        const drag = this.pointers.get(id);
        if (drag?.type === 'move') this.world.finishMove(drag.part.id);
        this.pointers.delete(id);
        if (this.board?.hasPointerCapture(id)) this.board.releasePointerCapture(id);
        this.draw();
    }
    cancel() { for (const id of [...this.pointers.keys()]) this.up(id); }
    key(e) {
        if (!this.cursor) this.cursor = { x: this.world.width / 2, y: this.world.height / 2 };
        const direction = {
            ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1]
        }[e.key];
        if (direction) {
            e.preventDefault();
            const next = {
                x: Math.max(20, Math.min(this.world.width - 20, this.cursor.x + direction[0] * 16)),
                y: Math.max(20, Math.min(this.world.height - 20, this.cursor.y + direction[1] * 16))
            };
            this.cursor = next;
            if (this.mode === 'move' && this.keyboardPartId) {
                this.world.move(this.keyboardPartId, next.x, next.y);
                this.world.finishMove(this.keyboardPartId);
            }
        } else if (e.key === 'Escape') {
            this.keyboardPartId = null;
            this.status('Part deselected.');
        } else if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            if (this.mode === 'move' && this.keyboardPartId) {
                this.keyboardPartId = null;
                this.status('Part deselected.');
            } else this.action(this.cursor);
        } else return;
        this.draw();
    }
    drawGear(ctx, radius, color, teeth = 12) {
        ctx.beginPath();
        const steps = teeth * 4;
        for (let i = 0; i < steps; i++) {
            const phase = i % 4;
            const r = phase === 0 || phase === 3 ? radius * .82 : radius;
            const a = i / steps * Math.PI * 2;
            const x = Math.cos(a) * r, y = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = color; ctx.fill();
        ctx.strokeStyle = '#503d31'; ctx.lineWidth = 2; ctx.stroke();
    }
    drawBelt(ctx, a, b) {
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        const nx = -dy / d, ny = dx / d;
        const ra = this.world.beltRadius(a.kind), rb = this.world.beltRadius(b.kind);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#6c4c34'; ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(a.x + nx * ra, a.y + ny * ra); ctx.lineTo(b.x + nx * rb, b.y + ny * rb);
        ctx.moveTo(a.x - nx * ra, a.y - ny * ra); ctx.lineTo(b.x - nx * rb, b.y - ny * rb);
        ctx.stroke();
        ctx.strokeStyle = '#e3c28e'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x + nx * ra, a.y + ny * ra); ctx.lineTo(b.x + nx * rb, b.y + ny * rb);
        ctx.moveTo(a.x - nx * ra, a.y - ny * ra); ctx.lineTo(b.x - nx * rb, b.y - ny * rb);
        ctx.stroke();
        ctx.restore();
    }
    drawPart(ctx, p) {
        const gearRadius = this.world.gearRadius(p.kind);
        const beltRadius = this.world.beltRadius(p.kind);
        const radius = Math.max(gearRadius, beltRadius, p.kind === 'fan' ? 20 * this.world.scale : 0);
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.kind === 'motor') {
            ctx.fillStyle = '#456c5b'; ctx.strokeStyle = '#294a3c'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.rect(-radius - 25, -radius * .72, radius + 31, radius * 1.44); ctx.fill(); ctx.stroke();
            ctx.fillStyle = this.world.motorOn ? '#b7f18b' : '#e7c46f';
            ctx.beginPath(); ctx.arc(-radius - 12, 0, 4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff8e9'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.fillText('M', -radius - 12, 3);
        }
        if (p.kind === 'smallGear' || p.kind === 'largeGear' || p.kind === 'motor' || p.kind === 'crank') {
            ctx.save(); ctx.rotate(p.angle);
            this.drawGear(ctx, gearRadius, p.color, p.kind === 'largeGear' ? 18 : 12);
            ctx.strokeStyle = '#fff1d3'; ctx.lineWidth = 3;
            for (let i = 0; i < 4; i++) {
                ctx.rotate(Math.PI / 2);
                ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, gearRadius * .56); ctx.stroke();
            }
            ctx.beginPath(); ctx.arc(0, 0, gearRadius * .24, 0, Math.PI * 2); ctx.fillStyle = '#6b5140'; ctx.fill();
            ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fillStyle = '#f7e6c4'; ctx.fill();
            if (p.kind === 'crank') {
                ctx.strokeStyle = '#704e36'; ctx.lineWidth = 5; ctx.lineCap = 'round';
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(gearRadius + 12, 0); ctx.stroke();
                ctx.beginPath(); ctx.arc(gearRadius + 12, 0, 7, 0, Math.PI * 2); ctx.fillStyle = '#e6b65e'; ctx.fill(); ctx.stroke();
            }
            ctx.restore();
        } else if (p.kind === 'pulley') {
            ctx.save(); ctx.rotate(p.angle);
            ctx.beginPath(); ctx.arc(0, 0, beltRadius, 0, Math.PI * 2); ctx.fillStyle = p.color; ctx.fill(); ctx.strokeStyle = '#624b3b'; ctx.lineWidth = 3; ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, beltRadius * .73, 0, Math.PI * 2); ctx.strokeStyle = '#f3d8a9'; ctx.lineWidth = 3; ctx.stroke();
            ctx.strokeStyle = '#654b3a'; ctx.lineWidth = 4;
            for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 3); ctx.lineTo(0, beltRadius * .65); ctx.stroke(); }
            ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fillStyle = '#6a5140'; ctx.fill();
            ctx.restore();
        } else if (p.kind === 'fan') {
            ctx.save(); ctx.rotate(p.angle);
            for (let i = 0; i < 4; i++) {
                ctx.rotate(Math.PI / 2);
                ctx.fillStyle = p.color; ctx.strokeStyle = '#754d50'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(8, -8, 3, -beltRadius); ctx.quadraticCurveTo(-5, -beltRadius * .72, 0, 0); ctx.fill(); ctx.stroke();
            }
            ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fillStyle = '#e8c18c'; ctx.fill(); ctx.stroke();
            ctx.restore();
            ctx.beginPath(); ctx.arc(0, 0, beltRadius, 0, Math.PI * 2); ctx.strokeStyle = '#8a6d54'; ctx.lineWidth = 3; ctx.stroke();
        }
        if (this.pendingBeltId === p.id) {
            ctx.beginPath(); ctx.arc(0, 0, radius + 8, 0, Math.PI * 2);
            ctx.strokeStyle = '#fff4a8'; ctx.lineWidth = 3; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.restore();
    }
    draw() {
        if (!this.ctx) return;
        const ctx = this.ctx, w = this.world.width, h = this.world.height;
        ctx.clearRect(0, 0, w, h);
        ctx.save();
        ctx.fillStyle = '#ead8b7'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#a98c6638';
        for (let y = 10; y < h; y += 18) for (let x = 10; x < w; x += 18) {
            ctx.beginPath(); ctx.arc(x, y, 1, 0, Math.PI * 2); ctx.fill();
        }
        for (const link of this.world.links) {
            if (link.kind === 'belt') {
                const a = this.world.part(link.a), b = this.world.part(link.b);
                if (a && b) this.drawBelt(ctx, a, b);
            }
        }
        for (const p of this.world.parts) this.drawPart(ctx, p);
        if (this.cursor) {
            ctx.beginPath(); ctx.arc(this.cursor.x, this.cursor.y, 17, 0, Math.PI * 2);
            ctx.strokeStyle = '#594334'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.restore();
        this.motorButton.disabled = !this.world.motor();
        this.motorButton.textContent = this.world.motorOn ? 'Ⅱ Stop motor' : '▶ Start motor';
        this.motorButton.setAttribute('aria-label', this.world.motorOn ? 'Stop motor' : 'Start motor');
    }
    layout() {
        const w = this.board.clientWidth, h = this.board.clientHeight;
        if (!w || !h) return;
        this.cancel();
        this.world.resize(w, h);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
        this.ctx.setTransform(this.canvas.width / w, 0, 0, this.canvas.height / h, 0, 0);
        this.draw();
    }
    wake() {
        if (this.raf === null && this.visible && !document.hidden) {
            this.last = 0; this.acc = 0; this.raf = requestAnimationFrame(this.frame);
        }
    }
    stop() {
        if (this.raf !== null) cancelAnimationFrame(this.raf);
        this.raf = null; this.last = 0; this.acc = 0;
    }
    show() {
        if (!this.root) this.build();
        if (this.visible) return;
        this.visible = true; this.root.style.display = 'flex';
        this.layout();
        this.observer = new ResizeObserver(this.resize); this.observer.observe(this.board);
        window.addEventListener('blur', this.blur);
        document.addEventListener('visibilitychange', this.visibility);
        this.wake();
    }
    hide() {
        if (!this.visible) return;
        this.visible = false; this.cancel(); this.stop(); this.observer?.disconnect();
        window.removeEventListener('blur', this.blur);
        document.removeEventListener('visibilitychange', this.visibility);
        this.world.reset();
        this.root.style.display = 'none';
    }
}
