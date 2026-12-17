import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Square, Video, X } from 'lucide-react';
import { EvidenceMedia } from '../types/investigation';

interface CameraModalProps {
  open: boolean;
  allowVideo: boolean;
  onClose: () => void;
  onCapture: (media: EvidenceMedia) => void;
}

export const CameraModal: React.FC<CameraModalProps> = ({
  open,
  allowVideo,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [captureMode, setCaptureMode] = useState<'photo' | 'video'>('photo');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setError(null);

    async function initCamera() {
      try {
        stopStream();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (err: any) {
        setError(
          err?.message ||
            'Camera access was blocked or unavailable. You can still upload photos or video clips from your phone gallery.'
        );
      }
    }

    initCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setRecordSeconds((prev) => {
        if (prev >= 14) {
          stopRecording();
          return 15;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  function stopStream() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setRecording(false);
    setRecordSeconds(0);
  }

  function takePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    onCapture({
      dataUrl,
      base64: dataUrl.split(',')[1] || '',
      mimeType: 'image/jpeg',
      kind: 'image',
      fileName: `field-capture-${Date.now()}.jpg`,
    });
    stopStream();
    onClose();
  }

  function startRecording() {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : 'video/mp4';

    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType.split(';')[0] });
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        onCapture({
          dataUrl,
          base64: dataUrl.split(',')[1] || '',
          mimeType: blob.type || 'video/webm',
          kind: 'video',
          fileName: `field-clip-${Date.now()}.webm`,
        });
        stopStream();
        onClose();
      };
      reader.readAsDataURL(blob);
    };
    recorderRef.current = recorder;
    setRecordSeconds(0);
    setRecording(true);
    recorder.start();
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950 flex flex-col justify-between"
      role="dialog"
      aria-modal="true"
      aria-label="Live Field Camera"
    >
      <div className="flex items-center justify-between px-4 py-3 bg-slate-950/90 border-b border-slate-800 text-white">
        <span className="text-sm font-semibold">Live Field Viewfinder</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 cursor-pointer"
            aria-label="Switch front or rear camera"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 cursor-pointer"
            aria-label="Close camera"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
        {error ? (
          <div className="max-w-md mx-auto p-6 text-center text-slate-200 space-y-3">
            <p className="text-sm leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-white text-slate-900 text-sm font-semibold cursor-pointer"
            >
              Return to Upload
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-contain"
            />
            {recording && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-md bg-red-700 text-white font-mono text-xs tabular-nums">
                REC 00:{String(recordSeconds).padStart(2, '0')} / 00:15
              </div>
            )}
          </>
        )}
      </div>

      <div className="px-4 py-5 pb-safe bg-slate-950 border-t border-slate-800 flex flex-col items-center gap-4">
        {allowVideo && (
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              disabled={recording}
              onClick={() => setCaptureMode('photo')}
              className={`min-h-[38px] px-4 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                captureMode === 'photo'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Still Photo
            </button>
            <button
              type="button"
              disabled={recording}
              onClick={() => setCaptureMode('video')}
              className={`min-h-[38px] px-4 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                captureMode === 'video'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              15s Silent Clip
            </button>
          </div>
        )}

        {captureMode === 'photo' ? (
          <button
            type="button"
            disabled={Boolean(error)}
            onClick={takePhoto}
            className="min-h-[56px] px-8 rounded-xl bg-red-700 hover:bg-red-600 disabled:opacity-40 text-white text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
          >
            <Camera className="w-5 h-5" />
            <span>Capture Evidence Photo</span>
          </button>
        ) : recording ? (
          <button
            type="button"
            onClick={stopRecording}
            className="min-h-[56px] px-8 rounded-xl bg-white text-slate-950 text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
          >
            <Square className="w-4 h-4 fill-red-700 text-red-700" />
            <span>Stop &amp; Use Clip</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={Boolean(error)}
            onClick={startRecording}
            className="min-h-[56px] px-8 rounded-xl bg-red-700 hover:bg-red-600 disabled:opacity-40 text-white text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
          >
            <Video className="w-5 h-5" />
            <span>Record Silent Clip</span>
          </button>
        )}
      </div>
    </div>
  );
};
