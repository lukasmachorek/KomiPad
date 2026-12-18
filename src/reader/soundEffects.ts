import { createAudioPlayer, AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

// Bundled soft paper page-turn WAV asset
const PAGE_TURN_ASSET = require('../../assets/sounds/page_turn.wav');

let sharedPlayer: AudioPlayer | null = null;

function getOrCreatePlayer(): AudioPlayer | null {
  try {
    if (!sharedPlayer) {
      sharedPlayer = createAudioPlayer(PAGE_TURN_ASSET);
      sharedPlayer.volume = 0.35;
    }
    return sharedPlayer;
  } catch {
    return null;
  }
}

export function playPageTurnFeedback(options: { sound: boolean; haptics: boolean }) {
  if (options.haptics) {
    void Haptics.selectionAsync().catch(() => {});
  }
  if (options.sound) {
    try {
      const player = getOrCreatePlayer();
      if (player) {
        player.seekTo(0);
        player.play();
      }
    } catch {
      // Ignore audio errors on simulator/headless devices
    }
  }
}

export function playBookmarkHaptic(enabled: boolean) {
  if (!enabled) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function releaseSoundEffects() {
  if (sharedPlayer) {
    try {
      sharedPlayer.remove();
      sharedPlayer.release();
    } catch {
      // Ignore cleanup errors
    }
    sharedPlayer = null;
  }
}
