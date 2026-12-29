import { Config, PS } from "./client-main";
import type { Battle } from './battle';

export class BattleBGM {
	/**
	 * May be shared with other BGM objects: every battle has its own BattleBGM
	 * object, but two battles with the same music will have the same HTMLAudioElement
	 * object.
	 */
	sound?: HTMLAudioElement;
	url: string;
	timer: number | undefined = undefined;
	loopstart: number;
	loopend: number;
	/**
	 * When multiple battles with BGM are open, they will be `isPlaying`, but only the
	 * first one will be `isActuallyPlaying`. In addition, muting volume or setting
	 * BGM volume to 0 will set `isActuallyPlaying` to false.
	 */
	isPlaying = false;
	isActuallyPlaying = false;
	/**
	 * The sound should be rewound when it next plays.
	 */
	willRewind = true;
	constructor(url: string, loopstart: number, loopend: number) {
		this.url = url;
		this.loopstart = loopstart;
		this.loopend = loopend;
	}
	play() {
		this.willRewind = true;
		this.resume();
	}
	resume() {
		this.isPlaying = true;
		this.actuallyResume();
	}
	pause() {
		this.isPlaying = false;
		this.actuallyPause();
		BattleBGM.update();
	}
	stop() {
		this.pause();
		this.willRewind = true;
	}
	destroy() {
		BattleSound.deleteBgm(this);
		this.pause();
	}

	actuallyResume() {
		if (this !== BattleSound.currentBgm()) return;
		if (this.isActuallyPlaying) return;

		if (!this.sound) this.sound = BattleSound.getSound(this.url);
		if (!this.sound) return;
		if (this.willRewind) this.sound.currentTime = 0;
		this.willRewind = false;
		this.isActuallyPlaying = true;
		this.sound.volume = BattleSound.bgmVolume / 100;
		this.sound.play();
		this.updateTime();
	}
	actuallyPause() {
		if (!this.isActuallyPlaying) return;
		this.isActuallyPlaying = false;
		this.sound!.pause();
		this.updateTime();
	}
	/**
	 * Handles the hard part of looping the sound
	 */
	updateTime() {
		clearTimeout(this.timer);
		this.timer = undefined;
		if (this !== BattleSound.currentBgm()) return;
		if (!this.sound) return;

		const progress = this.sound.currentTime * 1000;
		if (progress > this.loopend - 1000) {
			this.sound.currentTime -= (this.loopend - this.loopstart) / 1000;
		}

		this.timer = setTimeout(() => {
			this.updateTime();
		}, Math.max(this.loopend - progress, 1));
	}

	static update() {
		const current = BattleSound.currentBgm();
		for (const bgm of BattleSound.bgm) {
			if (bgm.isPlaying) {
				if (bgm === current) {
					bgm.actuallyResume();
				} else {
					bgm.actuallyPause();
				}
			}
		}
	}
}

const CHAMPIONS_TRACKS = [
	'battle-anime.mp3', 'battle-sinnoh-gym.mp3', 'battle-hoenn-heroes.mp3', 'battle-elite-four.mp3',
	'battle-johto-victory.mp3', 'battle-johto-trainer.mp3', 'battle-trip.mp3', 'battle-unova-gym.mp3',
	'battle-side-of-paradise.mp3', 'battle-free-for-all.mp3', 'battle-galar-guitar.mp3', 'battle-nerve-wracking.mp3',
	'battle-get-pokemon.mp3', 'battle-raid.mp3', 'battle-scramble.mp3', 'battle-absolute-death.mp3',
	'battle-magmar.mp3', 'battle-ost-track-17.mp3', 'battle-opening-16.mp3', 'battle-season-15.mp3',
	'battle-black-white-opening.mp3', 'battle-sinnoh-victors.mp3', 'battle-dp-dimension.mp3', 'battle-galactic-battles.mp3',
	'battle-frontier.mp3', 'battle-advanced-battle.mp3', 'battle-advanced-challenge.mp3', 'battle-advanced.mp3',
	'battle-master-quest.mp3', 'battle-johto-champions-opening.mp3', 'battle-johto-journeys-opening.mp3',
	'battle-orange-islands.mp3', 'battle-opening-1.mp3', 'battle-team-aqua-magma.mp3', 'battle-real-vs-copy.mp3',
	'battle-johto-champion.mp3', 'battle-team-rocket.mp3', 'battle-cause-for-alarm.mp3', 'battle-johto-wild.mp3',
	'battle-who-is-stronger.mp3', 'battle-kanto-trainer-remix.mp3',
];

export function championsMusicState(battle: Battle) {
	const hasActive = battle.sides?.some(side => side?.active.some(pokemon => !!pokemon));
	const started = battle.turn >= 1 || (battle.turn === 0 && !!hasActive);
	const danger = !!battle.myPokemon && !!battle.mySide?.active.some(pokemon =>
		!!pokemon && pokemon.side === battle.mySide && !pokemon.fainted && pokemon.hp > 0 && pokemon.maxhp > 0 && pokemon.hp * 10 <= pokemon.maxhp
	);
	return {started, danger};
}

/** Audio-only battle playlist, with an independent critical-health track for this battle. */
export class ChampionsBattleBGM extends BattleBGM {
	private music = document.createElement('audio');
	private critical = document.createElement('audio');
	private tracks: string[] = [];
	private lastTrack = '';
	private danger = false;
	private destroyed = false;
	private retryButton: HTMLButtonElement | null = null;
	constructor() {
		super('champions:playlist', 0, 0);
		this.critical.src = '/champions-audio/critical-health.mp3';
		this.critical.loop = true;
		this.music.addEventListener('ended', this.nextTrack);
		this.nextTrack();
	}
	private nextTrack = () => {
		if (this.destroyed) return;
		if (!this.tracks.length) {
			this.tracks = CHAMPIONS_TRACKS.slice();
			for (let i = this.tracks.length - 1; i > 0; i--) {
				const j = Math.floor(Math.random() * (i + 1));
				[this.tracks[i], this.tracks[j]] = [this.tracks[j], this.tracks[i]];
			}
			if (this.tracks.length > 1 && this.tracks[this.tracks.length - 1] === this.lastTrack) {
				[this.tracks[0], this.tracks[this.tracks.length - 1]] = [this.tracks[this.tracks.length - 1], this.tracks[0]];
			}
		}
		this.lastTrack = this.tracks.pop()!;
		this.music.src = `/champions-audio/${this.lastTrack}`;
		if (this.isPlaying && !this.danger && this === BattleSound.currentBgm()) this.playAudio(this.music);
	};
	private playAudio(audio: HTMLAudioElement) {
		audio.volume = BattleSound.bgmVolume / 100;
		void audio.play().then(() => {
			this.retryButton?.remove();
			this.retryButton = null;
		}).catch(() => {
			if (this.destroyed || !this.isPlaying || this !== BattleSound.currentBgm() || audio !== (this.danger ? this.critical : this.music)) return;
			this.isActuallyPlaying = false;
			if (this.retryButton) return;
			const button = document.createElement('button');
			button.type = 'button';
			button.textContent = 'Play battle music';
			button.style.cssText = 'position:fixed;right:8px;bottom:60px;z-index:1000';
			button.addEventListener('click', () => this.actuallyResume());
			document.body.appendChild(button);
			this.retryButton = button;
		});
	}
	setDanger(danger: boolean) {
		if (this.danger === danger) return;
		this.danger = danger;
		this.music.pause();
		this.critical.pause();
		if (danger) this.critical.currentTime = 0;
		this.isActuallyPlaying = false;
		if (this.isPlaying) this.actuallyResume();
	}
	override actuallyResume() {
		if (this !== BattleSound.currentBgm() || this.destroyed) return;
		const audio = this.danger ? this.critical : this.music;
		audio.volume = BattleSound.bgmVolume / 100;
		if (this.isActuallyPlaying) return;
		if (this.willRewind) { this.music.currentTime = 0; this.critical.currentTime = 0; }
		this.willRewind = false;
		this.isActuallyPlaying = true;
		this.playAudio(audio);
	}
	override actuallyPause() {
		this.music.pause();
		this.critical.pause();
		this.isActuallyPlaying = false;
		this.retryButton?.remove();
		this.retryButton = null;
	}
	override destroy() {
		this.destroyed = true;
		this.music.removeEventListener('ended', this.nextTrack);
		this.actuallyPause();
		this.music.removeAttribute('src');
		this.critical.removeAttribute('src');
		super.destroy();
	}
}

export const BattleSound = new class {
	soundCache: { [url: string]: HTMLAudioElement | undefined } = {};

	bgm: BattleBGM[] = [];

	// options
	effectVolume = 50;
	bgmVolume = 50;
	muted = false;

	getSound(url: string) {
		if (!window.HTMLAudioElement) return;
		if (this.soundCache[url]) return this.soundCache[url];
		try {
			const sound = document.createElement('audio');
			sound.src = `https://${Config.routes.client}/${url}`;
			sound.volume = this.effectVolume / 100;
			this.soundCache[url] = sound;
			return sound;
		} catch {}
	}

	playEffect(url: string) {
		this.playSound(url, this.muted ? 0 : this.effectVolume);
	}

	playSound(url: string, volume: number) {
		if (!volume) return;
		const effect = this.getSound(url);
		if (effect) {
			effect.volume = volume / 100;
			effect.play();
		}
	}

	/** loopstart and loopend are in milliseconds */
	loadBgm(url: string, loopstart: number, loopend: number, replaceBGM?: BattleBGM | null) {
		if (replaceBGM) {
			replaceBGM.stop();
			this.deleteBgm(replaceBGM);
		}

		const bgm = new BattleBGM(url, loopstart, loopend);
		this.bgm.push(bgm);
		return bgm;
	}
	loadChampionsBgm(replaceBGM?: BattleBGM | null) {
		if (replaceBGM) replaceBGM.destroy();
		const bgm = new ChampionsBattleBGM();
		this.bgm.push(bgm);
		return bgm;
	}
	deleteBgm(bgm: BattleBGM) {
		const soundIndex = BattleSound.bgm.indexOf(bgm);
		if (soundIndex >= 0) BattleSound.bgm.splice(soundIndex, 1);
	}

	currentBgm() {
		if (!this.bgmVolume || this.muted) return false;
		for (const bgm of this.bgm) {
			if (bgm.isPlaying) return bgm;
		}
		return null;
	}

	// setting
	setMute(muted: boolean) {
		muted = !!muted;
		if (this.muted === muted) return;
		this.muted = muted;
		BattleBGM.update();
	}

	loudnessPercentToAmplitudePercent(loudnessPercent: number) {
		// 10 dB is perceived as approximately twice as loud
		let decibels = 10 * Math.log(loudnessPercent / 100) / Math.log(2);
		return 10 ** (decibels / 20) * 100;
	}
	setBgmVolume(bgmVolume: number) {
		this.bgmVolume = this.loudnessPercentToAmplitudePercent(bgmVolume);
		BattleBGM.update();
	}
	setEffectVolume(effectVolume: number) {
		this.effectVolume = this.loudnessPercentToAmplitudePercent(effectVolume);
	}
};

if (typeof PS === 'object') {
	PS.prefs.subscribeAndRun(key => {
		if (!key || key === 'musicvolume' || key === 'effectvolume' || key === 'mute') {
			BattleSound.effectVolume = PS.prefs.effectvolume;
			BattleSound.bgmVolume = PS.prefs.musicvolume;
			BattleSound.muted = PS.prefs.mute;
			BattleBGM.update();
		}
	});
}
