'use strict';
const assert = require('assert').strict;
const fs = require('fs');
const vm = require('vm');

describe('Champions battle music', () => {
	let sounds, state, audios, elements;
	beforeEach(() => {
		audios = [];
		elements = [];
		class FakeAudio {
			constructor() { this.currentTime = 0; this.paused = true; this.listeners = {}; audios.push(this); }
			play() { this.paused = false; return Promise.resolve(); }
			pause() { this.paused = true; }
			addEventListener(name, handler) { this.listeners[name] = handler; }
			removeEventListener(name) { delete this.listeners[name]; }
			removeAttribute(name) { delete this[name]; }
		}
		const document = {
			createElement(tag) {
				if (tag === 'audio') return new FakeAudio();
				return {style:{}, addEventListener() {}, remove() {}};
			},
			body: {appendChild(element) { elements.push(element); }},
		};
		const context = vm.createContext({document, window: {HTMLAudioElement: FakeAudio}, Promise, Math, setTimeout, clearTimeout});
		vm.runInContext(fs.readFileSync(require.resolve('../play.pokemonshowdown.com/js/battle-sound.js'), 'utf8'), context);
		sounds = context.BattleSound;
		state = context.championsMusicState;
	});
	it('starts at battle, not preview, and treats only the player as in danger', () => {
		const mine = {hp:100, maxhp:100, fainted:false};
		const foe = {hp:5, maxhp:100, fainted:false};
		const battle = {turn:0, sides:[{active:[]}, {active:[]}], mySide:{active:[mine]}, myPokemon:[{}]};
		mine.side = battle.mySide;
		assert.equal(state(battle).started, false);
		battle.sides[0].active = [mine];
		battle.sides[1].active = [foe];
		assert.equal(state(battle).started, true);
		assert.equal(state(battle).danger, false);
		mine.hp = 10;
		assert.equal(state(battle).danger, true);
		mine.hp = 11;
		assert.equal(state(battle).danger, false);
		mine.hp = 0; mine.fainted = true;
		assert.equal(state(battle).danger, false);
		mine.hp = 10; mine.fainted = false; battle.myPokemon = null;
		assert.equal(state(battle).danger, false);
	});
	it('shuffles all sixteen tracks, plays the danger track, and honors mute', async () => {
		const bgm = sounds.loadChampionsBgm();
		const [music, critical] = audios;
		assert(music.paused);
		assert.equal(critical.loop, true);
		bgm.resume();
		assert(!music.paused);
		const played = new Set([music.src]);
		for (let i = 0; i < 15; i++) { music.listeners.ended(); played.add(music.src); }
		assert.equal(played.size, 16);
		for (const file of ['battle-side-of-paradise.mp3', 'battle-free-for-all.mp3', 'battle-galar-guitar.mp3', 'battle-nerve-wracking.mp3', 'battle-get-pokemon.mp3', 'battle-raid.mp3', 'battle-scramble.mp3', 'battle-absolute-death.mp3']) {
			assert(played.has(`/champions-audio/${file}`), file);
			assert(fs.statSync(require('path').join(__dirname, '../play.pokemonshowdown.com/champions-audio', file)).size > 0, file);
		}
		const normalTrack = music.src;
		bgm.setDanger(true);
		assert(music.paused);
		assert(!critical.paused);
		assert.match(critical.src, /critical-health\.mp3$/);
		bgm.setDanger(false);
		assert(critical.paused);
		assert(!music.paused);
		assert.equal(music.src, normalTrack);
		sounds.setMute(true);
		assert(music.paused);
		sounds.setMute(false);
		assert(!music.paused);
		bgm.destroy();
		assert(music.paused);
		assert.equal(elements.length, 0);
		await Promise.resolve();
	});
});
