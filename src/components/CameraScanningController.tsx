import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, RefreshCw, VideoOff } from 'lucide-react';
import { DocumentCorners, VisionFrameAnalysis } from '../types';
import {
  analyzeVideoFrameCV,
  areCornersStable,
} from '../services/documentDetectionService';

interface CameraScanningControllerProps {
  highContrast: boolean;
  isProcessingOcr: boolean;
  startSignal: number;
  stopSignal: number;
  captureNowSignal: number;
  scanAgainSignal: number;
  onCameraActiveChange: (active: boolean) => void;
  onGuidanceUpdate: (analysis: VisionFrameAnalysis, spokenText?: string) => void;
  onCountdownSpeak: (text: string) => void;
  onCaptureReady: (
    blob: Blob,
    previewUrl: string,
    corners: DocumentCorners | null,
  ) => Promise<void>;
  onCameraErrorSpeak: (errorText: string) => void;
}

export function CameraScanningController({
  highContrast,
  isProcessingOcr,
  startSignal,
  stopSignal,
  captureNowSignal,
  scanAgainSignal,
  onCameraActiveChange,
  onGuidanceUpdate,
  onCountdownSpeak,
  onCaptureReady,
  onCameraErrorSpeak,
}: CameraScanningControllerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevCornersRef = useRef<DocumentCorners | null>(null);
  const stableAlignedCountRef = useRef(0);
  const countdownTimerRef = useRef<number | null>(null);
  const capturingLockRef = useRef(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [autoCaptureEnabled, setAutoCaptureEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<VisionFrameAnalysis | null>(null);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownSeconds(null);
  }, []);

  const stopCamera = useCallback(() => {
    clearCountdown();
    capturingLockRef.current = false;
    stableAlignedCountRef.current = 0;
    prevCornersRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setAnalysis(null);
    onCameraActiveChange(false);
  }, [clearCountdown, onCameraActiveChange]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError(null);
      clearCountdown();
      capturingLockRef.current = false;
      stableAlignedCountRef.current = 0;
      prevCornersRef.current = null;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const msg =
          'Camera capture is not supported in this browser. Please upload an image or PDF instead.';
        setCameraError(msg);
        onCameraErrorSpeak(msg);
        return;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode,
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);
        onCameraActiveChange(true);
        onCountdownSpeak(
          'Camera is active. Hold your printed page in front of the camera for spoken alignment guidance.',
        );
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        let msg = 'Unable to open camera.';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          msg =
            'Camera permission is required to scan documents. Please allow camera access in your browser settings, or say Upload PDF.';
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          msg =
            'No camera was found on this device. You can say Upload document or Upload PDF instead.';
        } else if (err instanceof Error && err.message) {
          msg = err.message;
        }
        setCameraError(msg);
        onCameraActiveChange(false);
        onCameraErrorSpeak(msg);
      }
    },
    [clearCountdown, facingMode, onCameraActiveChange, onCameraErrorSpeak, onCountdownSpeak],
  );

  const captureFrameAndSubmit = useCallback(
    async (detectedCorners: DocumentCorners | null) => {
      const video = videoRef.current;
      if (!video || !cameraActive || capturingLockRef.current) return;
      capturingLockRef.current = true;
      clearCountdown();

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        capturingLockRef.current = false;
        return;
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const previewUrl = canvas.toDataURL('image/png');
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      );

      if (!blob) {
        capturingLockRef.current = false;
        setCameraError('Could not capture frame from camera.');
        return;
      }

      stopCamera();
      await onCaptureReady(blob, previewUrl, detectedCorners);
    },
    [cameraActive, clearCountdown, onCaptureReady, stopCamera],
  );

  // Triggered by voice signals from App -> ReaderPage
  useEffect(() => {
    if (startSignal > 0) {
      void startCamera(facingMode);
    }
  }, [startSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (stopSignal > 0) {
      stopCamera();
    }
  }, [stopSignal, stopCamera]);

  useEffect(() => {
    if (scanAgainSignal > 0) {
      void startCamera(facingMode);
    }
  }, [scanAgainSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (captureNowSignal > 0 && cameraActive) {
      void captureFrameAndSubmit(analysis?.corners ?? null);
    }
  }, [captureNowSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real-time computer vision alignment loop (~650ms per check)
  useEffect(() => {
    if (!cameraActive || isProcessingOcr) return;

    if (!scratchCanvasRef.current) {
      scratchCanvasRef.current = document.createElement('canvas');
    }

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const scratch = scratchCanvasRef.current;
      if (!video || !scratch || capturingLockRef.current || countdownSeconds !== null) {
        return;
      }

      const result = analyzeVideoFrameCV(video, scratch);
      setAnalysis(result);

      if (result.isAligned && result.corners) {
        const stable = areCornersStable(prevCornersRef.current, result.corners);
        prevCornersRef.current = result.corners;

        if (stable) {
          stableAlignedCountRef.current += 1;
        } else {
          stableAlignedCountRef.current = 1;
        }

        if (stableAlignedCountRef.current === 1) {
          onGuidanceUpdate(result, 'Document detected. Hold steady.');
        } else if (stableAlignedCountRef.current >= 2 && autoCaptureEnabled) {
          // Start 3, 2, 1 countdown and auto-capture
          const capturedCorners = result.corners;
          setCountdownSeconds(3);
          onCountdownSpeak('Document positioned correctly. Capturing in three, two, one.');

          let remaining = 3;
          countdownTimerRef.current = window.setInterval(() => {
            remaining -= 1;
            if (remaining <= 0) {
              clearCountdown();
              void captureFrameAndSubmit(capturedCorners);
            } else {
              setCountdownSeconds(remaining);
            }
          }, 950);
        } else {
          onGuidanceUpdate(result, 'Document positioned correctly. Say Capture now when ready.');
        }
      } else {
        stableAlignedCountRef.current = 0;
        prevCornersRef.current = result.corners;
        onGuidanceUpdate(result, result.guidance);
      }
    }, 700);

    return () => window.clearInterval(timer);
  }, [
    autoCaptureEnabled,
    cameraActive,
    captureFrameAndSubmit,
    clearCountdown,
    countdownSeconds,
    isProcessingOcr,
    onCountdownSpeak,
    onGuidanceUpdate,
  ]);

  const corners = analysis?.corners ?? null;
  const quadPoints = corners
    ? `${corners.topLeft.x * 100},${corners.topLeft.y * 100} ${corners.topRight.x * 100},${corners.topRight.y * 100} ${corners.bottomRight.x * 100},${corners.bottomRight.y * 100} ${corners.bottomLeft.x * 100},${corners.bottomLeft.y * 100}`
    : '';

  return (
    <div className="space-y-4">
      <div
        className={`relative aspect-[4/3] w-full overflow-hidden rounded-xl ${
          highContrast ? 'border-2 border-[#60a5fa] bg-black' : 'border border-slate-300 bg-slate-900'
        }`}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
        />

        {/* Real-time Computer Vision Boundary Overlay */}
        {cameraActive && corners && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <polygon
              points={quadPoints}
              fill={analysis?.isAligned ? 'rgba(34,197,94,0.14)' : 'rgba(56,189,248,0.12)'}
              stroke={analysis?.isAligned ? '#22c55e' : '#38bdf8'}
              strokeWidth="1.2"
            />
          </svg>
        )}

        {/* Live Countdown Overlay */}
        {cameraActive && countdownSeconds !== null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white">
            <span className="font-mono-tabular text-6xl font-extrabold">{countdownSeconds}</span>
            <p className="mt-2 text-base font-bold">Hold steady — capturing document</p>
          </div>
        )}

        {!cameraActive && (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
            <Camera className="mb-3 h-10 w-10 text-sky-300" aria-hidden="true" />
            <p className="text-base font-bold">Guided Camera Scanner Off</p>
            <p className="mt-1 text-xs text-slate-300">
              Say &ldquo;Scan document&rdquo; or press Start Camera for spoken alignment guidance and
              automatic capture.
            </p>
          </div>
        )}
      </div>

      {/* Text alternative for CV Guidance */}
      {cameraActive && analysis && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl p-3.5 text-sm font-semibold ${
            analysis.isAligned
              ? highContrast
                ? 'border-2 border-[#facc15] bg-[#172554] text-[#facc15]'
                : 'border border-emerald-300 bg-emerald-50 text-emerald-950'
              : highContrast
                ? 'border border-[#60a5fa] bg-[#111f38] text-white'
                : 'border border-sky-200 bg-sky-50 text-sky-950'
          }`}
        >
          <p>{analysis.guidance}</p>
          <p className="mt-1 font-mono-tabular text-xs opacity-80">
            Coverage: {Math.round(analysis.metrics.coverage * 100)}% · Sharpness:{' '}
            {analysis.metrics.blurScore} · Brightness: {analysis.metrics.meanLuminance} · Tilt:{' '}
            {analysis.metrics.tiltDegrees}°
          </p>
        </div>
      )}

      {cameraError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3.5 text-sm text-red-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{cameraError}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={autoCaptureEnabled}
          onClick={() => setAutoCaptureEnabled((v) => !v)}
          className={`rounded-lg px-3.5 py-2 text-xs font-bold min-h-[40px] ${
            autoCaptureEnabled
              ? highContrast
                ? 'bg-[#facc15] text-[#050a14]'
                : 'bg-blue-700 text-white'
              : highContrast
                ? 'border border-[#60a5fa] bg-[#111f38] text-white'
                : 'border border-slate-300 bg-slate-50 text-slate-800'
          }`}
        >
          Auto-Capture When Aligned: {autoCaptureEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        {!cameraActive ? (
          <button
            type="button"
            onClick={() => void startCamera(facingMode)}
            className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-base font-bold min-h-[52px] ${
              highContrast
                ? 'bg-[#facc15] text-[#050a14]'
                : 'bg-blue-700 text-white hover:bg-blue-800'
            }`}
          >
            <Camera className="h-5 w-5" aria-hidden="true" />
            <span>Start Guided Camera</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={isProcessingOcr}
              onClick={() => void captureFrameAndSubmit(analysis?.corners ?? null)}
              className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-base font-bold min-h-[52px] disabled:opacity-50 ${
                highContrast
                  ? 'bg-[#facc15] text-[#050a14]'
                  : 'bg-blue-700 text-white hover:bg-blue-800'
              }`}
            >
              <Camera className="h-5 w-5" aria-hidden="true" />
              <span>Capture Now</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextMode = facingMode === 'environment' ? 'user' : 'environment';
                setFacingMode(nextMode);
                void startCamera(nextMode);
              }}
              aria-label="Switch front or rear camera"
              className={`inline-flex items-center justify-center rounded-xl px-4 py-3.5 min-h-[52px] ${
                highContrast
                  ? 'border border-[#60a5fa] bg-[#111f38] text-white'
                  : 'border border-slate-300 bg-slate-100 text-slate-900'
              }`}
            >
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={stopCamera}
              aria-label="Stop camera"
              className="inline-flex items-center justify-center rounded-xl border border-red-400 px-4 py-3.5 text-red-600 min-h-[52px]"
            >
              <VideoOff className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
