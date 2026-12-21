import { useEffect, useId, useRef, useState } from 'react';

interface MetricSparklineProps {
  id: string;
  value: number;
  color?: string;
  /** não amostra enquanto os dados iniciais ainda não chegaram (evita picos falsos de 0) */
  ready?: boolean;
}

const MAX_POINTS = 24;
const STORAGE_PREFIX = 'gangstar_metric_hist_';
const SAMPLE_MS = 5000;

const W = 120;
const H = 24;
const PAD = 3;

function loadHistory(id: string): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + id);
    if (raw) {
      const arr = JSON.parse(raw);
      if (
        Array.isArray(arr) &&
        arr.length >= 2 &&
        arr.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        return arr.slice(-MAX_POINTS);
      }
    }
  } catch {
    /* storage indisponível: segue em memória */
  }
  // sem histórico salvo ainda: o gráfico é semeado no primeiro valor real (ready)
  return [];
}

function buildPath(values: number[]): { line: string; area: string; lastX: number; lastY: number } {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = values.length === 1 ? W : (i / (values.length - 1)) * W;
    const y = H - PAD - ((v - min) / span) * (H - PAD * 2);
    return { x, y };
  });
  // curva suave passando pelos pontos (quadráticas nos pontos médios)
  let line = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const cx = pts[i].x;
    const cy = pts[i].y;
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    line += ` Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
  }
  const last = pts[pts.length - 1];
  line += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  const first = pts[0];
  const area = `${line} L ${last.x.toFixed(2)} ${H} L ${first.x.toFixed(2)} ${H} Z`;
  return { line, area, lastX: last.x, lastY: last.y };
}

export default function MetricSparkline({ id, value, color = '#4a9fe0', ready = true }: MetricSparklineProps) {
  const gradId = useId();
  const [values, setValues] = useState<number[]>(() => loadHistory(id));
  const valueRef = useRef(value);
  valueRef.current = value;
  const readyRef = useRef(ready);
  readyRef.current = ready;

  // amostra periódica (mesmo eixo de tempo para todos os cards)
  useEffect(() => {
    const tick = () => {
      if (!readyRef.current) return;
      setValues((prev) => {
        const next = [...prev, valueRef.current].slice(-MAX_POINTS);
        try {
          localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(next));
        } catch {
          /* ignora quota/priv mode */
        }
        return next;
      });
    };
    const timer = setInterval(tick, SAMPLE_MS);
    return () => clearInterval(timer);
  }, [id]);

  // mudança real de valor entra na hora no gráfico (ex.: refresh manual)
  useEffect(() => {
    if (!ready) return;
    setValues((prev) => {
      if (prev.length === 0) {
        const seeded = Array.from({ length: 8 }, () => value);
        try {
          localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(seeded));
        } catch {
          /* ignora */
        }
        return seeded;
      }
      if (prev[prev.length - 1] === value) return prev;
      const next = [...prev, value].slice(-MAX_POINTS);
      try {
        localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(next));
      } catch {
        /* ignora */
      }
      return next;
    });
  }, [id, value, ready]);

  const series = values.length >= 2 ? values : [value, value];
  const { line, area, lastX, lastY } = buildPath(series);

  return (
    <div className="relative h-6 flex-1 min-w-[48px]" aria-hidden="true">
      <svg
        className="w-full h-full"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradId})`} />
        <path
          d={line}
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="absolute size-[5px] rounded-full -translate-x-1/2 -translate-y-1/2"
        style={{
          left: `${(lastX / W) * 100}%`,
          top: `${(lastY / H) * 100}%`,
          background: color,
        }}
      />
    </div>
  );
}
