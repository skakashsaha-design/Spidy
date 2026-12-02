import * as THREE from 'three';
import {
  AnimalClipName,
  BirdClipName,
  HumanoidClipName,
  getAnimalClips,
  getBirdClips,
  getHumanoidClips,
} from './animationClips';

/**
 * Wraps Three.js AnimationMixer & AnimationAction with smooth crossfading,
 * one-shot action locking, hit-frame timing events, and velocity-synced playback.
 */
export class CharacterAnimator {
  public readonly mixer: THREE.AnimationMixer;
  private actions: Map<HumanoidClipName, THREE.AnimationAction> = new Map();
  private currentBase: HumanoidClipName = 'idle';
  private activeOneShot: HumanoidClipName | null = null;
  private oneShotElapsed = 0;
  private oneShotDuration = 0;
  private hitTriggerTime = 0;
  private hitFired = false;
  private onHitCallback: (() => void) | null = null;

  constructor(root: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(root);
    const clips = getHumanoidClips();
    (Object.keys(clips) as HumanoidClipName[]).forEach((name) => {
      const action = this.mixer.clipAction(clips[name]);
      this.actions.set(name, action);
    });

    const idleAction = this.actions.get('idle')!;
    idleAction.play();

    this.mixer.addEventListener('finished', (e) => {
      const finishedName = e.action.getClip().name as HumanoidClipName;
      if (this.activeOneShot === finishedName) {
        this.activeOneShot = null;
        this.onHitCallback = null;
        const baseAction = this.actions.get(this.currentBase);
        if (baseAction) {
          baseAction.reset().setEffectiveWeight(1).play();
          e.action.crossFadeTo(baseAction, 0.14, true);
        }
      }
    });
  }

  public get isPlayingOneShot(): boolean {
    return this.activeOneShot !== null;
  }

  public get currentClip(): HumanoidClipName {
    return this.activeOneShot || this.currentBase;
  }

  public setBaseState(next: HumanoidClipName, speedScale = 1.0, fadeSec = 0.16): void {
    const targetAction = this.actions.get(next);
    if (!targetAction) return;

    targetAction.timeScale = speedScale;
    if (next === this.currentBase) return;

    const prevAction = this.actions.get(this.currentBase);
    this.currentBase = next;

    if (this.activeOneShot) {
      // Base will blend cleanly once one-shot completes
      return;
    }

    targetAction.reset();
    targetAction.setLoop(THREE.LoopRepeat, Infinity);
    targetAction.clampWhenFinished = false;
    targetAction.setEffectiveWeight(1);
    targetAction.play();

    if (prevAction && prevAction !== targetAction) {
      prevAction.crossFadeTo(targetAction, fadeSec, true);
    }
  }

  public playOneShot(
    clipName: HumanoidClipName,
    options?: {
      fadeIn?: number;
      timeScale?: number;
      hitNormalizedTime?: number;
      onHit?: () => void;
    },
  ): void {
    const nextAction = this.actions.get(clipName);
    if (!nextAction) return;

    const prevName = this.activeOneShot || this.currentBase;
    const prevAction = this.actions.get(prevName);

    this.activeOneShot = clipName;
    this.oneShotElapsed = 0;
    this.oneShotDuration = nextAction.getClip().duration / (options?.timeScale ?? 1);
    this.hitTriggerTime = (options?.hitNormalizedTime ?? 0.45) * this.oneShotDuration;
    this.hitFired = false;
    this.onHitCallback = options?.onHit || null;

    nextAction.reset();
    nextAction.setLoop(THREE.LoopOnce, 1);
    nextAction.clampWhenFinished = true;
    nextAction.timeScale = options?.timeScale ?? 1.0;
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, options?.fadeIn ?? 0.08, false);
    }
  }

  public stopOneShot(fadeSec = 0.12): void {
    if (!this.activeOneShot) return;
    const prevAction = this.actions.get(this.activeOneShot);
    this.activeOneShot = null;
    this.onHitCallback = null;
    const baseAction = this.actions.get(this.currentBase);
    if (baseAction) {
      baseAction.reset().setEffectiveWeight(1).play();
      if (prevAction && prevAction !== baseAction) {
        prevAction.crossFadeTo(baseAction, fadeSec, true);
      }
    }
  }

  public update(dt: number): void {
    this.mixer.update(dt);
    if (this.activeOneShot) {
      this.oneShotElapsed += dt;
      if (!this.hitFired && this.oneShotElapsed >= this.hitTriggerTime) {
        this.hitFired = true;
        const cb = this.onHitCallback;
        this.onHitCallback = null;
        if (cb) cb();
      }
      // Safety guard so a one-shot never hangs past clip end
      if (this.oneShotElapsed > this.oneShotDuration + 0.15) {
        this.stopOneShot(0.12);
      }
    }
  }

  public dispose(): void {
    this.mixer.stopAllAction();
  }
}

export class BirdAnimator {
  public readonly mixer: THREE.AnimationMixer;
  private actions: Map<BirdClipName, THREE.AnimationAction> = new Map();
  private current: BirdClipName = 'bird_fly';

  constructor(root: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(root);
    const clips = getBirdClips();
    (Object.keys(clips) as BirdClipName[]).forEach((name) => {
      this.actions.set(name, this.mixer.clipAction(clips[name]));
    });
    this.actions.get('bird_fly')!.play();
  }

  public setState(next: BirdClipName, timeScale = 1): void {
    const target = this.actions.get(next);
    if (!target) return;
    target.timeScale = timeScale;
    if (next === this.current) return;
    const prev = this.actions.get(this.current);
    this.current = next;
    target.reset().setEffectiveWeight(1).play();
    if (prev && prev !== target) prev.crossFadeTo(target, 0.2, true);
  }

  public update(dt: number): void {
    this.mixer.update(dt);
  }
}

export class AnimalAnimator {
  public readonly mixer: THREE.AnimationMixer;
  private actions: Map<AnimalClipName, THREE.AnimationAction> = new Map();
  private current: AnimalClipName = 'animal_idle';

  constructor(root: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(root);
    const clips = getAnimalClips();
    (Object.keys(clips) as AnimalClipName[]).forEach((name) => {
      this.actions.set(name, this.mixer.clipAction(clips[name]));
    });
    this.actions.get('animal_idle')!.play();
  }

  public setState(next: AnimalClipName, timeScale = 1): void {
    const target = this.actions.get(next);
    if (!target) return;
    target.timeScale = timeScale;
    if (next === this.current) return;
    const prev = this.actions.get(this.current);
    this.current = next;
    target.reset().setEffectiveWeight(1).play();
    if (prev && prev !== target) prev.crossFadeTo(target, 0.18, true);
  }

  public update(dt: number): void {
    this.mixer.update(dt);
  }
}
