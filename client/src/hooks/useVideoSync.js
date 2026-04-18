import { useEffect, useRef } from 'react';

export const useVideoSync = (socket, videoRef, videoSrc) => {
  const isUpdatingFromServer = useRef(false);

  useEffect(() => {
    if (!socket || !videoRef.current || !videoSrc) return;

    // Listen to continuous state updates from server
    const handleStateUpdate = (state) => {
      isUpdatingFromServer.current = true;
      const video = videoRef.current;
      if (!video) return;

      if (state.playbackRate && video.playbackRate !== state.playbackRate) {
        video.playbackRate = state.playbackRate;
      }

      const drift = Math.abs(video.currentTime - state.currentTime);
      // Soft drift check: if drift > 0.5s, reposition
      if (drift > 0.5) {
        video.currentTime = state.currentTime;
      }

      if (state.isPlaying && video.paused) {
        video.play().catch(console.error);
      } else if (!state.isPlaying && !video.paused) {
        video.pause();
      }
      setTimeout(() => { isUpdatingFromServer.current = false; }, 200);
    };

    // Forced correction if drift gets too large
    const handleCorrection = (state) => {
      isUpdatingFromServer.current = true;
      if (videoRef.current) {
        videoRef.current.currentTime = state.canonicalTime;
        if (state.isPlaying && videoRef.current.paused) {
            videoRef.current.play().catch(console.error);
        }
        if (!state.isPlaying && !videoRef.current.paused) {
            videoRef.current.pause();
        }
      }
      setTimeout(() => { isUpdatingFromServer.current = false; }, 200);
    };

    socket.on('video:state-update', handleStateUpdate);
    socket.on('sync:correction', handleCorrection);

    return () => {
      socket.off('video:state-update', handleStateUpdate);
      socket.off('sync:correction', handleCorrection);
    };
  }, [socket, videoRef, videoSrc]);

  // Regular check heartbeat
  useEffect(() => {
    const interval = setInterval(() => {
      if (socket && videoRef.current && videoSrc) {
        socket.emit('sync:check', { clientTime: videoRef.current.currentTime });
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [socket, videoRef, videoSrc]);

  const handlePlay = () => {
    if (isUpdatingFromServer.current || !socket || !videoRef.current) return;
    socket.emit('video:play', { currentTime: videoRef.current.currentTime });
  };

  const handlePause = () => {
    if (isUpdatingFromServer.current || !socket || !videoRef.current) return;
    socket.emit('video:pause', { currentTime: videoRef.current.currentTime });
  };

  const handleSeeked = () => {
    if (isUpdatingFromServer.current || !socket || !videoRef.current) return;
     // Add slight delay to allow seeking to finish updating time accurately
    setTimeout(() => {
        if(videoRef.current) {
             socket.emit('video:seek', { currentTime: videoRef.current.currentTime });
        }
    }, 50);
  };

  const handleRateChange = () => {
    if (isUpdatingFromServer.current || !socket || !videoRef.current) return;
    socket.emit('video:ratechange', { 
      playbackRate: videoRef.current.playbackRate,
      currentTime: videoRef.current.currentTime 
    });
  };

  return { handlePlay, handlePause, handleSeeked, handleRateChange };
};
