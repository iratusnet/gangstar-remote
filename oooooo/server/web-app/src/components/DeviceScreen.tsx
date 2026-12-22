import { useEffect, useRef, useState, useCallback } from 'react';
import { getApiBaseUrl } from '@/services/api';
import type { ScreenDimensions } from '@/types';

interface DeviceScreenProps {
  deviceId: string;
  onCommand: (command: any) => void;
  isBlackScreenActive: boolean;
  onConnectionStatusChange?: (status: 'online' | 'offline' | 'stale') => void;
  /** Método/engine de captura atual para exibir badge discreto no viewer */
  captureMethod?: 'standard' | 'silent';
  killerFrameOnPointerMove?: boolean;
  onRequestFrame?: () => void;
  victimTouchMirror?: boolean;
  onToggleVictimTouchMirror?: () => void;
  /** Esconde HUD (botão TOQUES, FPS/ms e badge de captura) — usado no preview em miniatura do overview */
  hideHud?: boolean;
  /** Encaixa o mockup (contain, centralizado) dentro de um quadro padrão — preview miniatura */
  miniFit?: boolean;
}

const DEFAULT_DIMENSIONS: ScreenDimensions = { width: 360, height: 780, scale: 1 };

function detectFrameMime(buffer: ArrayBuffer): string {
  const b = new Uint8Array(buffer, 0, 4);
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b.length >= 4 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return 'image/webp';
  return 'image/jpeg';
}

interface TouchVisual {
  id: string;
  x: number;
  y: number;
  endX?: number;
  endY?: number;
  type: 'click' | 'long_press' | 'swipe';
  source?: 'operator' | 'victim';
  timestamp: number;
}

export default function DeviceScreen({ deviceId, onCommand, isBlackScreenActive, onConnectionStatusChange, captureMethod = 'standard', killerFrameOnPointerMove = false, onRequestFrame, victimTouchMirror = false, onToggleVictimTouchMirror, hideHud = false, miniFit = false }: DeviceScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const phoneFrameRef = useRef<HTMLDivElement>(null);
  // Quadro padrão da miniatura: MESMO tamanho para qualquer aparelho, com ou sem frame.
  const MINI_FRAME_W = 250;
  const MINI_FRAME_H = 537;
  const [dimensions, setDimensions] = useState<ScreenDimensions>(() =>
    miniFit ? { width: MINI_FRAME_W, height: MINI_FRAME_H, scale: 1 } : DEFAULT_DIMENSIONS
  );
  const dimensionsRef = useRef<ScreenDimensions>(dimensions);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnectTimeout, setIsConnectTimeout] = useState(false);
  const [streamStatus, setStreamStatus] = useState<'connecting' | 'online' | 'offline'>('connecting');
  const [isDeviceOffline, setIsDeviceOffline] = useState(false);

  // After 8s without a frame, stop showing infinite spinner
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!hasReceivedFrameRef.current) {
        setIsConnectTimeout(true);
      }
    }, 8000);
    return () => window.clearTimeout(t);
  }, [deviceId]);

  // Visualizador de Toques na Tela
  const [touchVisuals, setTouchVisuals] = useState<TouchVisual[]>([]);
  const [showTouchVisualizer, setShowTouchVisualizer] = useState(true);

  const addTouchVisual = useCallback((touch: Omit<TouchVisual, 'id' | 'timestamp'>) => {
    const id = Math.random().toString(36).substring(2, 9);
    const item: TouchVisual = { ...touch, id, timestamp: Date.now() };
    setTouchVisuals((prev) => [...prev.slice(-12), item]);
    setTimeout(() => {
      setTouchVisuals((prev) => prev.filter((t) => t.id !== id));
    }, 2500);
  }, []);
  const wsRef = useRef<WebSocket | null>(null);
  // Gestos vão direto pelo WS já aberto (1 salto a menos: sem HTTP POST +
  // repasse do servidor). Se o socket não estiver aberto, cai no onCommand.
  const sendGesture = useCallback((command: any) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try { ws.send(JSON.stringify(command)); return; } catch { /* cai pro HTTP */ }
    }
    onCommand(command);
  }, [onCommand]);
  const reconnectRef = useRef<number | null>(null);
  const staleCheckRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef<number>(0);

  // Hot-path refs — no React re-render per frame
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const lastFrameTsRef = useRef<number | null>(null);
  const isDeviceOfflineRef = useRef(false);
  const hasReceivedFrameRef = useRef(false);
  const frameSizeRef = useRef<{ w: number; h: number } | null>(null);
  const renderTokenRef = useRef(0);
  const captureMethodRef = useRef(captureMethod);
  const pendingFrameRef = useRef<ArrayBuffer | null>(null);
  const isDecodingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const fpsCalcWindowRef = useRef({ count: 0, start: Date.now() });
  const lastKillerFrameReqRef = useRef(0);
  const lastFrameDeltaRef = useRef<number | null>(null);
  const fpsLabelRef = useRef<HTMLSpanElement>(null);

  // Estados para gestos
  const touchStartRef = useRef<{ x: number; y: number; clientX: number; clientY: number; time: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const isLongPressedRef = useRef(false);

  useEffect(() => {
    captureMethodRef.current = captureMethod;
  }, [captureMethod]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const win = fpsCalcWindowRef.current;
      const elapsed = Date.now() - win.start;
      const fps = elapsed > 0 ? (win.count * 1000) / elapsed : 0;
      win.count = 0;
      win.start = Date.now();

      // ms REAL: intervalo entre os dois últimos frames decodificados
      // (antes era um número fabricado 16 + sin(t)*5 + random — não era ping nenhum).
      const frameMs = lastFrameDeltaRef.current;
      if (fpsLabelRef.current) {
        fpsLabelRef.current.textContent =
          `${fps.toFixed(0)} FPS · ${frameMs != null ? frameMs.toFixed(0) + 'ms' : '—ms'}`;
      }
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const getCanvasContext = useCallback((canvas: HTMLCanvasElement) => {
    if (!ctxRef.current) {
      ctxRef.current = canvas.getContext('2d', {
        alpha: false,
        desynchronized: true,
      });
    }
    return ctxRef.current;
  }, []);

  const updateLayoutIfNeeded = useCallback((imgW: number, imgH: number) => {
    const prev = frameSizeRef.current;
    if (prev && prev.w === imgW && prev.h === imgH) {
      return;
    }
    frameSizeRef.current = { w: imgW, h: imgH };

    if (miniFit) {
      // Quadro padrão fixo: não redimensiona por aparelho.
      return;
    }

    const containerWidth = containerRef.current?.parentElement?.clientWidth || containerRef.current?.clientWidth || 550;
    const containerHeight = containerRef.current?.parentElement?.clientHeight || containerRef.current?.clientHeight || 800;
    const aspectRatio = imgH / imgW;

    const maxAvailableHeight = Math.max(400, containerHeight - 20);
    const maxWidth = Math.max(550, containerWidth - 20);
    let width: number = Math.min(containerWidth, maxWidth);
    let height: number = width * aspectRatio;
    if (height > maxAvailableHeight && maxAvailableHeight > 200) {
      height = maxAvailableHeight;
      width = height / aspectRatio;
    }

    const next: ScreenDimensions = { width, height, scale: width / imgW };
    dimensionsRef.current = next;
    setDimensions(next);

    const canvas = canvasRef.current;
    if (canvas) {
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    if (phoneFrameRef.current) {
      phoneFrameRef.current.style.width = `${width + 24}px`;
      phoneFrameRef.current.style.height = `${height + 24}px`;
    }
  }, []);

  const processNextFrame = useCallback(() => {
    const frame = pendingFrameRef.current;
    if (!frame) {
      isDecodingRef.current = false;
      return;
    }
    pendingFrameRef.current = null;
    isDecodingRef.current = true;

    const canvas = canvasRef.current;
    if (!canvas) {
      isDecodingRef.current = false;
      return;
    }
    const ctx = getCanvasContext(canvas);
    if (!ctx) {
      isDecodingRef.current = false;
      return;
    }

    const mimeType = detectFrameMime(frame);
    const blob = new Blob([frame], { type: mimeType });
    const token = ++renderTokenRef.current;

    createImageBitmap(blob)
      .then((bitmap) => {
        if (token === renderTokenRef.current && canvasRef.current) {
          if (miniFit) {
            // Quadro padrão fixo (2x): desenha o frame do aparelho com contain + letterbox
            const CW = MINI_FRAME_W * 2;
            const CH = MINI_FRAME_H * 2;
            if (canvas.width !== CW || canvas.height !== CH) {
              canvas.width = CW;
              canvas.height = CH;
            }
            updateLayoutIfNeeded(bitmap.width, bitmap.height);
            ctx.fillStyle = '#020617';
            ctx.fillRect(0, 0, CW, CH);
            // Cover: preenche 100% do quadro padrão sem barras (crop central mínimo)
            const fit = Math.max(CW / bitmap.width, CH / bitmap.height);
            const dw = bitmap.width * fit;
            const dh = bitmap.height * fit;
            ctx.drawImage(bitmap, (CW - dw) / 2, (CH - dh) / 2, dw, dh);
          } else {
            if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
              canvas.width = bitmap.width;
              canvas.height = bitmap.height;
              updateLayoutIfNeeded(bitmap.width, bitmap.height);
            }

            ctx.drawImage(bitmap, 0, 0);
          }

          const now = Date.now();
          if (lastFrameTsRef.current != null) {
            lastFrameDeltaRef.current = now - lastFrameTsRef.current;
          }
          fpsCalcWindowRef.current.count += 1;
          lastFrameTsRef.current = now;

          if (!hasReceivedFrameRef.current) {
            hasReceivedFrameRef.current = true;
            setIsLoading(false);
          }

          if (isDeviceOfflineRef.current) {
            isDeviceOfflineRef.current = false;
            setIsDeviceOffline(false);
            onConnectionStatusChange?.('online');
          }
        }
        bitmap.close();
      })
      .catch(() => {
        // Frame corrupto ou decode falhou — descarta silenciosamente
      })
      .finally(() => {
        isDecodingRef.current = false;
        if (pendingFrameRef.current) {
          rafRef.current = requestAnimationFrame(processNextFrame);
        }
      });
  }, [getCanvasContext, updateLayoutIfNeeded, onConnectionStatusChange]);

  const drawFrame = useCallback((buffer: ArrayBuffer) => {
    pendingFrameRef.current = buffer;
    if (!isDecodingRef.current) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(processNextFrame);
    }
  }, [processNextFrame]);

  // Transmissão via WebSocket
  useEffect(() => {
    if (!deviceId) return;
    let cancelled = false;

    const wsProtocol = getApiBaseUrl().startsWith('https') ? 'wss' : 'ws';
    const wsBase = getApiBaseUrl().replace(/^https?/, wsProtocol);

    const connect = () => {
      if (cancelled) return;
      const token = localStorage.getItem('admin_token') || localStorage.getItem('token') || '';
      if (!token) {
        setStreamStatus('offline');
        return;
      }

      setStreamStatus('connecting');
      const ws = new WebSocket(`${wsBase}/ws/dashboard/${deviceId}?token=${token}`);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        reconnectAttemptsRef.current = 0;
        setStreamStatus('online');
        isDeviceOfflineRef.current = false;
        setIsDeviceOffline(false);
        onConnectionStatusChange?.('online');
        onRequestFrame?.();
        try {
          onCommand?.({ action: 'PING' });
        } catch (e) {}
      };

      ws.onmessage = (event) => {
        if (cancelled) return;

        // Limpa estado offline imediatamente se qualquer dado for recebido
        if (isDeviceOfflineRef.current) {
          isDeviceOfflineRef.current = false;
          setIsDeviceOffline(false);
          onConnectionStatusChange?.('online');
        }

        if (event.data instanceof ArrayBuffer && event.data.byteLength === 0) {
          return;
        }

        // Eventos JSON (texto) pelo mesmo WS dos frames — ex.: VICTIM_TOUCH
        if (typeof event.data === 'string') {
          try {
            const msg = JSON.parse(event.data);
            if (msg && msg.type === 'VICTIM_TOUCH') {
              const tx = Number(msg.x);
              const ty = Number(msg.y);
              if (Number.isFinite(tx) && Number.isFinite(ty)) {
                const touchType = msg.touchType === 'long_press' ? 'long_press'
                  : msg.touchType === 'swipe' ? 'swipe' : 'click';
                const hasEnd = msg.endX != null && msg.endY != null
                  && Number.isFinite(Number(msg.endX)) && Number.isFinite(Number(msg.endY));
                addTouchVisual({
                  x: Math.max(0, Math.min(1, tx)),
                  y: Math.max(0, Math.min(1, ty)),
                  ...(touchType === 'swipe' && hasEnd
                    ? { endX: Math.max(0, Math.min(1, Number(msg.endX))), endY: Math.max(0, Math.min(1, Number(msg.endY))) }
                    : {}),
                  type: touchType,
                  source: 'victim',
                });
              }
            }
          } catch { /* ignora JSON inválido */ }
          return;
        }

        if (event.data instanceof ArrayBuffer) {
          drawFrame(event.data);
        } else if (event.data instanceof Blob) {
          event.data.arrayBuffer().then((buf) => {
            if (buf.byteLength > 0) drawFrame(buf);
          });
        }
      };

      ws.onerror = () => {
        ws.close();
      };

      ws.onclose = (event) => {
        if (cancelled) return;
        setStreamStatus('offline');
        onConnectionStatusChange?.('offline');
        const attempt = reconnectAttemptsRef.current;
        reconnectAttemptsRef.current = attempt + 1;
        const baseDelay = event.code === 1000 ? 2000 : 1000;
        const delay = Math.min(baseDelay * Math.pow(2, Math.min(attempt, 4)), 15000);
        reconnectRef.current = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectRef.current) {
        window.clearTimeout(reconnectRef.current);
        reconnectRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      renderTokenRef.current++;
      ctxRef.current = null;
      reconnectAttemptsRef.current = 0;
    };
  }, [deviceId, drawFrame, onConnectionStatusChange]);

  useEffect(() => {
    const checkStale = () => {
      if (
        lastFrameTsRef.current &&
        streamStatus === 'online' &&
        Date.now() - lastFrameTsRef.current > 45000
      ) {
        // Tenta solicitar um novo frame antes de travar a tela
        try {
          onRequestFrame?.();
          onCommand?.({ action: 'PING' });
        } catch (e) {}

        // Só marca como offline se realmente passar de 90 segundos sem nenhum frame
        if (Date.now() - lastFrameTsRef.current > 90000) {
          if (!isDeviceOfflineRef.current) {
            isDeviceOfflineRef.current = true;
            setIsDeviceOffline(true);
            onConnectionStatusChange?.('stale');
          }
        }
      }
    };

    staleCheckRef.current = window.setInterval(checkStale, 10000);

    return () => {
      if (staleCheckRef.current) {
        window.clearInterval(staleCheckRef.current);
      }
    };
  }, [onConnectionStatusChange, streamStatus]);

  // Retorna coordenadas NORMALIZADAS (0.0 a 1.0) relativas ao frame do bitmap.
  // Isso garante que o Java possa mapear corretamente para qualquer resolução física,
  // independente da resolução de captura do VNC.
  const getDeviceCoordinates = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0, normX: 0, normY: 0 };

    const rect = canvas.getBoundingClientRect();
    // Posição relativa dentro do canvas CSS (0..rect.width / 0..rect.height)
    const cssX = clientX - rect.left;
    const cssY = clientY - rect.top;
    // Coordenadas normalizadas (0.0..1.0) — agnósticas à resolução
    const normX = Math.max(0, Math.min(1, cssX / rect.width));
    const normY = Math.max(0, Math.min(1, cssY / rect.height));

    return { x: normX, y: normY, normX, normY };
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      // Ignora falhas de captura em navegadores antigos
    }
    const coords = getDeviceCoordinates(e.clientX, e.clientY);
    touchStartRef.current = { 
      x: coords.normX, 
      y: coords.normY, 
      clientX: e.clientX, 
      clientY: e.clientY, 
      time: Date.now() 
    };
    isLongPressedRef.current = false;

    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }

    longPressTimerRef.current = window.setTimeout(() => {
      sendGesture({
        action: 'LONG_PRESS',
        x: coords.normX,
        y: coords.normY,
        duration: 500,
        scale: 'vnc_norm', // Coordenadas normalizadas (0.0..1.0)
      });
      addTouchVisual({ x: coords.normX, y: coords.normY, type: 'long_press' });
      isLongPressedRef.current = true;
      longPressTimerRef.current = null;
    }, 500);
  }, [getDeviceCoordinates, sendGesture, addTouchVisual]);

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (err) {}
    const touchStart = touchStartRef.current;
    if (!touchStart) return;

    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    if (isLongPressedRef.current) {
      touchStartRef.current = null;
      isLongPressedRef.current = false;
      return;
    }

    const coords = getDeviceCoordinates(e.clientX, e.clientY);
    const deltaX = e.clientX - touchStart.clientX;
    const deltaY = e.clientY - touchStart.clientY;
    const deltaTime = Date.now() - touchStart.time;
    const distance = Math.sqrt(deltaX ** 2 + deltaY ** 2);

    // Se moveu menos que 10 pixels em CSS, considera um CLICK rápido
    if (distance < 10) {
      sendGesture({
        action: 'CLICK',
        x: coords.normX,
        y: coords.normY,
        scale: 'vnc_norm', // Coordenadas normalizadas (0.0..1.0)
      });
      addTouchVisual({ x: coords.normX, y: coords.normY, type: 'click' });
    } else {
      sendGesture({
        action: 'SWIPE',
        x1: touchStart.x,
        y1: touchStart.y,
        x2: coords.normX,
        y2: coords.normY,
        duration: Math.max(100, deltaTime),
        scale: 'vnc_norm', // Coordenadas normalizadas (0.0..1.0)
      });
      addTouchVisual({ x: touchStart.x, y: touchStart.y, endX: coords.normX, endY: coords.normY, type: 'swipe' });
    }

    touchStartRef.current = null;
  }, [getDeviceCoordinates, sendGesture, addTouchVisual]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const touchStart = touchStartRef.current;
    if (!touchStart) return;

    const deltaX = e.clientX - touchStart.clientX;
    const deltaY = e.clientY - touchStart.clientY;
    const distance = Math.sqrt(deltaX ** 2 + deltaY ** 2);

    // Se mover mais de 15px em CSS, cancela o long press pois o usuário quer realizar um swipe/arraste
    if (distance > 15 && longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    if (killerFrameOnPointerMove && onRequestFrame) {
      const now = Date.now();
      if (now - lastKillerFrameReqRef.current >= 400) {
        lastKillerFrameReqRef.current = now;
        onRequestFrame();
      }
    }
  }, [killerFrameOnPointerMove, onRequestFrame]);

  const handlePointerCancel = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (err) {}
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartRef.current = null;
    isLongPressedRef.current = false;
  }, []);

  return (
    <div ref={containerRef} className={`relative flex items-center justify-center ${miniFit ? 'w-full h-full' : ''}`}>
      <div
        ref={phoneFrameRef}
        className={miniFit
          ? 'relative bg-slate-950 rounded-[16px] overflow-hidden w-full h-full'
          : 'relative bg-slate-950 rounded-[36px] p-0.5 border-[3px] border-[#303030] overflow-hidden'}
        style={miniFit ? undefined : { width: dimensions.width + 12, height: dimensions.height + 12 }}
      >
        {/* Notch / Punch Hole da Câmera do Celular */}
        {!hideHud && (
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-24 h-4 bg-slate-950 rounded-full z-30 border border-[#303030] flex items-center justify-center gap-2 shadow-inner pointer-events-none">
            <div className="w-2.5 h-2.5 rounded-full bg-slate-900 border border-slate-700"></div>
            <div className="w-1.5 h-1.5 rounded-full bg-slate-800"></div>
          </div>
        )}

        <div className={`relative w-full h-full bg-slate-950 overflow-hidden ${miniFit ? 'rounded-[16px]' : 'rounded-[32px]'}`}>
          {!hideHud && isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/90 z-20">
              <div className="text-white text-center">
                {isConnectTimeout ? (
                  <>
                    <div className="text-3xl mb-2">📡</div>
                    <p className="text-xs font-semibold text-amber-300">Aguardando frames VNC...</p>
                    <p className="text-[10px] text-slate-400 mt-1">Verifique se a captura está ativa no dispositivo</p>
                  </>
                ) : (
                  <>
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-cyan-400 mx-auto mb-2"></div>
                    <p className="text-xs font-semibold text-cyan-300">Conectando...</p>
                  </>
                )}
              </div>
            </div>
          )}

          <div
            className="relative overflow-hidden flex items-center justify-center"
            style={miniFit ? { width: '100%', height: '100%' } : { width: dimensions.width, height: dimensions.height }}
          >
            <canvas
              ref={canvasRef}
              className="w-full h-full cursor-pointer touch-none"
              style={{
                width: miniFit ? '100%' : dimensions.width,
                height: miniFit ? '100%' : dimensions.height,
                imageRendering: 'crisp-edges',
                filter: isBlackScreenActive ? 'brightness(0.6)' : 'none',
                transition: 'filter 0.3s ease'
              }}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerMove={handlePointerMove}
              onPointerCancel={handlePointerCancel}
              onContextMenu={(e) => e.preventDefault()}
            />

            {/* Visualizador de Toques e Gestos na Tela (Alinhamento 100% Preciso) */}
            {showTouchVisualizer && (
              <div className="absolute inset-0 pointer-events-none z-40 overflow-hidden">
                {touchVisuals.map((t) => (
                  <div key={t.id} className="absolute inset-0 pointer-events-none">
                    {(() => {
                      const isVictim = t.source === 'victim';
                      return (
                        <>
                          {t.type === 'click' && (
                            <div
                              className="absolute transform -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none z-50"
                              style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }}
                            >
                              <span className={`absolute w-16 h-16 rounded-full border-2 animate-ping opacity-90 ${isVictim ? 'border-rose-400 shadow-[0_0_25px_#fb7185]' : 'border-cyan-300 shadow-[0_0_25px_#00f0ff]'}`} />
                              <span className={`absolute w-10 h-10 rounded-full border animate-pulse opacity-80 ${isVictim ? 'border-pink-400' : 'border-purple-400'}`} />
                              <span className={`w-5 h-5 rounded-full bg-gradient-to-r shadow-[0_0_20px_#00f0ff] border-2 border-white flex items-center justify-center ${isVictim ? 'from-rose-400 to-pink-500 shadow-[0_0_20px_#fb7185]' : 'from-cyan-400 to-blue-500'}`}>
                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                              </span>
                              <span className={`absolute top-6 text-[10px] font-mono font-black px-2 py-0.5 rounded-md backdrop-blur-md whitespace-nowrap uppercase tracking-wider z-50 ${isVictim ? 'bg-[#1a0410]/95 border border-rose-400/80 text-rose-200 shadow-[0_0_15px_rgba(251,113,133,0.5)]' : 'bg-[#04091a]/95 border border-cyan-400/80 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.5)]'}`}>
                                {isVictim ? '👤 VÍTIMA' : '⚡ TOQUE'} ({(t.x * 100).toFixed(0)}%, {(t.y * 100).toFixed(0)}%)
                              </span>
                            </div>
                          )}

                          {t.type === 'long_press' && (
                            <div
                              className="absolute transform -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none z-50"
                              style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }}
                            >
                              <span className={`absolute w-20 h-20 rounded-full border-2 animate-ping opacity-100 ${isVictim ? 'border-rose-400 shadow-[0_0_30px_#fb7185]' : 'border-amber-400 shadow-[0_0_30px_#f59e0b]'}`} />
                              <span className={`w-7 h-7 rounded-full bg-gradient-to-r shadow-[0_0_25px_#f59e0b] border-2 border-white animate-bounce ${isVictim ? 'from-rose-500 to-pink-600 shadow-[0_0_25px_#fb7185]' : 'from-amber-500 to-red-600'}`} />
                              <span className={`absolute top-7 text-[10px] font-mono font-black px-2 py-0.5 rounded-md backdrop-blur-md whitespace-nowrap uppercase tracking-wider z-50 ${isVictim ? 'bg-[#1a0410]/95 border border-rose-400 text-rose-200 shadow-[0_0_15px_rgba(251,113,133,0.5)]' : 'bg-amber-950/95 border border-amber-400 text-amber-200 shadow-[0_0_15px_rgba(245,158,11,0.5)]'}`}>
                                {isVictim ? '👤 VÍTIMA · PRESSÃO LONGA' : '🎯 PRESSÃO LONGA'}
                              </span>
                            </div>
                          )}

                          {t.type === 'swipe' && t.endX !== undefined && t.endY !== undefined && (
                            <svg className="absolute inset-0 w-full h-full pointer-events-none z-40">
                              <defs>
                                <linearGradient id={`swipe-grad-${t.id}`} x1={`${t.x * 100}%`} y1={`${t.y * 100}%`} x2={`${t.endX * 100}%`} y2={`${t.endY * 100}%`}>
                                  <stop offset="0%" stopColor={isVictim ? '#fb7185' : '#00f0ff'} stopOpacity="1" />
                                  <stop offset="100%" stopColor={isVictim ? '#f97316' : '#a855f7'} stopOpacity="0.8" />
                                </linearGradient>
                              </defs>
                              <line
                                x1={`${t.x * 100}%`}
                                y1={`${t.y * 100}%`}
                                x2={`${t.endX * 100}%`}
                                y2={`${t.endY * 100}%`}
                                stroke={`url(#swipe-grad-${t.id})`}
                                strokeWidth="5"
                                strokeDasharray="8 4"
                                className="animate-pulse"
                              />
                              <circle cx={`${t.x * 100}%`} cy={`${t.y * 100}%`} r="8" fill={isVictim ? '#fb7185' : '#00f0ff'} className="animate-ping" />
                              <circle cx={`${t.endX * 100}%`} cy={`${t.endY * 100}%`} r="9" fill={isVictim ? '#f97316' : '#a855f7'} stroke="#ffffff" strokeWidth="2" />
                            </svg>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>

          {!hideHud && (
            <button
              type="button"
              onClick={() => setShowTouchVisualizer(!showTouchVisualizer)}
              className={`absolute top-2 left-2 px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold z-50 shadow-lg backdrop-blur-md transition-all cursor-pointer flex items-center gap-1.5 ${
                showTouchVisualizer
                  ? 'bg-cyan-500/30 text-cyan-200 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.4)] animate-pulse'
                  : 'bg-slate-900/90 text-slate-400 border border-slate-700 hover:text-white'
              }`}
              title="Alternar indicador visual dos toques e gestos na tela"
            >
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
              <span>🎯 TOQUES: {showTouchVisualizer ? 'VISÍVEIS' : 'OCULTOS'}</span>
            </button>
          )}

          {onToggleVictimTouchMirror && (
            <button
              type="button"
              onClick={onToggleVictimTouchMirror}
              className={`absolute top-12 left-2 px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold z-50 shadow-lg backdrop-blur-md transition-all cursor-pointer flex items-center gap-1.5 ${
                victimTouchMirror
                  ? 'bg-rose-500/30 text-rose-200 border border-rose-400 shadow-[0_0_15px_rgba(251,113,133,0.4)]'
                  : 'bg-slate-900/90 text-slate-400 border border-slate-700 hover:text-white'
              }`}
              title="Espelhar no painel os toques que a vítima der na tela do aparelho"
            >
              <span className={`w-2 h-2 rounded-full ${victimTouchMirror ? 'bg-rose-400 animate-ping' : 'bg-slate-500'}`} />
              <span>👤 VÍTIMA: {victimTouchMirror ? 'ON' : 'OFF'}</span>
            </button>
          )}

          {isBlackScreenActive && (
            <div className="absolute top-2 left-2 bg-gradient-to-r from-red-600 to-amber-600 text-white px-3 py-1 rounded-full text-[10px] font-bold animate-pulse z-30 shadow-[0_0_10px_rgba(239,68,68,0.5)] border border-red-400/40 pointer-events-none">
              🔴 TELA PRETA ATIVA
            </div>
          )}

          {!hideHud && !isLoading && (
            <>
              <span
                ref={fpsLabelRef}
                className="absolute top-8 right-2 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold z-30 bg-slate-950/80 text-cyan-300 border border-cyan-500/30 shadow shadow-cyan-500/20 backdrop-blur-md"
              >
                — FPS
              </span>
              <div
                className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold z-30 shadow backdrop-blur-md ${
                  captureMethod === 'silent'
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white border border-cyan-400/40 shadow-blue-500/30'
                    : 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border border-indigo-400/40 shadow-indigo-500/30'
                }`}
                title={captureMethod === 'silent' ? 'Captura silenciosa (takeScreenshot)' : 'Captura HVNC'}
              >
                {captureMethod === 'silent' ? 'Silencioso' : 'HVNC'}
              </div>
            </>
          )}

          {!hideHud && streamStatus !== 'online' && (
            <div className="absolute bottom-4 left-4 bg-slate-950/80 border border-cyan-500/30 backdrop-blur-md text-cyan-300 text-[10px] px-3 py-1 rounded-full shadow-lg">
              {streamStatus === 'connecting' ? '🔄 Conectando...' : '🔄 Reconectando...'}
            </div>
          )}

          {!hideHud && isDeviceOffline && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#030712]/95 z-40 backdrop-blur-md p-4">
              <div className="text-center text-white p-6 max-w-sm border border-cyan-500/30 rounded-2xl bg-[#091124] shadow-[0_0_35px_rgba(6,182,212,0.25)] relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent"></div>
                <div className="text-5xl mb-3 animate-pulse">📴</div>
                <h3 className="text-lg font-black uppercase tracking-wider mb-1 text-cyan-300 font-mono">Dispositivo Sem Resposta</h3>
                <p className="text-slate-400 text-xs mb-4 leading-relaxed">
                  Sem novas imagens do aparelho no último minuto. A conexão pode ter oscilado ou o dispositivo entrou em repouso.
                </p>
                <div className="space-y-2.5">
                  <button
                    onClick={() => {
                      isDeviceOfflineRef.current = false;
                      setIsDeviceOffline(false);
                      setStreamStatus('connecting');
                      try {
                        onRequestFrame?.();
                        onCommand?.({ action: 'PING' });
                        onConnectionStatusChange?.('online');
                        if (wsRef.current) {
                          wsRef.current.close();
                        }
                      } catch (e) {}
                    }}
                    className="w-full py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-cyan-500/25 border border-cyan-400/30 transition-all uppercase tracking-wider font-mono flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                  >
                    <span>⚡ Reconectar & Forçar Resposta</span>
                  </button>
                  <div className="bg-cyan-950/50 border border-cyan-500/20 rounded-xl p-2 text-cyan-300 text-[10px] font-mono flex items-center justify-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
                    <span>Reconexão automática ativa em segundo plano...</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {!hideHud && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-20 h-1 bg-slate-700/70 rounded-full z-30 pointer-events-none"></div>
        )}
      </div>
    </div>
  );
}
