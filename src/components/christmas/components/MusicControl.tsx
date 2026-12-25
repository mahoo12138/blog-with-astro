import { Volume2, VolumeX } from 'lucide-react';

interface MusicControlProps {
  isPlaying: boolean;
  onToggle: () => void;
}

export function MusicControl({ isPlaying, onToggle }: MusicControlProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isPlaying}
      aria-label={isPlaying ? 'Pause Christmas music' : 'Play Christmas music'}
      className="xmas-dock-btn xmas-music-btn"
    >
      {isPlaying ? (
        <Volume2 className="xmas-icon-md xmas-icon-gold" aria-hidden="true" />
      ) : (
        <VolumeX className="xmas-icon-md xmas-icon-muted" aria-hidden="true" />
      )}
      <span>{isPlaying ? 'Music On' : 'Music Off'}</span>
    </button>
  );
}
