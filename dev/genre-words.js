// Unwip - common fantasy, LitRPG and progression words that ordinary dictionaries miss (mana, qi, grimoire, respawn…).
// Our own list (owner, 26 Dec: "things like essence, mana, Chi/Ki"). Ordinary genre words only: no names and nothing
// from anyone's book or game. Used by the leftovers check, by autocorrect (so it never "fixes" one) and, on a PC or Mac,
// taught to the spellchecker so they get no red line. Lower case. "+" at the end also adds the plural.
window.UnwipGenreWords = (function () {
  'use strict';
  const LIST = `
    mana aether aetheric aetherial aether+ ki qi chi chakra+ essence+ dao dantian+ meridian+ tribulation+ cultivator+ sect+ jianghu wuxia xianxia
    mage+ archmage+ battlemage+ warmage+ spellcaster+ spellcasting spellblade+ spellbook+ spellwork spellsword+ pyromancer+ cryomancer+
    geomancer+ aeromancer+ hydromancer+ electromancer+ chronomancer+ necromancer+ necromantic technomancer+ bloodmancer+ shadowmancer+
    pyromancy cryomancy geomancy aeromancy hydromancy chronomancy technomancy runecraft runecrafting runesmith+ runework
    grimoire+ sigil+ glyph+ rune+ leyline+ spellfire hellfire witchfire wyrmfire arcana arcanist+ arcanum artificer+ enchanter+ enchantress enchantresses
    manastone+ soulstone+ bloodstone+ runestone+ spiritstone+ lorekeeper+ loremaster+ swordmaster+ blademaster+ weaponmaster+ beastmaster+
    swordsmanship spearman spearmen swordmage+ paladin+ cleric+ berserker+ ranger+ rogue+ warlock+ druid+ druidic shaman+ shamanic
    orc+ orcish orcs' ogre+ goblin+ hobgoblin+ goblinoid+ kobold+ gnoll+ gnome+ gnomish dwarf dwarves dwarven elf elves elven elvish halfling+ dryad+ naiad+
    drow tiefling+ dragonkin dragonborn drake+ wyvern+ wyrm+ wyrmling+ dragonling+ draconic lich liches lichdom ghoul+ wight+ wraith+ revenant+ banshee+
    golem+ gargoyle+ basilisk+ manticore+ chimera+ hydra+ griffin+ gryphon+ hippogriff+ direwolf direwolves dire warg+ werewolf werewolves werebear+
    lycanthrope+ lycanthropy vampiric undead undeath demonkin demoness demonesses succubus succubi incubus incubi imp+ familiar+ homunculus homunculi
    catgirl+ catfolk foxkin beastkin beastfolk lizardfolk lizardman lizardmen ratkin merfolk
    dungeon+ dungeoneer+ dungeoneering delver+ delve+ miniboss minibosses boss bosses mob+ respawn+ respawned respawning spawn+ despawn+ despawned despawning
    aggro aggroed aggroing kiting tank+ tanking dps crit+ critted critting proc procs procced proccing nerf+ nerfed nerfing buff+ buffed buffing debuff+ debuffed
    debuffing cooldown+ hitbox hitboxes hitpoint+ statline+ stat+ levelled leveled leveling levelling multiclass multiclassed multiclassing subclass subclasses
    respec respecced respeccing prestige loot+ looted looting lootbox lootboxes backpack+ inventory inventories npc npcs pvp pve mmo mmos mmorpg mmorpgs
    rpg rpgs litrpg gamelit isekai isekaied noob+ newbie+ gamer+ guildmate+ guildmaster+ guildhall+ questline+ sidequest+ questgiver+ minimap+ hud huds
    waypoint+ savepoint+ safezone+ overworld underworld netherworld nether spiritbound soulbound soulbind lifesteal manapool+
    hp mp sp xp exp str agi dex con vit int wis cha luk lvl lvls lv atk def spd hps mps
    greatsword+ longsword+ shortsword+ broadsword+ warhammer+ battleaxe+ greataxe+ warbow+ longbow+ shortbow+ glaive+ halberd+ bardiche+ falchion+ scimitar+
    katana+ wakizashi naginata kunai shuriken gauntlet+ greaves vambrace+ pauldron+ bracer+ cuirass cuirasses gambeson+ chainmail mithril mythril adamantine
    adamantium orichalcum elixir+ alchemic healer+ tincture+ poultice+ telekinetic telekinetically telekinesis telepath+ pyrokinesis levitate+ levitated
    realmgate+ portal+ demiplane+ demigod+ demigoddess godling+ godhood ascendant+ ascendancy archon+ seraph seraphim archdemon+ archangel+ archfiend+ archlich
    overlord+ warlord+ warband+ warcamp+ throneroom+ stronghold+ outrider+ innkeep+ innkeeper+ barkeep+ barmaid+ stablehand+ stableboy+ smithy smithies
    copper+ coppers silvers golds platinum coinpurse+ waterskin+ bedroll+ firepit+ torchlight lamplight candlelit moonlit starlit
    bloodline+ birthright+ lifeforce lifeblood soulfire spiritfire shadowstep shadowstepped fireball+ firebolt+ icebolt+ frostbolt+ thunderbolt+ manabolt+
    heartbeat+ inhumanly preternaturally eldritch otherworldly otherworlder+ transmigrated transmigrator+ transmigration reincarnator+ regressor+ awakener+`;
  const out = new Set();
  for (const raw of LIST.split(/\s+/)) {
    if (!raw) continue;
    const plus = raw.endsWith('+'), w = plus ? raw.slice(0, -1) : raw.replace(/'$/, '');
    out.add(w); if (plus) out.add(w + 's');
  }
  return out;
})();
