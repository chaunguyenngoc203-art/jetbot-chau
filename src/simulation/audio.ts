/**
 * Procedural Web Audio API sound synthesizer for JetBot simulation.
 * 100% procedural sound synthesis - zero external audio files.
 */

class JetBotAudioSynthesizer {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private motorOsc: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private lidarOsc: OscillatorNode | null = null;
  private lidarGain: GainNode | null = null;
  private lastBeepTime: number = 0;

  private initContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.setupMotorSynth();
        this.setupLidarSynth();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  private setupMotorSynth() {
    if (!this.ctx) return;
    try {
      this.motorOsc = this.ctx.createOscillator();
      this.motorGain = this.ctx.createGain();

      this.motorOsc.type = 'sawtooth';
      this.motorOsc.frequency.setValueAtTime(45, this.ctx.currentTime);

      // Low pass filter to simulate muffled electric gearbox
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, this.ctx.currentTime);

      this.motorGain.gain.setValueAtTime(0, this.ctx.currentTime);

      this.motorOsc.connect(filter);
      filter.connect(this.motorGain);
      this.motorGain.connect(this.ctx.destination);

      this.motorOsc.start();
    } catch (e) {
      console.warn('Audio init warning:', e);
    }
  }

  private setupLidarSynth() {
    if (!this.ctx) return;
    try {
      this.lidarOsc = this.ctx.createOscillator();
      this.lidarGain = this.ctx.createGain();

      this.lidarOsc.type = 'sine';
      // 10Hz rotation rate produces ~600Hz stepper whistle
      this.lidarOsc.frequency.setValueAtTime(620, this.ctx.currentTime);
      this.lidarGain.gain.setValueAtTime(0, this.ctx.currentTime);

      this.lidarOsc.connect(this.lidarGain);
      this.lidarGain.connect(this.ctx.destination);

      this.lidarOsc.start();
    } catch (e) {
      console.warn('Audio lidar init warning:', e);
    }
  }

  public updateMotorSound(linearSpeed: number, angularSpeed: number) {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.motorGain || !this.motorOsc) return;

    const absSpeed = Math.abs(linearSpeed) + Math.abs(angularSpeed) * 0.15;
    const targetFreq = 50 + absSpeed * 220; // 50Hz idle to 270Hz high speed
    const targetVol = absSpeed > 0.01 ? Math.min(0.12, absSpeed * 0.25) : 0;

    const now = this.ctx.currentTime;
    this.motorOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
    this.motorGain.gain.setTargetAtTime(targetVol, now, 0.05);
  }

  public setLidarRunning(running: boolean) {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.lidarGain) return;

    const targetVol = running ? 0.03 : 0;
    this.lidarGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.2);
  }

  public triggerProximityBeep(distance: number) {
    if (this.isMuted || distance > 0.6) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    // Interval scales with distance (closer = faster beeps)
    const interval = Math.max(0.15, distance * 0.8);
    if (now - this.lastBeepTime < interval) return;
    this.lastBeepTime = now;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      // Pitch higher as distance gets critically close
      const pitch = distance < 0.25 ? 1200 : 880;
      osc.frequency.setValueAtTime(pitch, now);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.07);
    } catch {
      // Ignore audio error
    }
  }

  public playClick() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    } catch {}
  }

  public playCheckpointChime(gateIndex = 0) {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const baseFreqs = [523.25, 587.33, 659.25, 783.99];
    const base = baseFreqs[gateIndex % baseFreqs.length];
    try {
      [base, base * 1.25].forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        gain.gain.setValueAtTime(0.08, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.24);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.25);
      });
    } catch {
      // Ignore audio error
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.isMuted && this.motorGain && this.lidarGain && this.ctx) {
      this.motorGain.gain.setValueAtTime(0, this.ctx.currentTime);
      this.lidarGain.gain.setValueAtTime(0, this.ctx.currentTime);
    }
    return this.isMuted;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }
}

export const jetBotAudio = new JetBotAudioSynthesizer();
