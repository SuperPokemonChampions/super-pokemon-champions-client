import { Config, PS } from "./client-main";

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

type YouTubePlayer = {
	playVideo(): void;
	pauseVideo(): void;
	seekTo(seconds: number, allowSeekAhead: boolean): void;
	setVolume(volume: number): void;
	destroy(): void;
};

let youtubeAPI: Promise<any> | null = null;
function loadYouTubeAPI(): Promise<any> {
	const browser = window as any;
	if (browser.YT?.Player) return Promise.resolve(browser.YT);
	if (youtubeAPI) return youtubeAPI;
	youtubeAPI = new Promise((resolve, reject) => {
		const previous = browser.onYouTubeIframeAPIReady;
		browser.onYouTubeIframeAPIReady = () => {
			if (typeof previous === 'function') previous();
			resolve(browser.YT);
		};
		const script = document.createElement('script');
		script.src = 'https://www.youtube.com/iframe_api';
		script.onerror = () => reject(new Error('YouTube player could not be loaded'));
		document.head.appendChild(script);
	});
	return youtubeAPI;
}

/** A visible YouTube player, governed by the same active-battle and mute rules as other BGM. */
export class YouTubeBattleBGM extends BattleBGM {
	player: YouTubePlayer | null = null;
	panel: HTMLDivElement | null = null;
	ready = false;
	loading = false;
	destroyed = false;
	constructor() { super('youtube:3pPR6IOV7Rg', 0, 0); }
	override actuallyResume() {
		if (this !== BattleSound.currentBgm() || this.destroyed) return;
		if (this.panel) this.panel.style.display = '';
		if (this.player && this.ready) {
			this.player.setVolume(BattleSound.bgmVolume);
			if (this.willRewind) this.player.seekTo(0, true);
			this.willRewind = false;
			if (!this.isActuallyPlaying) this.player.playVideo();
			this.isActuallyPlaying = true;
			return;
		}
		if (this.loading) return;
		this.loading = true;
		const panel = document.createElement('div');
		panel.className = 'champions-battle-music';
		panel.style.cssText = 'position:fixed;right:8px;bottom:60px;width:200px;z-index:1000;background:#222;color:white;padding:4px;';
		const label = document.createElement('div');
		label.textContent = 'Battle music — press play if needed';
		const mount = document.createElement('div');
		panel.append(label, mount);
		document.body.appendChild(panel);
		this.panel = panel;
		void loadYouTubeAPI().then(YT => {
			if (this.destroyed) return;
			this.player = new YT.Player(mount, {
				width: 200, height: 200, videoId: '3pPR6IOV7Rg',
				playerVars: {autoplay: 1, controls: 1, playsinline: 1, loop: 1, playlist: '3pPR6IOV7Rg'},
				events: {
					onReady: () => {
						this.ready = true;
						if (this.isPlaying && this === BattleSound.currentBgm()) this.actuallyResume();
						else this.player?.pauseVideo();
					},
					onStateChange: (event: {data: number}) => {
						if (event.data === 0 && this.isPlaying && this === BattleSound.currentBgm()) {
							this.player?.seekTo(0, true);
							this.player?.playVideo();
						}
					},
					onError: () => {
						label.textContent = 'Video unavailable here. Open the YouTube link to listen.';
						const link = document.createElement('a');
						link.href = 'https://www.youtube.com/watch?v=3pPR6IOV7Rg';
						link.target = '_blank';
						link.rel = 'noopener noreferrer';
						link.textContent = 'Open battle music';
						panel.appendChild(link);
					},
				},
			});
		}).catch(() => {
			label.textContent = 'Music unavailable. Open the YouTube link to listen.';
			const link = document.createElement('a');
			link.href = 'https://www.youtube.com/watch?v=3pPR6IOV7Rg';
			link.target = '_blank';
			link.rel = 'noopener noreferrer';
			link.textContent = 'Open battle music';
			panel.appendChild(link);
		});
	}
	override actuallyPause() {
		this.isActuallyPlaying = false;
		if (this.ready) this.player?.pauseVideo();
		if (this.panel) this.panel.style.display = 'none';
	}
	override destroy() {
		this.destroyed = true;
		this.player?.destroy();
		this.player = null;
		this.panel?.remove();
		this.panel = null;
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
	loadYouTubeBgm(replaceBGM?: BattleBGM | null) {
		if (replaceBGM) replaceBGM.destroy();
		const bgm = new YouTubeBattleBGM();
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
