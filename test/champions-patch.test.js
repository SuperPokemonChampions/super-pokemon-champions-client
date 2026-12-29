const assert = require('assert').strict;
const fs = require('fs');
const vm = require('vm');
global.window = global;
for (const [name, file] of [['BattlePokedex','pokedex'], ['BattleMovedex','moves'], ['BattleItems','items'], ['BattleAbilities','abilities'], ['BattleTypeChart','typechart'], ['BattleTeambuilderTable','teambuilder-tables']]) global[name] = require('../play.pokemonshowdown.com/data/'+file+'.js')[name];
require('../play.pokemonshowdown.com/js/battle-dex-data.js');
require('../play.pokemonshowdown.com/js/battle-dex.js');
vm.runInThisContext(fs.readFileSync(require.resolve('../play.pokemonshowdown.com/js/battle-choices.js'),'utf8'));
vm.runInThisContext(fs.readFileSync(require.resolve('../play.pokemonshowdown.com/js/battle-dex-search.js'),'utf8'));
describe('Champions client patch', () => {
 it('shows the requested move updates from the Champions server data', () => {
  const dex = Dex.mod('champions');
  assert.equal(dex.moves.get('refresh').pp, 8);
  assert.match(dex.moves.get('refresh').desc, /20%/);
  assert.match(dex.moves.get('haze').desc, /stat changes of all active Pokémon/i);
  assert.match(dex.moves.get('haze').shortDesc, /stat changes/i);
  assert.equal(dex.moves.get('lowkick').pp, 16);
  assert.match(dex.moves.get('lowkick').shortDesc, /10% flinch/);
  assert.match(dex.moves.get('confide').shortDesc, /\+0\.5/);
  assert.match(dex.moves.get('hail').shortDesc, /\+0\.5/);
  assert.equal(dex.moves.get('gust').accuracy, true);
  assert.match(dex.moves.get('gust').desc, /stat changes/);
  assert.equal(dex.moves.get('submission').basePower, 110);
  assert.equal(dex.moves.get('twister').basePower, 60);
  for (const id of ['ancientpower', 'ominouswind', 'silverwind']) assert.match(dex.moves.get(id).desc, /blocked or missed/);
 });
 it('shows the new stats, abilities, item, and move details from server data', () => {
  const dex = Dex.mod('champions');
  assert.equal(dex.species.get('articuno').baseStats.spa, 115);
  assert.equal(dex.species.get('dragapult').baseStats.def, 65);
  assert(Object.values(dex.species.get('dragapult').abilities).includes('Levitate'));
  assert(Object.values(dex.species.get('zapdos').abilities).includes('Lightning Rod'));
  assert.equal(dex.species.get('garchompmegaz').baseStats.spd, 75);
  assert.equal(dex.items.get('combobelt').name, 'Combo Belt');
  assert.equal(dex.moves.get('firefang').basePower, 70);
  assert.match(dex.moves.get('healblock').shortDesc, /0\.5/);
  assert.equal(championsTeamBST(dex, 'Articuno'), 515);
 });
 it('preserves the second item through legacy team storage and text export', () => {
  global.Config = {routes: {client: 'localhost'}};
  global.BattleStatNames = {hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe'};
  global.$ = {trim: value => value.trim()};
  const source = fs.readFileSync(require.resolve('../play.pokemonshowdown.com/js/storage.js'), 'utf8')
   .replace(/Storage\.initialize\(\);\s*$/, '').replace(/if \(!Storage\.bg\.id\) \{\s*Storage\.bg\.load\(\);\s*\}/, '');
  vm.runInThisContext(source);
  const original = [{species: 'Mew', name: 'Mew', item: 'Leftovers', item2: 'Sitrus Berry', ability: 'Synchronize', moves: ['Splash'], evs: {}}];
  const packed = Storage.packTeam(original);
  assert.equal(toID(Storage.unpackTeam(packed)[0].item2), 'sitrusberry');
  assert.equal(toID(Storage.fastUnpackTeam(packed)[0].item2), 'sitrusberry');
  assert.equal(toID(Storage.importTeam(Storage.exportTeam(original))[0].item2), 'sitrusberry');
 });
 it('shows the slot 2 selection in the Super Champions team editor', () => {
  global.Room = {extend: value => value};
  global.Popup = {extend: value => value};
  global.jQuery = () => ({});
  global.BattleLog = {escapeHTML: value => String(value || '')};
  vm.runInThisContext(fs.readFileSync(require.resolve('../play.pokemonshowdown.com/js/client-teambuilder.js'), 'utf8'));
  const room = Object.create(TeambuilderRoom);
  room.curTeam = {format: 'superchampionssingles6v6', gen: 9, dex: Dex.mod('champions')};
  room.getStat = () => 100;
  const html = room.renderSet({species: 'Mew', item: 'Leftovers', item2: 'Sitrus Berry', ability: 'Synchronize', moves: [], evs: {}, nature: 'Hardy'}, 0);
  assert.match(html, /name="item2"/);
  assert.match(html, /value="Sitrus Berry" selected/);
  assert.match(html, /value="Standardite"/);
  const moveScreen = room.renderSet({species: 'Mew', item: 'Leftovers', item2: 'Sitrus Berry', ability: 'Synchronize', moves: [], evs: {}, nature: 'Hardy'}, 0, true);
  assert.doesNotMatch(moveScreen, /name="item2"/);
  room.curSetList = [
   {species: 'Mew', item2: '', moves: ['Splash'], evs: {}},
   {species: 'Pikachu', item2: '', moves: ['Splash'], evs: {}},
  ];
  room.curSet = room.curSetList[0];
  let saved = false;
  room.save = () => { saved = true; };
  const choice = (index, value) => ({currentTarget: {value, closest: () => ({getAttribute: () => String(index)})}});
  room.secondItemChange(choice(1, 'Standardite'));
  assert.equal(room.curSetList[0].item2, '');
  assert.equal(room.curSetList[1].item2, 'Standardite');
  assert.equal(toID(Storage.unpackTeam(room.curTeam.team)[1].item2), 'standardite');
  assert(saved);
  room.curSet = null;
  saved = false;
  room.secondItemChange(choice(0, 'Sitrus Berry'));
  assert.equal(room.curSetList[0].item2, 'Sitrus Berry');
  assert.equal(toID(Storage.unpackTeam(room.curTeam.team)[0].item2), 'sitrusberry');
  assert(saved);
 });
 it('calculates the adjusted BST using selected abilities and moves', () => {
  const dex = Dex.mod('champions');
  assert.equal(championsTeamBST(dex, 'Pikachu'), 280);
  assert.equal(championsTeamBST(dex, 'Palafin', {ability:'Swift Swim'}), 404);
  assert.equal(championsTeamBST(dex, 'Palafin', {ability:'Zero to Hero'}), 544);
  assert.equal(championsTeamBST(dex, 'Zygarde', {ability:'Power Construct'}), 617);
  assert.equal(championsTeamBST(dex, 'Rayquaza', {moves:['Dragon Ascent']}), 600);
  assert.equal(championsTeamBST(dex, 'Slaking'), 287.5);
 });
 it('shows original and adjusted BST in the older Pokémon search', () => {
  global.jQuery = () => ({});
  global.BattleLog = {escapeHTML: value => value};
  vm.runInThisContext(fs.readFileSync(require.resolve('../play.pokemonshowdown.com/js/search.js'),'utf8'));
  const search = Object.create(BattleSearch.prototype);
  search.engine = new DexSearch();
  search.engine.setType('pokemon', 'superchampionssingles6v6', {species:'Palafin', ability:'Zero to Hero', moves:[]});
  const row = search.renderPokemonRow(search.engine.dex.species.get('palafin'), 0, 0, '', '');
  assert.match(row, /champions-bstcol/);
  assert.match(row, /457\/544/);
  search.engine.setType('pokemon', 'superchampionssingles6v6', {species:'Pikachu', ability:'Static', moves:[]});
  const candidate = search.renderPokemonRow(search.engine.dex.species.get('palafin'), 0, 0, '', '');
  assert.match(candidate, /457\/544/);
  const charizard = search.renderPokemonRow(search.engine.dex.species.get('charizard'), 0, 0, '', '');
  assert.match(charizard, /534\/450/);
  const itemRow = search.renderItemRow(search.engine.dex.items.get('sitrusberry'), 0, 0, '', '');
  assert.match(itemRow, /Item slot 2 only/);
 });
 it('describes Ancient Power consistently with its battle effect', () => {
  const move = Dex.mod('champions').moves.get('ancientpower');
  assert.match(move.shortDesc, /10%/);
  assert.match(move.shortDesc, /by 2/);
  assert.match(move.desc, /10% chance/);
  assert.match(move.desc, /by 2 stages/);
 });
 it('shows the December move, item, and Mega Steelix data', () => {
  const dex = Dex.mod('champions');
  for (const [id, accuracy] of [['darkvoid',90],['grasswhistle',90],['hypnosis',90],['lovelykiss',90],['sleeppowder',90],['sing',90],['spore',95],['yawn',95]]) {
   assert.equal(dex.moves.get(id).accuracy, accuracy, id);
   assert.equal(dex.moves.get(id).pp, 8, id);
  }
  assert.equal(dex.moves.get('lovelykiss').type, 'Ice');
  assert.equal(dex.moves.get('powerwhip').basePower, 110);
  assert.equal(dex.moves.get('acrobatics').basePower, 50);
  assert(dex.items.get('shinepowder').exists);
  assert.equal(dex.items.get('shinepowder').spritenum, dex.items.get('brightpowder').spritenum);
  assert.equal(dex.species.get('steelixmega').abilities['1'], 'Sheer Force');
  const search = new DexSearch();
  search.setType('ability', 'superchampionssingles6v6', {species:'Steelix', item:'Steelixite'});
  assert(search.typedSearch.getBaseResults().some(row => row[0] === 'html' && /Sheer Force/.test(row[1])));
 });
 it('shows the new item, Paradox abilities, move effects, and timing', () => {
  const dex = Dex.mod('champions');
  assert(dex.items.get('masterbelt').exists);
  assert.equal(dex.items.get('masterbelt').spritenum, dex.items.get('expertbelt').spritenum);
  assert.equal(dex.species.get('ironbundle').abilities['1'], 'Pressure');
  assert.equal(dex.species.get('gougingfire').abilities['1'], 'Pressure');
  assert.equal(dex.moves.get('fakeout').basePower, 60);
  assert.equal(dex.moves.get('psybeam').basePower, 85);
  assert.match(dex.moves.get('growl').desc, /\+0\.5/);
 });
 it('lists legal older-generation moves for Charizard and Calyrex', () => {
  for (const [species, move] of [['charizard', 'dragonrage'], ['calyrex', 'astralbarrage'], ['calyrexshadow', 'astralbarrage'], ['zoroark', 'psychicfangs']]) {
   const search = new DexSearch('move', 'superchampionssingles6v6', species);
   assert(search.typedSearch.canLearn(species, move), species + ': ' + move);
   assert(search.typedSearch.getBaseResults().some(row => row[0] === 'move' && row[1] === move), species + ': ' + move);
  }
 });
 it('shows the new Aromatherapy and Poison Sting learnsets in the move picker', () => {
  for (const [species, move] of [['treecko', 'aromatherapy'], ['gengar', 'poisonsting'], ['oddish', 'poisonsting'], ['venusaur', 'poisonsting']]) {
   const search = new DexSearch('move', 'superchampionssingles6v6', species);
   assert(search.typedSearch.canLearn(species, move), species + ': ' + move);
   assert(search.typedSearch.getBaseResults().some(row => row[0] === 'move' && row[1] === move), species + ': ' + move);
  }
 });
 it('shows the base ability selection for Charizardite X', () => {
  const search = new DexSearch();
  search.setType('ability', 'superchampionssingles6v6', {species: 'Charizard', item: 'Charizardite X'});
  const rows = search.typedSearch.getBaseResults();
  assert(rows.some(([type, text]) => type === 'html' && /Solar Power.*Levitate/.test(text)));
  assert(rows.some(([type, id]) => type === 'ability' && id === 'solarpower'));
 });
 it('shows current stat, ability and PP data from the server', () => {
  const dex = Dex.mod('champions');
  assert.deepEqual(dex.species.get('gengar').abilities, {0: 'Cursed Body', 1: 'Levitate'});
  assert.equal(dex.species.get('scyther').baseStats.spa, 50);
  assert.equal(dex.species.get('pikachu').baseStats.spe, 100);
  for (const [id, pp] of Object.entries({revivalblessing: 1, sketch: 1, encore: 8, closecombat: 8, recover: 5, earthquake: 12, icebeam: 16, shadowball: 16, tackle: 20})) {
   assert.equal(dex.moves.get(id).pp, pp, id);
   assert.equal(dex.moves.get(id).noPPBoosts, true, id);
  }
 });
 it('shows Taunt as legal in the actual Clodsire move picker', () => {
  const search = new DexSearch('move', 'superchampionssingles6v6', 'clodsire');
  const moves = search.typedSearch.getBaseResults();
  assert(moves.some(row => row[0] === 'move' && row[1] === 'taunt'));
  assert(search.typedSearch.canLearn('clodsire', 'taunt'));
  assert(!search.typedSearch.canLearn('clodsire', 'spore'));
 });
 it('includes universal Taunt in every generated Champions learnset', () => {
  for (const [species, learnset] of Object.entries(BattleTeambuilderTable.champions.learnsets)) {
   assert(learnset.taunt?.includes('9'), species);
  }
 });
 it('describes Parting Shot and Shadow Tag effects without substituting PP', () => {
  const dex = Dex.mod('champions');
  const move = dex.moves.get('partingshot');
  assert.equal(move.pp, 8);
  assert.equal(move.noPPBoosts, true);
  assert.match(move.shortDesc, /Atk and Sp\. Atk by 2/);
  assert.match(move.desc, /Attack and Special Attack by 2 stages/);
  assert(!/\bPP\b/.test(move.shortDesc + move.desc));
  assert.match(dex.abilities.get('shadowtag').shortDesc, /2 turns/);
 });
 it('shows exact PP, power and accuracy from Champions overrides', () => {
  const dex = Dex.mod('champions');
  for (const [id,pp] of [['airslash',12],['bodyslam',12],['bind',12],['metalclaw',16],['return',16],['dragonrage',8],['seismictoss',8]]) {
   const move = dex.moves.get(id); assert.equal(move.pp, pp, id); assert.equal(move.noPPBoosts, true, id);
  }
  assert.equal(dex.moves.get('lastresort').accuracy,90);
  assert.equal(dex.moves.get('overheat').basePower,110);
  assert.match(dex.moves.get('seismictoss').desc, /No Guard/);
  assert.match(dex.abilities.get('noguard').desc, /Seismic Toss/);
 });
 it('includes Standardite and Fairy Hidden Power', () => {
  const dex = Dex.mod('champions'); assert(dex.items.get('standardite').exists); assert.equal(dex.moves.get('hiddenpowerfairy').type,'Fairy');
 });
 it('keeps Dodge preference through waiting, switching, and exhausted requests', () => {
  for (const request of [{requestType:'wait'},{requestType:'switch',forceSwitch:[true],side:{pokemon:[]}},{requestType:'move',active:[{canDodge:0}],side:{pokemon:[]}}]) {
   const choices = new BattleChoiceBuilder(request,true); assert(choices.dodgeEnabled); assert(!choices.current.dodge);
  }
  const request={requestType:'move',active:[{canDodge:2}],side:{pokemon:[]}};
  assert(new BattleChoiceBuilder(request,true).current.dodge);
  assert(!new BattleChoiceBuilder(request,false).dodgeEnabled);
 });
});
