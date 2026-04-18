import { useState, useRef, useEffect } from 'react';
import { useVideoSync } from '../hooks/useVideoSync';
import { MdPlayArrow, MdPause, MdVolumeUp, MdVolumeDown, MdVolumeOff, MdFullscreen, MdFullscreenExit, MdSpeed, MdFastRewind, MdFastForward, MdClosedCaption } from 'react-icons/md';

const formatTime = (timeInSeconds) => {
  if (isNaN(timeInSeconds)) return '00:00';
  const m = Math.floor(timeInSeconds / 60).toString().padStart(2, '0');
  const s = Math.floor(timeInSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
};

export default function VideoPlayer({ socket }) {
  const [videoSrc, setVideoSrc] = useState(null);
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const idleTimer = useRef(null);

  // Custom player UI state
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  
  const [subtitleTracks, setSubtitleTracks] = useState([]);
  const [activeSubtitle, setActiveSubtitle] = useState(-1);
  const [showSubMenu, setShowSubMenu] = useState(false);

  // Hook syncs strictly to canonical state and dispatches
  const { handlePlay, handlePause, handleSeeked, handleRateChange } = useVideoSync(socket, videoRef, videoSrc);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setVideoSrc(url);
  };

  // Autohide Controls Logic
  const showUI = () => {
    setShowControls(true);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      if (isPlaying) {
          setShowControls(false);
          setShowSpeedMenu(false);
          setShowSubMenu(false);
      }
    }, 2500);
  };

  useEffect(() => {
    return () => clearTimeout(idleTimer.current);
  }, []);

  const skipTime = (amount) => {
    if (!videoRef.current) return;
    const newTime = Math.max(0, Math.min(duration, videoRef.current.currentTime + amount));
    videoRef.current.currentTime = newTime;
    setCurrentTime(newTime);
    if(duration > 0) setProgress((newTime / duration) * 100);
    handleSeeked(); // explicitly dispatch to be safe
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play().catch(console.error);
    }
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const current = videoRef.current.currentTime;
    const dur = videoRef.current.duration || 0;
    setCurrentTime(current);
    setDuration(dur);
    if (dur > 0) setProgress((current / dur) * 100);
  };

  const initSubtitleTracks = () => {
    handleTimeUpdate(); // Preserve previous functionality
    if (videoRef.current && videoRef.current.textTracks) {
        const tracks = [];
        const tList = videoRef.current.textTracks;
        for (let i = 0; i < tList.length; i++) {
            if (tList[i].kind === 'subtitles' || tList[i].kind === 'captions') {
                tracks.push({
                    index: i,
                    label: tList[i].label || `Track ${i + 1}`,
                    language: tList[i].language
                });
                tList[i].mode = 'hidden'; // disabled by default natively
            }
        }
        setSubtitleTracks(tracks);
    }
  };

  const toggleSubtitle = (index) => {
    if (!videoRef.current) return;
    const tList = videoRef.current.textTracks;
    for (let i = 0; i < tList.length; i++) {
       if (tList[i].kind === 'subtitles' || tList[i].kind === 'captions') {
           tList[i].mode = i === index ? 'showing' : 'hidden'; // "showing" renders natively over the video
       }
    }
    setActiveSubtitle(index);
    setShowSubMenu(false);
  };

  const handleProgressScrub = (e) => {
    const val = parseFloat(e.target.value);
    if (!videoRef.current) return;
    const newTime = (val / 100) * duration;
    videoRef.current.currentTime = newTime;
    setProgress(val);
    setCurrentTime(newTime);
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    const newMuted = !isMuted;
    videoRef.current.muted = newMuted;
    setIsMuted(newMuted);
  };

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (videoRef.current) {
        videoRef.current.volume = val;
        if(val > 0 && isMuted) {
            videoRef.current.muted = false;
            setIsMuted(false);
        }
    }
  };

  const changeSpeed = (rate) => {
    if (!videoRef.current) return;
    videoRef.current.playbackRate = rate;
    setSpeed(rate);
    setShowSpeedMenu(false);
    handleRateChange(); 
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(err => console.log(err));
    } else {
      document.exitFullscreen();
    }
  };

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Update UI state securely mapped from native DOM
  const onNativePlay = () => {
    setIsPlaying(true);
    handlePlay();
  };
  
  const onNativePause = () => {
    setIsPlaying(false);
    showUI();
    handlePause();
  };

  return (
    <div 
        className="video-container" 
        ref={containerRef}
        onMouseMove={showUI}
        onMouseLeave={() => { if(isPlaying) setShowControls(false) }}
        onClick={() => { if(!showControls) showUI() }}
    >
      {!videoSrc ? (
        <div className="video-overlay" style={{ background: 'var(--panel-bg)', color: 'var(--text-dark)' }}>
          <h3 style={{ marginBottom: '1rem' }}>Select Local Video File</h3>
          <p style={{ marginBottom: '2rem', color: '#666', maxWidth: '300px', textAlign: 'center' }}>
            Choose the video file you want to watch. It must be the exact same file as the other viewers for perfect sync.
          </p>
          <label className="file-upload-btn">
            Browse Files
            <input 
              type="file" 
              accept="video/*,audio/*,.mkv,.mp4,.webm,.mp3" 
              onChange={handleFileChange} 
              style={{ display: 'none' }}
            />
          </label>
        </div>
      ) : (
        <>
            <video
              ref={videoRef}
              src={videoSrc}
              className="video-element"
              // Controls completely removed natively!
              onPlay={onNativePlay}
              onPause={onNativePause}
              onSeeked={handleSeeked}
              onRateChange={(e) => {
                  setSpeed(e.target.playbackRate);
                  handleRateChange();
              }}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={initSubtitleTracks}
              onClick={togglePlay} 
              onDoubleClick={toggleFullscreen}
            />

            <div className={`custom-controls-wrapper ${showControls ? '' : 'hidden'}`} onClick={(e) => e.stopPropagation()}>
                <div className="progress-container">
                    <input 
                        type="range" 
                        min="0" 
                        max="100" 
                        step="0.1" 
                        value={progress} 
                        onChange={handleProgressScrub}
                        className="progress-bar-slider"
                    />
                </div>
                
                <div className="controls-row">
                    <div className="controls-left">
                        <button className="control-btn" onClick={() => skipTime(-10)} title="Rewind 10s">
                            <MdFastRewind />
                        </button>
                        <button className="control-btn" onClick={togglePlay} title={isPlaying ? "Pause" : "Play"}>
                            {isPlaying ? <MdPause /> : <MdPlayArrow />}
                        </button>
                        <button className="control-btn" onClick={() => skipTime(10)} title="Forward 10s">
                            <MdFastForward />
                        </button>
                        
                        <div className="volume-container" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button className="control-btn" onClick={toggleMute} style={{ fontSize: '1.4rem' }}>
                                {isMuted || volume === 0 ? <MdVolumeOff /> : (volume < 0.5 ? <MdVolumeDown /> : <MdVolumeUp />)}
                            </button>
                            <input 
                                type="range" 
                                min="0" max="1" step="0.05"
                                value={isMuted ? 0 : volume}
                                onChange={handleVolumeChange}
                                className="progress-bar-slider volume-slider"
                            />
                        </div>

                        <div className="time-display">
                            {formatTime(currentTime)} / {formatTime(duration)}
                        </div>
                    </div>

                    <div className="controls-right" style={{ position: 'relative', display: 'flex', gap: '5px' }}>
                        
                        <div style={{ position: 'relative' }}>
                            <button 
                                className="control-btn" 
                                style={{ fontSize: '1.4rem', color: subtitleTracks.length === 0 ? '#666' : (activeSubtitle !== -1 ? 'var(--primary-light)' : 'white') }} 
                                onClick={() => { setShowSubMenu(!showSubMenu); setShowSpeedMenu(false); }}
                                title={subtitleTracks.length === 0 ? "No Embedded Subtitles Found in File" : "Captions / Subtitles"}
                            >
                                <MdClosedCaption />
                            </button>
                            {showSubMenu && subtitleTracks.length > 0 && (
                                <div className="speed-menu">
                                    <button 
                                        className={`speed-option ${activeSubtitle === -1 ? 'active' : ''}`}
                                        onClick={() => toggleSubtitle(-1)}
                                    >
                                        Off
                                    </button>
                                    {subtitleTracks.map(track => (
                                        <button 
                                            key={track.index}
                                            className={`speed-option ${activeSubtitle === track.index ? 'active' : ''}`}
                                            onClick={() => toggleSubtitle(track.index)}
                                        >
                                            {track.label} {track.language ? `(${track.language})` : ''}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <button className="control-btn speed-toggle-btn" style={{ fontSize: '1.1rem', fontWeight: 600 }} onClick={() => { setShowSpeedMenu(!showSpeedMenu); setShowSubMenu(false); }} title="Playback Speed">
                            {speed}x <MdSpeed style={{ marginLeft: '4px', fontSize: '1.4rem' }}/>
                        </button>

                        {showSpeedMenu && (
                            <div className="speed-menu">
                                {[0.5, 1, 1.25, 1.5, 2].map(rate => (
                                    <button 
                                        key={rate} 
                                        className={`speed-option ${speed === rate ? 'active' : ''}`}
                                        onClick={() => changeSpeed(rate)}
                                    >
                                        {rate === 1 ? 'Normal' : `${rate}x`}
                                    </button>
                                ))}
                            </div>
                        )}

                        <button className="control-btn" onClick={toggleFullscreen} title="Fullscreen">
                            {isFullscreen ? <MdFullscreenExit /> : <MdFullscreen />}
                        </button>
                    </div>
                </div>
            </div>
        </>
      )}
    </div>
  );
}
