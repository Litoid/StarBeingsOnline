// made by alienGraphs | client/src/input/VirtualJoystick.ts

export interface VirtualJoystickCallbacks {
  onSprintChange?: (sprinting: boolean) => void;
  onDrift?: (dirX: number, dirY: number) => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function buildDpadRingSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 94 94');
  svg.setAttribute('width', '94');
  svg.setAttribute('height', '94');
  svg.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0.78;';
  const dirs = [
    'M47 10 L42 18 L52 18 Z',
    'M47 84 L42 76 L52 76 Z',
    'M10 47 L18 42 L18 52 Z',
    'M84 47 L76 42 L76 52 Z',
  ];
  for (let i = 0; i < dirs.length; i++) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', dirs[i]!);
    p.setAttribute('fill', '#e8f7ff');
    svg.appendChild(p);
  }
  return svg;
}

// ===== FLOATING SPAWN-ON-TOUCH VIRTUAL D-PAD (ADAPTS TO FINGER + SPRINT/DRIFT) =====
export class VirtualJoystick {
  readonly element: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private readonly onChange: (dx: number, dy: number) => void;
  private readonly callbacks: VirtualJoystickCallbacks;
  private activePointerId: number | null = null;
  private centerX = 0;
  private centerY = 0;
  private readonly maxRadius = 38;
  private readonly followMargin = 14;
  private lastTapAtMs = 0;
  private sprinting = false;
  private prevNx = 0;
  private prevNy = 0;
  private driftUntilMs = 0;
  private lastDriftAtMs = 0;

  constructor(onChange: (dx: number, dy: number) => void, callbacks: VirtualJoystickCallbacks = {}) {
    this.onChange = onChange;
    this.callbacks = callbacks;

    this.element = document.createElement('div');
    this.element.className = 'spark-joystick';
    this.element.setAttribute('aria-hidden', 'true');
    Object.assign(this.element.style, {
      position: 'fixed',
      left: '0px',
      top: '0px',
      width: '94px',
      height: '94px',
      transform: 'translate(-50%, -50%)',
      borderRadius: '50%',
      background: 'radial-gradient(circle, rgba(255, 255, 255, 0.14) 0%, rgba(16, 26, 52, 0.44) 100%)',
      border: '2px solid rgba(255, 255, 255, 0.58)',
      boxShadow: '0 4px 18px rgba(0, 0, 0, 0.36)',
      touchAction: 'none',
      zIndex: '28',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      userSelect: 'none',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 120ms ease',
    });

    this.element.appendChild(buildDpadRingSvg());

    this.knob = document.createElement('div');
    Object.assign(this.knob.style, {
      width: '42px',
      height: '42px',
      borderRadius: '50%',
      background: 'radial-gradient(circle at 35% 30%, #ffffff 0%, #98dcff 52%, #3a82c4 100%)',
      border: '2px solid rgba(255, 255, 255, 0.88)',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.42)',
      transition: 'transform 100ms ease-out',
      pointerEvents: 'none',
    });
    this.element.appendChild(this.knob);
  }

  isSprinting(): boolean { return this.sprinting; }
  isDrifting(nowMs = performance.now()): boolean { return nowMs < this.driftUntilMs; }
  isTrackingPointer(pointerId: number): boolean { return this.activePointerId === pointerId; }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.element);
  }

  unmount(): void {
    this.reset();
    this.element.remove();
  }

  // ===== PROGRAMMATIC FLOATING LIFECYCLE (SPAWN AT TOUCH, FOLLOW FINGER, HIDE ON LIFT) =====
  beginFloating(pointerId: number, clientX: number, clientY: number): void {
    if (this.activePointerId !== null && this.activePointerId !== pointerId) return;
    const now = performance.now();
    if (now - this.lastTapAtMs <= 320) {
      this.sprinting = true;
      this.element.classList.add('spark-joystick-sprint');
      this.callbacks.onSprintChange?.(true);
      this.lastTapAtMs = 0;
    } else {
      this.lastTapAtMs = now;
    }

    this.activePointerId = pointerId;
    const vw = window.innerWidth || 844;
    const vh = window.innerHeight || 390;
    const pad = 52;
    this.centerX = Math.max(pad, Math.min(vw * 0.52, clientX));
    this.centerY = Math.max(pad, Math.min(vh - pad, clientY));
    this.positionRing();
    this.knob.style.transition = 'none';
    this.knob.style.transform = 'translate(0px, 0px)';
    this.element.style.opacity = '1';
    this.updateFromClient(clientX, clientY);
  }

  moveFloating(pointerId: number, clientX: number, clientY: number): void {
    if (pointerId !== this.activePointerId) return;
    this.updateFromClient(clientX, clientY);
  }

  endFloating(pointerId: number): void {
    if (pointerId !== this.activePointerId) return;
    this.reset();
  }

  private positionRing(): void {
    this.element.style.left = `${Math.round(this.centerX)}px`;
    this.element.style.top = `${Math.round(this.centerY)}px`;
  }

  private updateFromClient(clientX: number, clientY: number): void {
    let rawX = clientX - this.centerX;
    let rawY = clientY - this.centerY;
    let dist = Math.hypot(rawX, rawY);
    const nx = dist > 0.01 ? rawX / dist : 0;
    const ny = dist > 0.01 ? rawY / dist : 0;

    // Softly follow/adapt base anchor when thumb drags past outer ring
    const followLimit = this.maxRadius + this.followMargin;
    if (dist > followLimit) {
      const pull = dist - followLimit;
      const vw = window.innerWidth || 844;
      const vh = window.innerHeight || 390;
      const pad = 48;
      this.centerX = Math.max(pad, Math.min(vw * 0.52, this.centerX + nx * pull));
      this.centerY = Math.max(pad, Math.min(vh - pad, this.centerY + ny * pull));
      this.positionRing();
      rawX = clientX - this.centerX;
      rawY = clientY - this.centerY;
      dist = Math.hypot(rawX, rawY);
    }

    const clamped = Math.min(this.maxRadius, dist);
    const mag = clamped / this.maxRadius;
    this.knob.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;

    const now = performance.now();
    if (mag >= 0.55 && Math.hypot(this.prevNx, this.prevNy) >= 0.55) {
      const dot = nx * this.prevNx + ny * this.prevNy;
      if (dot <= -0.76 && now - this.lastDriftAtMs >= 380) {
        this.driftUntilMs = now + 220;
        this.lastDriftAtMs = now;
        this.callbacks.onDrift?.(-this.prevNx, -this.prevNy);
      }
    }
    if (mag >= 0.55) {
      this.prevNx = nx;
      this.prevNy = ny;
    }
    this.onChange(nx * mag, ny * mag);
  }

  private reset(): void {
    this.activePointerId = null;
    if (this.sprinting) {
      this.sprinting = false;
      this.element.classList.remove('spark-joystick-sprint');
      this.callbacks.onSprintChange?.(false);
    }
    this.prevNx = 0;
    this.prevNy = 0;
    this.driftUntilMs = 0;
    this.knob.style.transition = 'transform 100ms ease-out';
    this.knob.style.transform = 'translate(0px, 0px)';
    this.element.style.opacity = '0';
    this.onChange(0, 0);
  }
}
