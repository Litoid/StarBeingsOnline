// made by alienGraphs | client/src/input/AttackJoystick.ts

export interface AttackJoystickCallbacks {
  onAimChange: (dx: number, dy: number, active: boolean) => void;
  onQuickTap: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function createCrosshairIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '22');
  svg.setAttribute('height', '22');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', '#fff4f6');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M12 2v4M12 18v4M2 12h4M18 12h4M14.5 9.5l-5 5M14.5 9.5H11m3.5 0V13');
  const c = document.createElementNS(SVG_NS, 'circle');
  c.setAttribute('cx', '12');
  c.setAttribute('cy', '12');
  c.setAttribute('r', '5.5');
  svg.append(c, p);
  return svg;
}

// ===== MULTI-TOUCH RIGHT-SIDE DIRECTIONAL ATTACK JOYSTICK (RANGED & MELEE) =====
export class AttackJoystick {
  readonly element: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private readonly callbacks: AttackJoystickCallbacks;
  private activePointerId: number | null = null;
  private centerX = 0;
  private centerY = 0;
  private maxDistMoved = 0;
  private readonly maxRadius = 28;
  private curDx = 0;
  private curDy = 0;

  constructor(callbacks: AttackJoystickCallbacks) {
    this.callbacks = callbacks;

    this.element = document.createElement('div');
    this.element.id = 'btn-attack-stick';
    this.element.className = 'spark-attack-stick';
    this.element.setAttribute('aria-label', 'Directional Attack Joystick');

    this.knob = document.createElement('div');
    this.knob.className = 'spark-attack-knob';
    this.knob.appendChild(createCrosshairIcon());
    this.element.appendChild(this.knob);

    this.bindEvents();
  }

  getVector(): { dx: number; dy: number; active: boolean } {
    return {
      dx: this.curDx,
      dy: this.curDy,
      active: this.activePointerId !== null && Math.hypot(this.curDx, this.curDy) > 0.22,
    };
  }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.element);
  }

  unmount(): void {
    this.reset();
    this.element.remove();
  }

  private bindEvents(): void {
    this.element.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      if (this.activePointerId !== null) return;
      this.activePointerId = ev.pointerId;
      this.maxDistMoved = 0;
      this.element.setPointerCapture(ev.pointerId);
      const rect = this.element.getBoundingClientRect();
      this.centerX = rect.left + rect.width * 0.5;
      this.centerY = rect.top + rect.height * 0.5;
      this.knob.style.transition = 'none';
      this.element.classList.add('is-active');
      this.updateFromClient(ev.clientX, ev.clientY);
    });

    this.element.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== this.activePointerId) return;
      ev.stopPropagation();
      ev.preventDefault();
      this.updateFromClient(ev.clientX, ev.clientY);
    });

    const release = (ev: PointerEvent): void => {
      if (ev.pointerId !== this.activePointerId) return;
      ev.stopPropagation();
      const wasTap = this.maxDistMoved < 10;
      this.reset();
      if (wasTap) this.callbacks.onQuickTap();
    };
    this.element.addEventListener('pointerup', release);
    this.element.addEventListener('pointercancel', release);
  }

  private updateFromClient(clientX: number, clientY: number): void {
    const rawX = clientX - this.centerX;
    const rawY = clientY - this.centerY;
    const dist = Math.hypot(rawX, rawY);
    if (dist > this.maxDistMoved) this.maxDistMoved = dist;
    const clamped = Math.min(this.maxRadius, dist);
    const nx = dist > 0.01 ? rawX / dist : 0;
    const ny = dist > 0.01 ? rawY / dist : 0;
    const mag = clamped / this.maxRadius;
    this.curDx = nx * mag;
    this.curDy = ny * mag;
    this.knob.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
    this.callbacks.onAimChange(this.curDx, this.curDy, mag > 0.22);
  }

  private reset(): void {
    this.activePointerId = null;
    this.curDx = 0;
    this.curDy = 0;
    this.maxDistMoved = 0;
    this.element.classList.remove('is-active');
    this.knob.style.transition = 'transform 110ms ease-out';
    this.knob.style.transform = 'translate(0px, 0px)';
    this.callbacks.onAimChange(0, 0, false);
  }
}
