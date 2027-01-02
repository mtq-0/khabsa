import { FrameResizeObserver } from '../../lib/compat.ts';
/**
 * The drawing board of خربط الرسمة. It reuses the draw & guess tools (brushes, colours, sizes, eraser, undo / redo,
 * clear, big board) but nothing is streamed while drawing: the strokes stay on the device and are sent once,
 * when the step ends (autosaved quietly in between). Mouse, pen and touch use the same pointer events.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { DrawSegment } from '../../../shared/protocol.ts';
import { cx, toast } from '../../components/ui.tsx';
import { BoardPainter, isShape, paint } from '../drawPaint.ts';
import { DrawToolbar, strokeFields, useCustomColor, useDrawStyle, type DrawStyle } from '../DrawTools.tsx';
import { BoardFrame, BigToggle, useBigBoard } from '../BigBoard.tsx';

/** the same limits the server enforces (src/server/games/party/drawingChaos.ts) */
export const MAX_SEGS = 300;
export const MAX_NUMBERS = 7000;
const MAX_POINTS_PER_SEG = 800;

export const totalNumbers = (segs: DrawSegment[]) => segs.reduce((n, s) => n + s.p.length, 0);

/** keeps a long stroke within the per-stroke limit, always keeping the first and last point */
function thin(p: number[]): number[] {
  if (p.length <= MAX_POINTS_PER_SEG) return p;
  const pts = p.length / 2;
  const keep = MAX_POINTS_PER_SEG / 2;
  const out: number[] = [];
  for (let i = 0; i < keep; i++) {
    const j = Math.round((i * (pts - 1)) / (keep - 1));
    out.push(p[j * 2], p[j * 2 + 1]);
  }
  return out;
}

/** a finished drawing, painted on a white 4:3 board */
export function DrawingView({ segs, className, label }: { segs: DrawSegment[]; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const painter = useRef(new BoardPainter()).current;
  useEffect(() => {
    const c = ref.current!;
    const w = wrap.current!;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.max(1, Math.round(w.clientWidth * dpr));
      c.height = Math.max(1, Math.round(w.clientWidth * 0.75 * dpr));
      c.style.height = `${w.clientWidth * 0.75}px`;
      painter.repaint(c.getContext('2d', { willReadFrequently: true })!, segs);
    };
    const ro = new FrameResizeObserver(draw);
    ro.observe(w);
    draw();
    return () => ro.disconnect();
  }, [segs, painter]);
  return (
    <div ref={wrap} className={cx('relative w-full overflow-hidden rounded-2xl bg-[#fff] shadow-inner', className)}>
      <canvas ref={ref} className="block w-full" role="img" aria-label={label ?? 'رسمة'} />
      {segs.length === 0 && <p className="absolute inset-0 grid place-items-center text-sm font-semibold text-paper-muted">(رسمة فاضية)</p>}
    </div>
  );
}

export function ChaosBoard({ initial, onChange, locked, footer }: { initial: DrawSegment[]; onChange: (segs: DrawSegment[]) => void; locked: boolean; /** shown under the tools, also on the big board (the send button must never be hidden) */ footer?: ReactNode }) {
  const segsRef = useRef<DrawSegment[]>(initial);
  const redoRef = useRef<DrawSegment[]>([]);
  const [, bump] = useState(0);
  const [style, update] = useDrawStyle();
  const pickColor = useCustomColor(style, update);
  const [big, setBig] = useBigBoard('draw');
  const apply = useCallback(
    (next: DrawSegment[]) => {
      segsRef.current = next;
      bump((n) => n + 1);
      onChange(next);
    },
    [onChange],
  );
  const nextId = () => segsRef.current.reduce((m, s) => Math.max(m, s.s), 0) + 1;
  const commit = (seg: DrawSegment): boolean => {
    if (segsRef.current.length >= MAX_SEGS || totalNumbers(segsRef.current) + seg.p.length > MAX_NUMBERS) {
      toast.error('الرسمة امتلت! امسح شي أو ابعتها هيك.');
      return false;
    }
    redoRef.current = [];
    apply([...segsRef.current, seg]);
    return true;
  };
  const undo = () => {
    const last = segsRef.current.at(-1);
    if (!last) return;
    redoRef.current.push(last);
    apply(segsRef.current.slice(0, -1));
  };
  const redo = () => {
    const seg = redoRef.current.pop();
    if (seg) apply([...segsRef.current, seg]);
  };
  const clear = () => {
    redoRef.current = [];
    apply([]);
  };

  const toolbar = <DrawToolbar style={style} update={update} onUndo={undo} onRedo={redo} onClear={clear} big={big} onBig={() => setBig(true)} wide={big} />;
  const canvas = <Surface segsRef={segsRef} version={segsRef.current} style={style} locked={locked} commit={commit} nextId={nextId} onPick={(rgb) => pickColor(rgb)} />;
  return (
    <div data-testid="chaos-board">
      {big && (
        <BoardFrame
          big
          onClose={() => setBig(false)}
          header={<p className="font-display text-xl">ارسم</p>}
          side={
            <div className="space-y-3">
              {toolbar}
              {footer}
            </div>
          }
        >
          {canvas}
        </BoardFrame>
      )}
      {!big && (
        <>
          <div className="relative mx-auto" style={{ maxWidth: 'max(320px, calc((100dvh - 380px) * 4 / 3))' }}>
            {canvas}
            <BigToggle big={false} onToggle={() => setBig(true)} className="absolute bottom-2 left-2 opacity-90" />
          </div>
          <div className="mx-auto mt-3 max-w-3xl">{toolbar}</div>
          {footer}
        </>
      )}
    </div>
  );
}

function Surface({ segsRef, version, style, locked, commit, nextId, onPick }: { segsRef: { current: DrawSegment[] }; version: DrawSegment[]; style: DrawStyle; locked: boolean; commit: (s: DrawSegment) => boolean; nextId: () => number; onPick: (rgb: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const painter = useRef(new BoardPainter()).current;
  const styleRef = useRef(style);
  styleRef.current = style;
  const stroke = useRef<{ pts: number[]; last: [number, number] } | null>(null);
  const shape = useRef<{ start: [number, number]; cur: [number, number] } | null>(null);

  const repaint = useCallback(() => {
    const c = canvasRef.current;
    if (c) painter.repaint(c.getContext('2d', { willReadFrequently: true })!, segsRef.current);
  }, [painter, segsRef]);

  // every change of the strokes (draw, undo, redo, clear) repaints the board
  useEffect(() => repaint(), [version, repaint]);

  useEffect(() => {
    const c = canvasRef.current!;
    const pv = previewRef.current!;
    const wrap = wrapRef.current!;
    const ro = new FrameResizeObserver(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = pv.width = Math.max(1, Math.round(wrap.clientWidth * dpr));
      c.height = pv.height = Math.max(1, Math.round(wrap.clientWidth * 0.75 * dpr));
      c.style.height = pv.style.height = `${wrap.clientWidth * 0.75}px`;
      repaint();
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [repaint]);

  const toPoint = (e: React.PointerEvent): [number, number] => {
    const r = canvasRef.current!.getBoundingClientRect();
    return [Math.max(0, Math.min(1000, Math.round(((e.clientX - r.left) / r.width) * 1000))), Math.max(0, Math.min(1000, Math.round(((e.clientY - r.top) / r.height) * 1000)))];
  };
  const clearPreview = () => previewRef.current?.getContext('2d')?.clearRect(0, 0, previewRef.current.width, previewRef.current.height);
  const drawPreview = (seg: DrawSegment) => {
    const pv = previewRef.current!;
    const g = pv.getContext('2d')!;
    g.clearRect(0, 0, pv.width, pv.height);
    paint(g, seg, pv.width, pv.height);
  };

  const onDown = (e: React.PointerEvent) => {
    if (locked) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const pt = toPoint(e);
    const st = styleRef.current;
    const c = canvasRef.current!;
    if (st.tool === 'pick') {
      const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(Math.min(c.width - 1, Math.round((pt[0] / 1000) * c.width)), Math.min(c.height - 1, Math.round((pt[1] / 1000) * c.height)), 1, 1).data;
      const a = d[3] / 255;
      const mix = (v: number) => Math.round(v * a + 255 * (1 - a));
      onPick((mix(d[0]) << 16) | (mix(d[1]) << 8) | mix(d[2]));
      return;
    }
    if (st.tool === 'fill') {
      const f = strokeFields(st);
      commit({ s: nextId(), c: f.c, w: f.w, t: 'fill', p: [pt[0], pt[1]], ...(f.k !== undefined ? { k: f.k } : {}), ...(f.m ? { m: 1 as const } : {}) });
      return;
    }
    if (isShape(st.tool === 'pen' || st.tool === 'eraser' ? undefined : st.tool)) {
      shape.current = { start: pt, cur: pt };
      return;
    }
    stroke.current = { pts: [pt[0], pt[1]], last: pt };
    drawPreview({ s: 0, p: [pt[0], pt[1], pt[0], pt[1]], ...strokeFields(st) });
  };
  const shapeSeg = (sh: { start: [number, number]; cur: [number, number] }): DrawSegment => {
    const st = styleRef.current;
    const f = strokeFields(st);
    return { s: nextId(), c: f.c, w: f.w, ...(f.k !== undefined ? { k: f.k } : {}), ...(f.o !== undefined ? { o: f.o } : {}), ...(f.m ? { m: 1 as const } : {}), t: st.tool as NonNullable<DrawSegment['t']>, p: [...sh.start, ...sh.cur], ...(st.filled && st.tool !== 'line' && st.tool !== 'arrow' ? { f: 1 as const } : {}) };
  };
  const onMove = (e: React.PointerEvent) => {
    if (locked) return;
    const sh = shape.current;
    if (sh) {
      sh.cur = toPoint(e);
      drawPreview(shapeSeg(sh));
      return;
    }
    const s = stroke.current;
    if (!s) return;
    const pt = toPoint(e);
    if (Math.abs(pt[0] - s.last[0]) + Math.abs(pt[1] - s.last[1]) < 3) return;
    s.pts.push(pt[0], pt[1]);
    s.last = pt;
    drawPreview({ s: 0, p: s.pts.length >= 4 ? s.pts : [...s.pts, ...s.pts], ...strokeFields(styleRef.current) });
  };
  const onUp = () => {
    const sh = shape.current;
    if (sh) {
      shape.current = null;
      clearPreview();
      if (Math.abs(sh.cur[0] - sh.start[0]) + Math.abs(sh.cur[1] - sh.start[1]) >= 12) commit(shapeSeg(sh));
      return;
    }
    const s = stroke.current;
    if (!s) return;
    stroke.current = null;
    clearPreview();
    const p = s.pts.length >= 4 ? thin(s.pts) : [s.pts[0], s.pts[1], s.pts[0], s.pts[1]];
    commit({ s: nextId(), p, ...strokeFields(styleRef.current) });
  };

  return (
    <div ref={wrapRef} className="relative w-full overflow-hidden rounded-2xl bg-[#fff] shadow-inner">
      <canvas
        ref={canvasRef}
        className={cx('block w-full touch-none', locked ? 'cursor-default' : 'cursor-crosshair')}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        aria-label="لوحة الرسم"
        data-testid="chaos-canvas"
      />
      <canvas ref={previewRef} className="pointer-events-none absolute inset-0 block w-full" aria-hidden />
    </div>
  );
}
