import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AppState } from './types';
import { getEmojiForExpression } from './services/geminiService';
import Spinner from './components/Spinner';
import CameraIcon from './components/CameraIcon';
import SnapshotIcon from './components/SnapshotIcon';
import ResumeIcon from './components/ResumeIcon';


const FRAME_PROCESSING_INTERVAL = 3000; // Process a frame every 3 seconds

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [detectedEmoji, setDetectedEmoji] = useState<string | null>('😀');
  const [error, setError] = useState<string | null>(null);
  const [isSnapshotMode, setIsSnapshotMode] = useState<boolean>(false);
  const [snapshotDataUrl, setSnapshotDataUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<number | null>(null);

  const cleanupCamera = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsSnapshotMode(false);
    setSnapshotDataUrl(null);
  }, []);
  
  const stopCamera = useCallback(() => {
    cleanupCamera();
    setAppState(AppState.IDLE);
    setDetectedEmoji('😀');
  }, [cleanupCamera]);

  const processImage = useCallback(async (base64Data: string) => {
    setAppState(AppState.PROCESSING);
    try {
      const emoji = await getEmojiForExpression(base64Data);
      setDetectedEmoji(emoji);
    } catch (err) {
      setError("Could not analyze expression. Please try again.");
      stopCamera();
    } finally {
      if (streamRef.current) {
        setAppState(AppState.CAMERA_ACTIVE);
      }
    }
  }, [stopCamera]);

  const captureFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) {
      return null;
    }
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) return null;

    context.translate(canvas.width, 0);
    context.scale(-1, 1);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    return canvas.toDataURL('image/jpeg', 0.8);
  }, []);

  const runLiveAnalysis = useCallback(async () => {
    if (appState === AppState.PROCESSING || isSnapshotMode) return;
    
    const dataUrl = captureFrame();
    if (dataUrl) {
      const base64Data = dataUrl.split(',')[1];
      await processImage(base64Data);
    }
  }, [appState, isSnapshotMode, captureFrame, processImage]);

  const startCamera = useCallback(async () => {
    setError(null);
    setDetectedEmoji('😀');
    if (streamRef.current) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setAppState(AppState.CAMERA_ACTIVE);
      setIsSnapshotMode(false);
      intervalRef.current = window.setInterval(runLiveAnalysis, FRAME_PROCESSING_INTERVAL);
    } catch (err) {
      console.error("Camera access denied:", err);
      setError("Camera access is required. Please enable it in your browser settings and refresh the page.");
      setAppState(AppState.ERROR);
    }
  }, [runLiveAnalysis]);

  const handleTakeSnapshot = useCallback(async () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    
    const dataUrl = captureFrame();
    if (dataUrl) {
      setSnapshotDataUrl(dataUrl);
      setIsSnapshotMode(true);
      const base64Data = dataUrl.split(',')[1];
      await processImage(base64Data);
    }
  }, [captureFrame, processImage]);

  const handleResumeLive = useCallback(() => {
    setIsSnapshotMode(false);
    setSnapshotDataUrl(null);
    setDetectedEmoji('😀');
    if (!intervalRef.current && streamRef.current) {
      setAppState(AppState.CAMERA_ACTIVE);
      intervalRef.current = window.setInterval(runLiveAnalysis, FRAME_PROCESSING_INTERVAL);
    }
  }, [runLiveAnalysis]);

  useEffect(() => {
    return () => {
      cleanupCamera();
    };
  }, [cleanupCamera]);

  const isCameraActive = appState === AppState.CAMERA_ACTIVE || appState === AppState.PROCESSING;

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-4 font-sans space-y-8">
      <header className="text-center">
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-purple-500">
          Facial Expression to Emoji
        </h1>
        <p className="text-gray-400 mt-2 max-w-xl">
          Let AI read your face! Use the live feed or take a snapshot to find the perfect emoji that matches your expression.
        </p>
      </header>
      
      <main className="w-full max-w-2xl mx-auto flex flex-col items-center space-y-6">
        <div className="relative w-full aspect-[4/3] bg-gray-800 rounded-2xl shadow-2xl overflow-hidden border-2 border-gray-700">
          {isSnapshotMode && snapshotDataUrl ? (
            <img src={snapshotDataUrl} alt="Snapshot" className="w-full h-full object-cover" />
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform scale-x-[-1]"
            />
          )}
          <canvas ref={canvasRef} className="hidden" />
          
          <div className="absolute inset-0 bg-black bg-opacity-20 flex items-center justify-center pointer-events-none">
            {!isCameraActive && (
              <div className="text-center text-gray-300">
                <CameraIcon className="w-16 h-16 mx-auto opacity-50" />
                <p className="mt-2 font-medium">Camera is off</p>
              </div>
            )}
          </div>
          
          <div className="absolute bottom-4 right-4 flex items-center justify-center bg-black bg-opacity-50 p-2 rounded-full w-24 h-24 text-6xl transition-transform duration-300 ease-out hover:scale-110">
            {appState === AppState.PROCESSING ? <Spinner /> : <span>{detectedEmoji}</span>}
          </div>
        </div>

        {error && (
            <div className="bg-red-900 border border-red-700 text-red-200 px-4 py-3 rounded-lg relative w-full text-center">
                <strong className="font-bold">Error: </strong>
                <span className="block sm:inline">{error}</span>
            </div>
        )}
        
        <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              onClick={isCameraActive ? stopCamera : startCamera}
              className={`
                px-8 py-4 text-lg font-bold rounded-full transition-all duration-300 ease-in-out
                flex items-center justify-center gap-3 shadow-lg
                ${isCameraActive 
                  ? 'bg-red-600 hover:bg-red-700 text-white' 
                  : 'bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600 text-white'
                }
                transform hover:scale-105 focus:outline-none focus:ring-4 focus:ring-cyan-300 dark:focus:ring-cyan-800
              `}
            >
              <CameraIcon className="w-6 h-6" />
              {isCameraActive ? 'Stop Camera' : 'Start Camera'}
            </button>
            {isCameraActive && (
                <button
                    onClick={isSnapshotMode ? handleResumeLive : handleTakeSnapshot}
                    disabled={appState === AppState.PROCESSING}
                    className={`
                        px-8 py-4 text-lg font-bold rounded-full transition-all duration-300 ease-in-out
                        flex items-center justify-center gap-3 shadow-lg
                        bg-purple-600 hover:bg-purple-700 text-white
                        transform hover:scale-105 focus:outline-none focus:ring-4 focus:ring-purple-300
                        disabled:bg-gray-500 disabled:hover:bg-gray-500 disabled:scale-100 disabled:cursor-not-allowed
                    `}
                >
                    {isSnapshotMode ? <ResumeIcon /> : <SnapshotIcon />}
                    {isSnapshotMode ? 'Resume Live' : 'Take Snapshot'}
                </button>
            )}
        </div>
      </main>
      <footer className="text-gray-500 text-sm absolute bottom-4">
        Tao dep zai
      </footer>
    </div>
  );
};

export default App;
