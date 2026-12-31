
// ===== Obscure Tales battle simulator — DATA =====
// Weapon table from Obscure Tales v1.0.6 p80. base = damage before might; mm = might multiplier.
export const WEAPONS = {
  unarmed:    {name:'Fists', base:10, mm:1, skill:'brawl', type:'crushing', light:true, natural:true},
  shortsword: {name:'Short sword', base:18, mm:1, skill:'h1', type:'slashing', light:true, metal:true},
  dagger:     {name:'Dagger', base:16, mm:1, skill:'h1', type:'slashing', light:true, thrown:[5,15], metal:true, crIgnoreArmour:true},
  club:       {name:'Club', base:16, mm:1, skill:'h1', type:'crushing', light:true, thrown:[5,15]},
  handaxe:    {name:'Hand axe', base:18, mm:1, skill:'h1', type:'slashing', light:true, thrown:[5,15], metal:true},
  longsword:  {name:'Longsword', base:20, mm:1, skill:'h1', type:'slashing', hh:true, metal:true},
  mace:       {name:'Mace', base:20, mm:1, skill:'h1', type:'crushing', hh:true, metal:true},
  battleaxe:  {name:'Battle axe', base:20, mm:1, skill:'h1', type:'slashing', hh:true, metal:true},
  spear:      {name:'Spear', base:18, mm:1, skill:'h1', type:'piercing', hh:true, metal:true},
  greatsword: {name:'Greatsword', base:22, mm:2, skill:'h2', type:'slashing', twoH:true, metal:true},
  greatclub:  {name:'Great club', base:20, mm:2, skill:'h2', type:'crushing', twoH:true},
  greataxe:   {name:'Great axe', base:22, mm:2, skill:'h2', type:'slashing', twoH:true, metal:true},
  quarterstaff:{name:'Quarterstaff', base:18, mm:2, skill:'h2', type:'crushing', twoH:true, parryBonus:1},
  shortbow:   {name:'Short bow', base:18, mm:1, skill:'proj', type:'piercing', ranged:[30,90], twoH:true, bow:true, ammo:20},
  longbow:    {name:'Longbow', base:20, mm:1, skill:'proj', type:'piercing', ranged:[50,150], twoH:true, bow:true, ammo:20, mightReq:1},
  crossbow:   {name:'Crossbow', base:24, mm:0, skill:'proj', type:'piercing', ranged:[30,90], twoH:true, reload:true, ammo:20},
  javelin:    {name:'Javelin', base:18, mm:1, skill:'thrown', type:'piercing', thrownOnly:[10,30], ammo:3, javelin:true},
  sling:      {name:'Sling', base:18, mm:1, skill:'proj', type:'crushing', ranged:[10,30], ammo:20},
  rock:       {name:'Thrown rock', base:16, mm:1, skill:'thrown', type:'crushing', thrownOnly:[5,15], ammo:6},
  claws:      {name:'Claws', base:18, mm:1, skill:'brawl', type:'slashing', natural:true, claws:true},
  bite:       {name:'Bite', base:20, mm:2, skill:'brawl', type:'piercing', natural:true},
};
export const ARMOUR = {none:0, light:3, medium:5, heavy:7};
export const WEAPON_GROUPS = {swords:['shortsword','longsword','greatsword'], axes:['handaxe','battleaxe','greataxe'], maces:['club','mace','greatclub'], spears:['spear','javelin'], daggers:['dagger'], bows:['shortbow','longbow'], crossbows:['crossbow'], staves:['quarterstaff'], slings:['sling']};
export const SHIELDS = {buckler:{name:'Buckler',mod:0}, heater:{name:'Heater shield',mod:1}, round:{name:'Round shield',mod:1}, kite:{name:'Kite shield',mod:2,large:true}};

// Damage effects table p75-76. cost = damage absorbed. group = stacking family (counts as 1 choice).
export const EFFECTS = [
  {id:'prone', name:'Knocked prone', cost:2},
  {id:'disarmed', name:'Disarmed', cost:2, need:'weapon'},
  {id:'stunned', name:'Stunned (miss next action)', cost:1, stack:99},
  {id:'shieldSplinter', name:'Shield splintered', cost:2, need:'shield'},
  {id:'kitTangled', name:'Kit tangled up', cost:1},
  {id:'baleful', name:'Long term injury (baleful wound)', cost:2, stack:3},
  {id:'knockedFlying', name:'Knocked flying', cost:1},
  {id:'armourDamaged', name:'Armour damaged (-2)', cost:2, stack:99, need:'armour'},
  {id:'concussed', name:'Concussed', cost:4},
  {id:'sprain', name:'Bad sprain (-1 agility)', cost:4, stack:3},
  {id:'torn', name:'Torn muscles (-1 might)', cost:4, stack:3},
  {id:'ko', name:'Knocked out', cost:8},
  {id:'bleeding', name:'Bleeding wound', cost:5},
  {id:'winded', name:'Winded (-2 stamina)', cost:1, stack:3},
  {id:'armWound', name:'Arm wound', cost:6},
  {id:'legWound', name:'Leg wound', cost:6},
  {id:'armBroken', name:'Arm broken', cost:12},
  {id:'armSevered', name:'Arm severed', cost:18},
  {id:'legBroken', name:'Leg broken', cost:12},
  {id:'legSevered', name:'Leg severed', cost:18},
  {id:'scar', name:'Nasty scar', cost:4},
  {id:'equipDamaged', name:'Equipment damaged', cost:2},
  {id:'tempBlind', name:'Temporarily blinded', cost:5},
  {id:'oneEye', name:'Blinded in one eye', cost:10},
  {id:'bothEyes', name:'Blinded in both eyes', cost:15},
  {id:'throat', name:'Throat injury', cost:6},
  {id:'throatSerious', name:'Serious throat injury', cost:12},
  {id:'beheaded', name:'Severed head (fatal)', cost:20},
];

// Combat side effects p8. kind: attack-relevant tags
export const BENEFITS = [
  {id:'invigorated', name:'Invigorated – regain 3 stamina'},
  {id:'goodPosition', name:'Good position – next attack on the foe gets an advantage die'},
  {id:'hinder', name:'Hinder a foe – disadvantage die on their next action'},
  {id:'momentum', name:'Build up momentum – an extra free action'},
  {id:'moreDamage', name:'Increased damage – +4 damage', hitOnly:true},
  {id:'bypassArmour', name:'Bypass armour – no armour on the soak', hitOnly:true},
  {id:'feint', name:'Successful feint – your next attack on them can’t be parried'},
  {id:'chooseDamage', name:'You choose how their damage is taken', hitOnly:true},
];
export const DRAWBACKS = [
  {id:'effort', name:'It takes a lot of effort – lose 3 stamina'},
  {id:'drop', name:'Drop your weapon'},
  {id:'opening', name:'Leave an opening – next attack on you gets an advantage die'},
  {id:'allyWay', name:'Get in an ally’s way – an ally gets a disadvantage die on their next action'},
  {id:'prone', name:'Knocked prone'},
  {id:'pushed', name:'Pushed backwards'},
  {id:'glancing', name:'Glancing blow – 5 less damage', balanceHitOnly:true},
  {id:'freeAttack', name:'Enemy gets a free attack at you'},
];

// ===== SPELLS =====  (basic spells from the rulebook that matter in a fight)
// kind: 'missile' (agi+art vs missile def), 'mind' (int+art vs magic def), 'buff', 'heal', 'react'
export const SPELLS = {
  stoneDiscus:{name:'Stone Discus', art:'geomancy', cost:1, range:a=>10*a, kind:'missile', shieldOk:true, dmg:(c,a)=>20+c.int+a, armour:true, opts:[{id:'dmg3',name:'+3 damage',cost:1,max:9},{id:'extra',name:'Extra discus',cost:1,max:3}], desc:'Hurl a boulder: agility+geomancy vs missile defence, soak 20+Int+Geomancy (armour applies).'},
  earthbind:{name:'Earthbind', art:'geomancy', cost:2, range:a=>5*a, kind:'mind', effect:'earthbound', dur:6, desc:'Int+geomancy vs magic defence: feet stuck — no moving or manoeuvring. Break free: move action + 2 stamina, might vs 10+Int+Geomancy.', opts:[{id:'harder',name:'+2 escape difficulty',cost:1,max:3}]},
  weaponWard:{name:'Weapon Ward', art:'geomancy', cost:1, range:a=>5*a, kind:'react', react:'metal', desc:'Reaction to a metal/stone weapon attack on you or an ally in range: +Geomancy+Int to their defence.'},
  sharpblade:{name:'Sharpblade', art:'geomancy', cost:1, range:()=>1.5, kind:'buff', buff:'sharp', dur:a=>6*a, desc:'Touched metal weapon +1 damage (+1 more per extra mana, max +3), counts as magical.', opts:[{id:'more',name:'+1 damage',cost:1,max:2}], ally:true},
  dullblade:{name:'Dullblade', art:'geomancy', cost:2, range:a=>5*a, kind:'mind', effect:'dull', dur:60, desc:'Int+geomancy vs magic defence: their metal weapon does 2 less damage.'},
  javelinOfFire:{name:'Javelin of Fire', art:'pyromancy', cost:1, range:a=>5*a, kind:'missile', shieldOk:false, dmg:(c,a)=>16+c.int+a, armour:false, fire:true, opts:[{id:'dmg3',name:'+3 damage',cost:1,max:1},{id:'range',name:'+5m range',cost:1,max:2},{id:'extra',name:'Extra javelin',cost:1,max:2}], desc:'Agility+pyromancy vs missile defence (dodge only). Soak 16+Int+Pyromancy, armour doesn’t apply, arcane shielding does.'},
  flameblade:{name:'Flameblade', art:'pyromancy', cost:3, range:()=>1.5, kind:'buff', buff:'flame', dur:a=>6*a, ally:true, desc:'Touched melee weapon sheathed in fire: +3 damage, counts as magical.'},
  brilliantFlash:{name:'Brilliant Flash', art:'pyromancy', cost:2, range:a=>10, kind:'area', radius:a=>2*a, effect:'dazzled', dur:1, desc:'Everyone within 2m×art of a point: Int+pyromancy vs magic defence → vision obscured & distracted for a round.'},
  blisteringMetal:{name:'Blistering Metal', art:'pyromancy', cost:1, range:a=>5*a, kind:'mind', effect:'dropWeapon', desc:'Int+pyromancy vs magic defence: they drop their metal weapon.'},
  stormDart:{name:'Storm Dart', art:'aeromancy', cost:1, range:a=>10*a, kind:'missile', shieldOk:false, dmg:(c,a)=>15+c.int+a, armour:false, lightning:true, opts:[{id:'dmg3',name:'+3 damage',cost:1,max:1},{id:'extra',name:'Extra dart',cost:1,max:2}], desc:'Agility+aeromancy vs missile defence (dodge only). Soak 15+Int+Aeromancy, no armour; metal armour gives a disadvantage die on the soak.'},
  arrowWard:{name:'Arrow Ward', art:'aeromancy', cost:1, range:a=>5*a, kind:'react', react:'missile', desc:'Reaction to a missile attack on you or an ally in range: +Int+Aeromancy to missile defence.'},
  pealOfThunder:{name:'Peal of Thunder', art:'aeromancy', cost:2, range:a=>100*a, kind:'mind', effect:'stun1', desc:'Int+aeromancy vs magic defence: stunned for a round (loses actions) and deafened.'},
  fleetFoot:{name:'Fleet Foot', art:'aeromancy', cost:1, range:()=>0, kind:'buff', buff:'fleet', self:true, dur:a=>60*a, desc:'Self: movement doubles.'},
  iceKnife:{name:'Ice Knife', art:'entropomancy', cost:1, range:a=>5*a, kind:'missile', shieldOk:true, dmg:(c,a)=>16+c.int+a, armour:true, chill:true, opts:[{id:'extra',name:'Extra knife',cost:1,max:3}], desc:'Agility+entropomancy vs missile defence. Soak 16+Int+Entropomancy (armour applies); any damage also drains 2 stamina.'},
  chillWind:{name:'Chill of the North Wind', art:'entropomancy', cost:1, range:a=>10*a, kind:'mind', effect:'chill', desc:'Int+entropomancy vs magic defence: drains 3 stamina (6 on a benefit).', opts:[{id:'more',name:'+2 stamina drain',cost:1,max:3}]},
  graspingShadow:{name:'Grasping Shadow', art:'entropomancy', cost:2, range:a=>10*a, kind:'mind', effect:'heavyEntangle', desc:'Int+entropomancy vs magic defence: heavily entangled by their own shadow.'},
  solesOfIce:{name:'Soles of Ice', art:'entropomancy', cost:1, range:a=>5*a, kind:'mind', effect:'icy', dur:6, desc:'Int+entropomancy vs magic defence: knocked prone; must beat 10+Int+Entropomancy to stand or move.'},
  tremours:{name:'Tremours', art:'entropomancy', cost:1, range:a=>5*a, kind:'mind', effect:'tremours', dur:6, desc:'Int+entropomancy vs magic defence: −1 agility, −1 more per 3 points of success.'},
  weakness:{name:'Weakness', art:'entropomancy', cost:1, range:a=>5*a, kind:'mind', effect:'weakness', dur:6, desc:'Int+entropomancy vs magic defence: −1 might, −1 more per 3 points of success.'},
  flickeringImages:{name:'Flickering Images', art:'illusion', cost:2, range:()=>0, kind:'buff', buff:'flicker', self:true, dur:a=>a, desc:'Self: melee & missile defence +Int+Illusion for art rounds.'},
  illusoryWounds:{name:'Illusory Wounds', art:'illusion', cost:1, range:a=>5*a, kind:'mind', effect:'illusoryWound', desc:'Int+illusion vs magic defence: next time they’re hit they believe they have an arm wound (disadvantage die) for a minute.'},
  acidWhip:{name:'Acid Whip', art:'hydromancy', cost:1, range:()=>0, kind:'buff', buff:'acidWhip', self:true, dur:a=>60*a, desc:'Conjure an acid whip weapon: 13+Int+Hydromancy damage, armour doesn’t apply.'},
  torrent:{name:'Torrent of Water', art:'hydromancy', cost:1, range:a=>10*a, kind:'mind', effect:'torrent', desc:'Int+hydromancy vs magic defence: pushed back by the margin in metres and knocked prone.'},
  slipperyBoots:{name:'Slippery Boots', art:'hydromancy', cost:2, range:a=>5*a, kind:'mind', effect:'slippery', dur:6, desc:'Int+hydromancy vs magic defence: every move or manoeuvre risks a fall unless they beat 10+Int+Hydromancy.'},
  bewilder:{name:'Bewilder', art:'enchantment', cost:2, range:a=>5*a, kind:'mind', resist:'spontaneous', effect:'bewildered', dur:6, desc:'Int+enchantment vs magic defence+spontaneous: concussed (−1 action, disadvantage on Int checks).'},
  callOfSlumber:{name:'Call of Slumber', art:'enchantment', cost:4, range:a=>5*a, kind:'mind', resist:'energetic', disadv:2, effect:'asleep', desc:'Int+enchantment vs magic defence+energetic, 2 disadvantage dice mid-battle: falls asleep until hurt or shaken.'},
  spook:{name:'Spook', art:'enchantment', cost:2, range:a=>5*a, kind:'mind', resist:'bold', effect:'afraid', dur:6, desc:'Int+enchantment vs magic defence+bold: afraid of you (frightened on a critical).'},
  unnervingAura:{name:'Unnerving Aura', art:'enchantment', cost:2, range:()=>0, kind:'area', self:true, radius:a=>5*a, resist:'bold', effect:'onEdge', dur:6, enemiesOnly:true, desc:'Foes within 5m×art: Int+enchantment vs magic defence+bold → on edge (afraid on a critical).'},
  foolsRushIn:{name:'Fools Rush In', art:'enchantment', cost:2, range:a=>5*a, kind:'mind', resist:'cautious', effect:'rash', dur:60, desc:'Int+enchantment vs magic defence+cautious: rash — distracted from anyone but the foe they face.'},
  treatLesser:{name:'Treat Lesser Wounds', art:'lifebinding', cost:2, range:()=>1.5, kind:'heal', ally:true, desc:'Touch: Int+Life Binding vs 8+2×heals today; heals the margin in hit points.'},
  staunch:{name:'Staunch Bleeding', art:'lifebinding', cost:1, range:()=>1.5, kind:'staunch', ally:true, desc:'Touch: Int+Life Binding vs 13+2×heals today; stops bleeding.'},
  arcaneShield:{name:'Arcane Shield', art:'shielding', cost:1, range:()=>1.5, kind:'buff', buff:'arcaneShield', ally:true, desc:'Shielding: adds your shielding to magic defence or soak against the next magical effect on them.'},
};
export const ART_NAMES = {geomancy:'Geomancy',pyromancy:'Pyromancy',aeromancy:'Aeromancy',entropomancy:'Entropomancy',illusion:'Illusion',hydromancy:'Hydromancy',enchantment:'Enchantment',lifebinding:'Life Binding',shielding:'Arcane Shielding'};
export const SKILL_NAMES = {h1:'1H Melee',h2:'2H Melee',shield:'Shield',dodge:'Dodge',brawl:'Brawl',thrown:'Thrown',proj:'Projectile',athletics:'Athletics',endurance:'Endurance',intimidate:'Intimidate',persuasion:'Persuasion',shielding:'Arcane Shielding',dispelling:'Dispelling',perception:'Perception',stealth:'Stealth'};

// ===== ROSTER =====
// Characters: a=attributes [might, agility, intellect, presence]; sk=skills; ab=abilities; t=traits (positive pole only:
// bold, mystic(=-sceptical), energetic, vengeful(-forgiving), spontaneous, honest...). w = weapons [key, overrides].
// hp/stm/mana from the character sheets. arm = armour soak, helm, sh = shield.
export const ROSTER = [
 // ---- The Lost Marches pregens ----
 {id:'squire', set:'marches', pc:1, name:'The Gifted Squire', glyph:'GS', a:[1,1,1,0], sk:{shield:2,h1:2,geomancy:1,shielding:1,endurance:1}, ab:{tough:1}, t:{bold:1}, arm:3, helm:1, sh:'heater', w:['longsword'], hp:20, stm:20, mana:8, spells:['stoneDiscus','earthbind','weaponWard','sharpblade','dullblade','arcaneShield'], ai:'balanced', blurb:'Desperate to prove themselves. Sword, shield and a little earth magic.'},
 {id:'scout', set:'marches', pc:1, name:'The Sly Scout', glyph:'SS', a:[0,1,0,0], sk:{proj:2,dodge:2,perception:1,endurance:1,stealth:1,skulduggery:1,wildernessLore:1}, ab:{backstab:4,deadly:{crossbow:2}}, t:{mystic:-2,bold:-1,honest:-1}, arm:3, w:['crossbow','mace'], hp:16, stm:16, mana:0, ai:'archer', blurb:'Crossbow sniper with a nasty backstab.'},
 {id:'skinwalker', set:'marches', pc:1, name:'The Skinwalker', glyph:'SW', a:[0,1,1,0], sk:{stealth:1,perception:1,dodge:1,proj:1,investigate:1,herbalism:1,assensing:1}, t:{mystic:2,bold:1,spontaneous:-1}, arm:3, w:['shortbow','shortsword'], hp:12, stm:12, mana:16, potions:{heal:1,stamina:1}, ai:'archer', blurb:'Woodland archer, devoted to Athys. Carries potions.'},
 {id:'hearthwarden', set:'marches', pc:1, name:'The Apprentice Hearthwarden', glyph:'AH', a:[0,0,1,1], sk:{pyromancy:1,lifebinding:1,shielding:1,dispelling:1,meditation:1,assensing:1}, ab:{mysticBodyguard:1, noWeapons:1}, t:{mystic:2}, arm:0, w:[], hp:12, stm:12, mana:32, spells:['javelinOfFire','flameblade','brilliantFlash','blisteringMetal','treatLesser','staunch','arcaneShield'], ai:'caster', blurb:'Fire and healing magic; shields allies from spells.'},
 {id:'reiver', set:'marches', pc:1, name:'The Redeemed Reiver', glyph:'RR', a:[1,1,0,0], sk:{h2:3,brawl:1,endurance:1,athletics:1}, ab:{tough:1,berserk:2}, arm:5, w:['greatsword','dagger'], hp:20, stm:20, mana:0, ai:'aggressive', blurb:'Greatsword and a berserk rage. Dangerous in a fight.'},
 {id:'hearthguard', set:'marches', pc:1, name:'The Veteran Hearthguard', glyph:'VH', a:[2,1,0,0], sk:{h1:2,shield:2,brawl:1,perception:1,athletics:1,dodge:1}, ab:{bodyguard:1}, t:{bold:-2,mystic:-2,energetic:-1}, arm:3, helm:1, sh:'round', w:['longsword','handaxe'], hp:20, stm:16, mana:0, ai:'guardian', blurb:'Shield-wall veteran who parries for adjacent friends.'},
 {id:'stormpriest', set:'marches', pc:1, name:'Priest of the Lady of Storms', glyph:'PS', a:[1,1,1,1], sk:{aeromancy:1,h2:1,thrown:1,dodge:1,wildernessLore:1,monsterLore:1,sailing:1}, ab:{berserk:2}, t:{mystic:1,energetic:2,spontaneous:1,bold:1}, arm:5, helm:1, w:['greatclub',['javelin',{ammo:4}]], hp:16, stm:24, mana:16, spells:['stormDart','arrowWard','pealOfThunder','fleetFoot'], ai:'skirmisher', blurb:'Javelins, lightning and a berserk great club.'},
 {id:'youth', set:'marches', pc:1, name:'The Bright Eyed Youth', glyph:'BY', a:[1,2,1,1], sk:{h1:1,athletics:1,dodge:1,endurance:1,persuasion:1,investigate:1}, ab:{stylish:1}, t:{energetic:3,spontaneous:1,amicable:1}, arm:3, w:['longsword'], hp:20, stm:32, mana:8, ai:'duelist', blurb:'Grandfather’s sword, endless energy, stylish manoeuvres.'},
 {id:'hermit', set:'marches', pc:1, name:'The Old Hermit of the Greywood', glyph:'OH', a:[0,1,1,0], sk:{entropomancy:1,dispelling:1,herbalism:1,assensing:1,meditation:1,wildernessLore:1,monsterLore:1}, t:{bold:-2,energetic:-2,mystic:1}, arm:3, w:['quarterstaff'], hp:12, stm:4, mana:12, potions:{heal:1,stamina:1}, spells:['chillWind','graspingShadow','iceKnife','solesOfIce','tremours','weakness'], companion:'bear', ai:'caster', blurb:'Cold and shadow magic, with a large bear companion.'},
 {id:'merchant', set:'marches', pc:1, name:'The Travelling Merchant', glyph:'TM', a:[0,0,1,2], sk:{persuasion:1,illusion:1,deception:1,empathy:1,locationLore:1,wildernessLore:1}, t:{generous:-1,amicable:1}, arm:3, w:['quarterstaff'], hp:12, stm:12, mana:12, spells:['flickeringImages','illusoryWounds'], ai:'support', blurb:'An honest dealer with a few illusions.'},
 {id:'heir', set:'marches', pc:1, name:'The Lord’s Heir', glyph:'LH', a:[1,1,1,1], sk:{persuasion:1,endurance:1,athletics:1,h1:1,shield:1,ride:1,locationLore:1}, ab:{tough:1,inspirational:1}, t:{bold:1,honest:1,amicable:1}, arm:5, helm:1, sh:'heater', w:['longsword'], hp:20, stm:20, mana:4, ai:'leader', blurb:'Heir to Lord Oswin. Inspires allies.'},
 // ---- City of Paths (Saravar) pregens ----
 {id:'saramerchant', set:'saravar', pc:1, name:'Merchant’s Daughter', glyph:'MD', a:[1,1,1,1], sk:{h1:1,hydromancy:1,persuasion:1,assensing:1,locationLore:1}, t:{mystic:1,honest:-1}, arm:5, w:[['longsword',{name:'Scimitar'}],['shortsword',{offhand:true}],'crossbow'], hp:12, stm:12, mana:16, spells:['acidWhip','torrent','slipperyBoots'], ai:'duelist', blurb:'Scimitar and short sword, water magic, a talkative cat.'},
 {id:'griffin', set:'saravar', pc:1, name:'The Griffin', glyph:'GR', a:[2,1,1,0], sk:{h1:1,shield:2,shielding:2,lifebinding:1,monsterLore:1}, t:{bold:1,energetic:1}, arm:5, sh:'heater', w:['longsword'], hp:20, stm:24, mana:8, spells:['treatLesser','arcaneShield'], ai:'guardian', blurb:'Shield, sword and a wild talent for healing.'},
 {id:'motherless', set:'saravar', pc:1, name:'The Motherless', glyph:'MO', a:[1,2,1,0], sk:{h2:1,stealth:1,endurance:1,skulduggery:1,investigate:1,empathy:1,locationLore:1,monsterLore:1}, ab:{backstab:2}, t:{}, arm:3, w:['greatclub',['dagger',{}]], hp:20, stm:20, mana:4, ai:'aggressive', blurb:'Street fighter with a great club and a hidden dagger.'},
 {id:'nomad', set:'saravar', pc:1, name:'The Nomad', glyph:'NO', a:[1,2,1,0], sk:{h1:1,proj:1,endurance:1,dodge:1,stealth:1,wildernessLore:1,herbalism:1}, ab:{tough:1}, t:{mystic:-2,energetic:1}, arm:3, w:[['longbow',{name:'Rune-carved longbow',hitBonus:1,magic:true}],['greatsword',{name:'Two-handed sabre',skill:'h1'}],'dagger'], hp:20, stm:24, mana:0, potions:{heal:1,stamina:1}, ai:'archer', blurb:'Rune-carved longbow and a great sabre.'},
 {id:'stargazer', set:'saravar', pc:1, name:'The Stargazer', glyph:'ST', a:[0,1,2,0], sk:{entropomancy:1,h1:1,assensing:1,arcaneLore:1,wildernessLore:1,empathy:1,meditation:1}, t:{bold:1,honest:1}, arm:3, w:['longsword'], hp:12, stm:12, mana:12, spells:['chillWind','graspingShadow','iceKnife','solesOfIce','tremours','weakness'], ai:'caster', blurb:'Scholar of the stars who knows the cold arts.'},
 {id:'priestmany', set:'saravar', pc:1, name:'Priest of Many Gods', glyph:'PM', a:[0,1,1,2], sk:{h2:1,dodge:1,persuasion:1,enchantment:1,dispelling:1,meditation:1}, t:{mystic:1,energetic:-1,bold:2}, arm:3, w:['quarterstaff'], hp:12, stm:8, mana:16, spells:['bewilder','callOfSlumber','foolsRushIn','spook','unnervingAura'], ai:'caster', blurb:'Enchantments that befuddle, frighten and lull foes.'},
 // ---- Croak and Dagger ----
 {id:'goblin', set:'croak', name:'Goblin Warrior', glyph:'g', a:[-1,2,0,0], sk:{h1:1,shield:1,stealth:1,proj:1}, ab:{backstab:2}, t:{bold:-2,mystic:1}, arm:3, sh:'heater', w:['spear','shortbow'], hp:8, stm:8, mana:4, ai:'defensive', morale:'shaky', blurb:'Saves stamina to parry, flees if wounded.'},
 {id:'goblinchief', set:'croak', name:'Goblin Chief', glyph:'GC', a:[0,2,1,1], sk:{h1:2,shield:2,dodge:1,perception:1,persuasion:2}, ab:{inspirational:1}, arm:3, sh:'heater', w:['spear'], hp:18, stm:6, mana:8, ai:'leader', morale:'average', blurb:'Leads from the back and inspires goblins.'},
 {id:'scarecrow', set:'croak', name:'Scarecrow', glyph:'Sc', a:[2,1,0,1], sk:{h1:1,shielding:2,enchantment:1}, ab:{tough:2,construct:1}, arm:0, w:[['club',{hitBonus:1}]], hp:30, stm:0, mana:4, spells:['spook','arcaneShield'], ai:'balanced', morale:'mindless', blurb:'Grogas’s construct guardian. Casts Spook.'},
 {id:'grogas', set:'croak', name:'Grogas, the Crazy Hermit', glyph:'GH', a:[0,0,2,0], sk:{enchantment:1}, t:{vengeful:2,spontaneous:1}, arm:3, w:[['quarterstaff',{parryBonus:-1}]], hp:15, stm:6, mana:16, spells:['spook','bewilder','callOfSlumber','foolsRushIn'], ai:'caster', morale:'determined', blurb:'Deranged verdant weaver who hates visitors.'},
 {id:'wampagator', set:'croak', name:'Wampagator', glyph:'W', a:[4,1,-1,0], sk:{brawl:3,dodge:1,endurance:1,perception:2,athletics:1}, ab:{hide:3,aquatic:1}, t:{bold:-2}, arm:0, w:['bite'], hp:40, stm:16, mana:0, ai:'aggressive', morale:'self', size:2, blurb:'Huge swamp predator. Bite 28.'},
 {id:'spider', set:'croak', name:'Giant Spider', glyph:'Sp', a:[2,2,0,0], sk:{brawl:3,dodge:3,stealth:3,perception:3,athletics:3}, ab:{backstab:3,hide:5,poisonBite:14,webwalker:1}, t:{bold:-2}, arm:0, w:[['bite',{base:20,mm:2}]], hp:30, stm:10, mana:0, ai:'aggressive', morale:'self', blurb:'Venomous lurker. Unimpeded by webs.'},
 {id:'croakar', set:'croak', name:'Croakar Warrior', glyph:'C', a:[2,1,0,0], sk:{h1:1,thrown:1,athletics:1}, t:{vengeful:-1,modest:-1}, arm:3, w:[['shortsword',{hitBonus:1,name:'Well-made short sword'}],['shortsword',{hitBonus:1,offhand:true,name:'Off-hand short sword'}],['javelin',{ammo:3}]], hp:25, stm:10, mana:0, ai:'croakar', morale:'determined', blurb:'Javelins, then two short swords. Strikes with all its might.'},
 {id:'croakarchief', set:'croak', name:'Croakar Chief', glyph:'CC', a:[3,2,0,2], sk:{h1:2,thrown:1,athletics:1,dodge:1,intimidate:2,perception:1}, t:{vengeful:-1,modest:-1}, arm:5, w:[['shortsword',{hitBonus:1,name:'Well-made short sword'}],['shortsword',{hitBonus:1,offhand:true,name:'Off-hand short sword'}],['javelin',{ammo:3}]], hp:25, stm:10, mana:8, ai:'croakar', morale:'determined', blurb:'Roars to frighten foes, then leaps into melee.'},
 {id:'shaman', set:'croak', name:'Croakar Shaman', glyph:'Sh', a:[2,1,1,1], sk:{hydromancy:1,h1:1,endurance:1,athletics:1}, ab:{focus:1}, t:{mystic:1,vengeful:-1}, arm:3, w:['shortsword'], hp:30, stm:12, mana:16, spells:['slipperyBoots','torrent','acidWhip'], ai:'caster', morale:'determined', blurb:'Magical drum lets him channel an extra mana per action.'},
 {id:'turulf', set:'croak', name:'Turulf Troublemaker', glyph:'TT', a:[2,2,2,2], sk:{h2:1,geomancy:1,persuasion:1,intimidate:1}, ab:{}, arm:5, w:[['longsword',{name:'Strifetongue',hitBonus:1,grip:'2h',skill:'h2',magic:true}]], hp:25, stm:10, mana:10, spells:['earthbind','weaponWard','stoneDiscus'], ai:'aggressive', morale:'determined', blurb:'Lord Maravaine’s emissary, wielding the magic sword Strifetongue.'},
 {id:'retainer', set:'croak', name:'Sly Retainer', glyph:'R', a:[1,2,0,0], sk:{h1:1,stealth:1,brawl:1,perception:1}, ab:{backstab:2}, t:{bold:-1,honest:-1}, arm:3, w:['longsword',['dagger',{offhand:true}]], hp:20, stm:8, mana:0, ai:'retainer', morale:'average', blurb:'Manoeuvres for position, sword then dagger.'},
 // ---- Bestiary ----
 {id:'bear', set:'beast', name:'Bear', glyph:'B', a:[2,0,-2,-2], sk:{brawl:1,endurance:1}, ab:{tough:1,hide:3}, t:{energetic:-2}, arm:0, w:['claws'], hp:28, stm:8, mana:0, ai:'aggressive', morale:'self', blurb:'Claws with a free extra attack each turn.'},
 {id:'boar', set:'beast', name:'Boar', glyph:'b', a:[1,0,-2,-2], sk:{brawl:2,endurance:2}, ab:{tough:1,hide:3,tripper:1}, t:{bold:2}, arm:0, w:[['bite',{name:'Tusks'}]], hp:30, stm:12, mana:0, ai:'aggressive', morale:'fanatic', def:{melee:11}, blurb:'Charges, knocks foes prone, attacks relentlessly.'},
 {id:'wolf', set:'beast', name:'Wolf', glyph:'w', a:[1,1,-1,-1], sk:{perception:1,brawl:1,dodge:1}, ab:{tripper:1}, arm:1, w:['bite'], hp:20, stm:8, mana:0, ai:'aggressive', morale:'average', blurb:'Pack hunter that drags victims down.'},
 {id:'hurler', set:'beast', name:'Hurler Ape', glyph:'HA', a:[2,1,-1,-1], sk:{stealth:1,athletics:1,dodge:1,brawl:2,h1:1,perception:1,endurance:1,thrown:2,intimidate:2}, ab:{mightyThrower:1}, t:{bold:1}, arm:0, w:[['rock',{ammo:6,range:[10,30]}],['club',{}]], hp:24, stm:24, mana:0, ai:'skirmisher', morale:'average', blurb:'Lobs rocks from range, then clubs.'},
 {id:'ogre', set:'beast', name:'Ogre', glyph:'O', a:[3,-1,0,0], sk:{h2:1}, ab:{hide:3}, t:{}, arm:0, w:['greatclub'], hp:30, stm:12, mana:0, ai:'ogre', morale:'self', blurb:'Huge great club. Swings wild once hurt.'},
 {id:'troll', set:'beast', name:'Troll', glyph:'T', a:[3,0,-1,0], sk:{brawl:3,dodge:1,endurance:2,perception:2,athletics:2}, ab:{tough:5,hide:2,trollHair:1}, arm:0, w:[['bite',{name:'Horns'}],['claws',{base:16,offhand:true}]], hp:40, stm:16, mana:0, ai:'aggressive', morale:'determined', blurb:'Tangling hair snares weapons. Free claw attack.'},
 {id:'skeleton', set:'beast', name:'Skeletal Soldier', glyph:'Sk', a:[0,1,-1,-1], sk:{h1:1,shield:1,proj:1}, ab:{undead:1,skeletal:1}, t:{bold:1}, arm:5, sh:'heater', w:['spear'], hp:12, stm:12, mana:0, ai:'balanced', morale:'mindless', blurb:'Two advantage dice to soak cuts and stabs.'},
 {id:'ghoul', set:'beast', name:'Ghoul', glyph:'Gh', a:[1,1,0,-1], sk:{stealth:1,brawl:1,dodge:1}, ab:{undead:1,paralyse:15}, t:{energetic:1}, arm:1, w:['claws'], hp:18, stm:16, mana:0, ai:'aggressive', morale:'fanatic', blurb:'Paralysing claws.'},
 {id:'wight', set:'beast', name:'Wight', glyph:'Wi', a:[1,1,0,1], sk:{h1:2,athletics:1,intimidate:2,brawl:2,shielding:1}, ab:{undead:1,wightSoak:1,balefulTouch:1}, t:{bold:2,vengeful:2}, arm:5, w:['longsword',['dagger',{offhand:true}]], hp:20, stm:8, mana:4, init:3, ai:'aggressive', morale:'mindless', blurb:'Ancient warrior; advantage on soaks vs mundane weapons; baleful wounds.'},
 {id:'berserker', set:'beast', name:'Champion Berserker', glyph:'CB', a:[3,1,0,0], sk:{h2:2,endurance:2,brawl:2,dodge:1,intimidate:2,thrown:1}, ab:{berserk:3,whirlingDoom:1}, arm:5, w:['greataxe',['handaxe',{}]], hp:38, stm:20, mana:0, ai:'aggressive', morale:'fanatic', blurb:'Great axe and berserk fury.'},
 {id:'veteran', set:'beast', name:'Veteran Warrior', glyph:'VW', a:[1,1,0,0], sk:{h1:2,shield:2,endurance:1,brawl:1}, ab:{shieldWall:2}, arm:5, helm:1, sh:'heater', w:['longsword'], hp:25, stm:10, mana:0, ai:'defensive', morale:'loyal', blurb:'Sticks together, parries, shield wall.'},
 {id:'vagabond', set:'beast', name:'Vagabond', glyph:'V', a:[1,0,-1,0], sk:{h1:1,intimidate:1,dodge:1}, arm:3, w:[['spear',{}],['handaxe',{}]], hp:20, stm:8, mana:0, ai:'balanced', morale:'shaky', blurb:'Desperate brigand.'},
 {id:'knight', set:'beast', name:'Young Knight', glyph:'YK', a:[1,1,0,0], sk:{h1:1,shield:1,athletics:1}, arm:7, helm:1, sh:'heater', w:['longsword'], hp:20, stm:8, mana:0, ai:'balanced', morale:'determined', blurb:'Heavy armour, sword and shield (dismounted).'},
 {id:'cultist', set:'beast', name:'Cultist', glyph:'Cu', a:[0,1,1,0], sk:{h1:1}, t:{mystic:1}, arm:3, w:['spear'], hp:12, stm:12, mana:8, ai:'balanced', morale:'average', blurb:'Spear-armed devotee.'},
 {id:'reedwalker', set:'beast', name:'Reed Walker', glyph:'RW', a:[0,2,1,0], sk:{stealth:2,athletics:1,perception:1,dodge:1,h1:1,thrown:2}, ab:{backstab:3,poisonBlade:15}, t:{bold:-2}, arm:3, w:['shortsword',['shortsword',{offhand:true}]], hp:12, stm:12, mana:0, potions:{heal:2}, ai:'retainer', morale:'self', blurb:'Poisoned blades, one in each hand.'},
 {id:'satyr', set:'beast', name:'Satyr', glyph:'Sa', a:[1,2,1,3], sk:{brawl:2,dodge:1,h1:1,thrown:1,athletics:2,endurance:1,intimidate:2,enchantment:1}, t:{energetic:2}, arm:0, w:[['bite',{name:'Horns',base:20,mm:2}],['spear',{}]], hp:27, stm:14, mana:16, spells:['spook','bewilder','foolsRushIn'], ai:'aggressive', morale:'average', blurb:'Spends stamina liberally; intimidates early and often.'},
 {id:'dreadhound', set:'beast', name:'Dread Hound', glyph:'DH', a:[0,2,-2,0], sk:{brawl:1,dodge:1,athletics:1}, t:{bold:-2}, arm:0, w:[['bite',{base:20,mm:2}]], hp:15, stm:6, mana:0, ai:'aggressive', morale:'average', blurb:'Uncanny hunting hound.'},
 {id:'brock', set:'beast', name:'Brock-Thalar', glyph:'BT', a:[2,1,0,1], sk:{endurance:1,h1:1,intimidate:1,brawl:1,shielding:1}, ab:{tough:1,berserk:2}, t:{bold:2}, arm:5, helm:1, w:['longsword',['handaxe',{offhand:true}]], hp:24, stm:12, mana:4, ai:'aggressive', morale:'determined', blurb:'Badger-folk warrior, weapon in each paw.'},
];


// ===== TACTICS — how a creature spends its stamina and actions (GM flavour, not optimisation) =====
// def: paid defences it will use (free shield/prepared parries are always used); keep: stamina it holds back for them
// press: 'miss'→ only to turn a miss into a hit, 'crit'→ also to reach a critical, 'never'; extra: buys a third action in melee
// might/skill: strike with all your might/skill on a hit; man: 'off' | 'def' | 'flank' (def alone, off with friends) | null
// wild: 'hurt' (wild swings once wounded) | 'always' | null; soak: takes Winded to spare hit points; opener: first-round habit
export const TACTICS = {
  hero:      {name:'Heroic (sensible play)', def:['parry','shield','dodge','ward'], keep:0, press:'miss', extra:'sometimes', might:'sometimes', man:null, txt:'Defends when it matters, presses to land blows, keeps a little in reserve.'},
  cautious:  {name:'Cautious – saves stamina to parry', def:['parry','shield','dodge','ward'], keep:99, press:'never', extra:false, might:false, man:'def', txt:'Saves stamina to parry; fights defensively.'},
  canny:     {name:'Canny – parries & manoeuvres', def:['parry','shield','dodge','ward'], keep:0, press:'never', extra:false, might:false, man:'def', txt:'Biding its time: defensive manoeuvres and parries draw the fight out.'},
  brutal:    {name:'Brutal – strikes with all its might', def:[], keep:0, press:'miss', extra:false, might:true, man:null, txt:'Spends stamina to hit harder rather than to defend.'},
  relentless:{name:'Relentless – extra attacks', def:[], keep:0, press:'miss', extra:true, might:false, man:null, txt:'Pours stamina into extra attacks. Attacks relentlessly.'},
  presser:   {name:'Presses every attack', def:['dodge'], keep:0, press:'crit', extra:false, might:false, man:null, txt:'Presses attacks home to make near misses hit.'},
  tough:     {name:'Thick-skinned – soaks with stamina', def:[], keep:0, press:'never', extra:false, might:false, soak:true, wild:'hurt', man:null, txt:'Uses stamina to soak wounds; once it loses hit points it gets angry and swings wildly.'},
  liberal:   {name:'Wild & liberal – stamina for everything', def:['parry','shield','dodge'], keep:0, press:'miss', extra:true, might:true, man:null, txt:'Spends stamina liberally for extra actions, attacks and parries.'},
  none:      {name:'Spends no stamina', def:[], keep:0, press:'never', extra:false, might:false, man:null, txt:'Never spends stamina (minions, constructs).'},
};
export const ROSTER_TAC = {
  goblin:{tac:'cautious', txt:'Saves stamina to parry, flees if wounded.'},
  goblinchief:{tac:'cautious', opener:'inspire', txt:'Leads from the back – uses inspiration to buff goblins nearby, uses stamina to parry, attacks if engaged directly.'},
  scarecrow:{tac:'none', opener:'spook', txt:'A construct with no stamina. Casts Spook to scare intruders; shields itself if spells are being cast.'},
  grogas:{tac:'canny', txt:'Hangs back casting enchantments; parries with his staff.'},
  wampagator:{tac:'presser', extra:'water', txt:'Spends stamina to press the attack and drag people into the water; extra attacks on anyone already in it.'},
  spider:{tac:'presser', txt:'Lunges from its webs, pressing bites home; prefers web-bound prey.'},
  croakar:{tac:'brutal', man:'off', opener:'javelins', txt:'Starts with javelins. In melee, manoeuvres for offence, attacks then takes the free off-hand attack. If it lands a blow, strikes with all its might.'},
  croakarchief:{tac:'brutal', man:'off', opener:'intimidate', txt:'Roars to frighten foes, then leaps into melee: manoeuvre, attack, off-hand attack, all its might on a hit. Javelins only if it can’t reach melee.'},
  shaman:{tac:'canny', def:['parry','dodge'], txt:'Keeps foes at bay with Slippery Boots and Torrent of Water, casts Acid Whip; in melee manoeuvres for defence and parries or dodges to save his warty hide.'},
  turulf:{tac:'relentless', opener:'earthbind', txt:'Casts Earthbind to split people up, engages the toughest foe, spends stamina for extra melee attacks, Weapon Ward to defend, Stone Discus at archers.'},
  retainer:{tac:'presser', man:'flank', press:'crit', txt:'Alone: manoeuvre for defence, sword, free dagger. With a friend or from behind: manoeuvre for offence instead. Presses dagger attacks that would become critical.'},
  bear:{tac:'relentless', txt:'Mauls with both claws.'},
  boar:{tac:'relentless', opener:'charge', txt:'Charges and uses stamina for extra attacks. Attacks relentlessly.'},
  wolf:{tac:'presser', txt:'Snaps and drags victims down.'},
  hurler:{tac:'hero', opener:'rocks', txt:'Lobs rocks from range, intimidates, clubs anyone who closes.'},
  ogre:{tac:'tough', txt:'Uses stamina to soak wounds; once it loses actual hit points it gets angry and uses wild swings.'},
  troll:{tac:'presser', might:true, soak:true, txt:'Spends stamina to boost damage when it hits and to make a near miss a hit, and to absorb damage.'},
  skeleton:{tac:'cautious', txt:'Mindless soldier; parries with shield and spear.'},
  ghoul:{tac:'relentless', txt:'Hit and run with extra actions until victims are paralysed; a flurry of claws if cornered.'},
  wight:{tac:'brutal', txt:'Ancient warrior: sword and dagger, hits hard.'},
  berserker:{tac:'brutal', press:'miss', doom:true, txt:'Spends stamina liberally to press attacks and strike with all his might. Whirling doom against more than one foe.'},
  veteran:{tac:'cautious', txt:'Sticks together with other warriors, uses stamina primarily to parry.'},
  vagabond:{tac:'cautious', txt:'Desperate and wary.'},
  knight:{tac:'hero', txt:'Fights with sword and shield, trusting heavy armour.'},
  cultist:{tac:'hero', txt:'Fervent but untrained.'},
  reedwalker:{tac:'presser', man:'flank', txt:'Strikes from ambush with poisoned blades.'},
  satyr:{tac:'liberal', opener:'intimidate', txt:'Uses stamina liberally for extra actions, attacks and parries. Intimidates early and often.'},
  dreadhound:{tac:'presser', txt:'Attacks those affected by fear in preference to others.'},
  brock:{tac:'brutal', opener:'intimidate', txt:'Round 1: intimidates a tough-looking foe. Then a savage flurry; strikes with all its might when a hit lands; berserk if the fight drags on.'},
};

// ===== SCENARIOS (Croak and Dagger + skirmishes) =====
// map: list of rows using legend . open, T tree, R rock, H hut, ~ shallow water (difficult), P deep pool (hazard), W thick web, w light web, M mud (difficult)
export const SCENARIOS_CD = [
 {id:'hamlet', name:'Looters in Caulbrook', src:'Croak and Dagger §1', text:'Goblins are pilfering the burning hamlet. Three goblins per hero, but only half are near — the rest arrive on round 3. Shaky morale: they break when a quarter are hurt.',
  enemies:p=>[...Array(Math.ceil(p*1.5))].map(()=>({id:'goblin'})).concat([...Array(Math.floor(p*1.5))].map(()=>({id:'goblin',arrive:3}))),
  map:['..........................','..H......T........H.......','..H...............H.......','..........................','.....T...........R........','..........................','..........................','.......H......T...........','.......H..................','..........................','...T...............H......','...................H......','..........................','~~~~......................','~~~~~~~~..................','~~~~~~~~~~~~~~~~~~~~~~~~~~']},
 {id:'raid', name:'Croakar raiding party', src:'Croak and Dagger §8', text:'A noisy band of Croakar heading out to raid — two more than there are heroes. They open with javelins.',
  enemies:p=>[...Array(p+2)].map(()=>({id:'croakar'})),
  map:['..........M.....T.........','...T......MM..............','..........MM.....R........','.........MMM..............','..............~~..........','.....R.......~~~..........','.............~~...........','..........................','..T.........M.......T.....','...........MMM............','............M.............','..........................','.......T..........M.......','..........................','....M..........T..........','..........................']},
 {id:'mantraps', name:'Mantraps and ambush', src:'Croak and Dagger §9', text:'The front of the party blunders into spiked man-traps — and the trap-setters burst out of the bushes. One fewer Croakar than heroes. Your lead hero starts caught in a trap (entangled, can’t move).',
  enemies:p=>[...Array(Math.max(1,p-1))].map(()=>({id:'croakar'})), trapped:1, morale:'fanatic',
  map:['..T..T.........T....T.....','.T......................T.','..........................','....T...............T.....','..........................','..T.......................','..........................','..........................','..........................','.....T................T...','..........................','..T........T..............','...........T.........T....','..........................','.T..........T..........T..','..........................']},
 {id:'lake', name:'The Wampagator', src:'Croak and Dagger §4', text:'Hiking round the lake shore, the great swamp beast lunges out of the water. It gets an advantage die against anyone standing in water.',
  enemies:()=>[{id:'wampagator', pos:'water'}],
  map:['~~~~~~~~~~~~~~~~~~~~~~~~~~','~~~~~~~~~~~~~~~~~~~~~~~~~~','~~~~~~~~~~~~~~~~~~~~~~~~~~','~~~~~~~~~~~~~~~~~~~~~~~~~~','~~~~~~~~~~~~~~~~~~~~~~~~~~','~~~~~~~~~~~~~~~~~~~~~~~~~~','~~~~~~~~MM~~~~~~~~~~MMM~~~','MMMM~~MMMMMMM~~~~MMMMMMMMM','..MMMMMM....MMMMMMM.......','..........................','....T.........R.......T...','..........................','.T.......T.........T......','..........................','......T.........T.........','..........................']},
 {id:'spider', name:'The Spider’s lair', src:'Croak and Dagger §6', morale:'fanatic', text:'Thick webbing (W) snares anyone who blunders in: agility+dodge 16 or be heavily entangled. Light webbing (w) is harder to spot. The spider is unimpeded and has an advantage die against the web-bound.',
  enemies:()=>[{id:'spider'}],
  map:['T....W.....T.......W....T.','..WWW...........WWWW......','..WW..w.....T.....WW......','......w...................','.T.......WWWW.......w.....','.........WWWW.......w...T.','..w......WW...............','..w...................WW..','..........w.....T.....WW..','....T.....w...............','.........................T','..WW.........w............','..WW.....T...w......WWW...','.....................W....','..........................','T.........T..........T....']},
 {id:'hermit', name:'Grogas and his scarecrows', src:'Croak and Dagger §3', text:'The deranged hermit sets his scarecrows on intruders — as many scarecrows as heroes, half of them out in the brambles, half by the hut.',
  enemies:p=>[{id:'grogas'}].concat([...Array(Math.ceil(p/2))].map(()=>({id:'scarecrow'}))).concat([...Array(Math.floor(p/2))].map(()=>({id:'scarecrow',arrive:2}))),
  map:['..........HHH.............','..T.......HHH.......T.....','..........................','.....T..........T.........','..........................','..R.......T...............','..........................','.......T..........T.......','..........................','...T..........T...........','..........................','.........R........T.......','..T.......................','..........................','......T.........T.........','..........................']},
 {id:'village', name:'Assault on the Croakar village', src:'Croak and Dagger §10', morale:'determined', text:'Fighting into the village: a wave of Croakar equal to the party, a second wave on round 4, then the chief with six more warriors on round 7.',
  enemies:p=>[...Array(p)].map(()=>({id:'croakar'})).concat([...Array(p)].map(()=>({id:'croakar',arrive:4}))).concat([{id:'croakarchief',arrive:7}]).concat([...Array(6)].map(()=>({id:'croakar',arrive:7}))),
  map:['....H......HHH......H.....','....H......HHH......H.....','..........................','..H...............H.......','..H......~~~~.....H.......','........~~~~~~............','.........~~~~.............','..........................','.....H.........H..........','.....H.........H..........','..........................','..........................','..T....................T..','..........................','..........................','..........................']},
 {id:'shrine', name:'The shrine by the pool', src:'Croak and Dagger §12', text:'Two Croakar guard the ropes; the shaman and two more burst from the hut. The sacrificial pool (P) is full of eels: anyone in it soaks 16 damage each turn and needs agility+athletics 13 to climb out.',
  enemies:()=>[{id:'shaman',arrive:2},{id:'croakar'},{id:'croakar'},{id:'croakar',arrive:2},{id:'croakar',arrive:2}],
  map:['......HH..................','......HH......T...........','...............TT.........','.........PPPPPP...........','........PPPPPPPP..........','........PPPPPPPP..........','.........PPPPPP...........','..........................','..........................','.....M................M...','..........................','..T....................T..','..........................','..........................','..........................','..........................']},
 {id:'emissaries', name:'Ambushing the emissaries', src:'Croak and Dagger §13', text:'Turulf Troublemaker and his two sly retainers on the road home. Turulf may offer to yield when losing — here he fights while his men stand.',
  enemies:()=>[{id:'turulf'},{id:'retainer'},{id:'retainer'}],
  map:['..T......................T','.........T................','..........................','.T......MMMMMMMMMMMMM.....','......MMM..........MMM....','..........................','..........................','.....T..................T.','..........................','..........................','..T...........T...........','..........................','..........................','.......T..........T.......','..........................','..........................']},
 {id:'duel', name:'Duel of champions', src:'Croak and Dagger §10', text:'The Croakar chief will switch allegiance if your champion beats Lord Maravaine’s. One hero against Turulf Troublemaker.',
  enemies:()=>[{id:'turulf'}], maxParty:1,
  map:['..........................','....T................T....','..........................','..........................','..........................','..........................','..........................','..........................','..........................','..........................','..........................','..........................','..........................','....T................T....','..........................','..........................']},
 {id:'custom', name:'Custom skirmish', src:'Your own', text:'Pick any foes from the roster below.', enemies:()=>[],
  map:['..........................','.....T..............T.....','..........................','..........R...............','..........................','..T.................T.....','..........................','..........................','.........T......R.........','..........................','..........................','....R..............T......','..........................','..........................','.......T........T.........','..........................']},
];
export const OPEN_MAP = ['..........................','....T................T....','..........................','..........R...............','..........................','..T....................T..','..........................','.......M..........M.......','..........................','..........................','.....T..............R.....','..........................','..........................','...T................T.....','..........................','..........................'];
export const INTRO = [
 {id:'i-spar', group:'intro', name:'Sparring in the yard', src:'Introductory', text:'One hero spars with a Hearthguard veteran in the Hall’s yard. A gentle way to learn parries, pressing and soak — he yields once he’s badly hurt. Fighters should win; scholars and merchants will struggle.', maxParty:1, morale:'determined', enemies:()=>[{id:'veteran', tac:'canny'}], map:OPEN_MAP},
 {id:'i-bandits', group:'intro', name:'Footpads on the drovers’ road', src:'Introductory', text:'Ragged vagabonds try to rob the party — two more than there are heroes. Their nerve goes once a few are hurt.', morale:'average', enemies:p=>[...Array(p+2)].map(()=>({id:'vagabond'})),
  map:['..T.......M...M.......T...','..........MMMMM...........','.....T....MMMMM......R....','..........MMMMM...........','..........MMMMM.....T.....','..T.......MMMMM...........','..........MMMMM...........','.....R....MMMMM.........T.','..........MMMMM...........','...T......MMMMM...........','..........MMMMM.....R.....','..........MMMMM...........','.....T....MMMMM...........','..........MMMMM......T....','..T.......MMMMM...........','..........M...M...........']},
 {id:'i-goblins', group:'intro', name:'Goblin scouts', src:'Introductory', text:'A goblin scouting party — three for every two heroes — caught in the open. They save stamina to parry and give up when half are hurt.', morale:'average', enemies:p=>[...Array(Math.ceil(p*1.5))].map(()=>({id:'goblin'})), map:OPEN_MAP},
 {id:'i-wolves', group:'intro', name:'Wolves at the woodshed', src:'Introductory', text:'Hungry wolves circle the steading, one more than there are heroes. They try to drag people down, but slink off once the pack is badly hurt.', morale:'determined', enemies:p=>[...Array(p+1)].map(()=>({id:'wolf'})),
  map:['.T....T.....T......T....T.','...T......T.....T......T..','.T.....T.......T.....T....','..........................','.....T...........T........','..........................','..........................','..........................','..........HHH.............','..........HHH.............','..........................','....R.............R.......','..........................','..........................','..........................','..........................']},
 {id:'i-hounds', group:'intro', name:'Hounds in the dusk', src:'Introductory', text:'Uncanny dread hounds lope out of the twilight, one more than there are heroes. Fast and bitey but fragile; they prefer anyone who looks afraid.', morale:'determined', enemies:p=>[...Array(p+1)].map(()=>({id:'dreadhound'})), map:OPEN_MAP},
 {id:'i-barrow', group:'intro', name:'Bones in the barrow', src:'Introductory', text:'Skeletal soldiers rise from an old barrow — about two for every three heroes. They never flee, and blades glance off bone, so bring a club or magic.', enemies:p=>[...Array(Math.max(1,Math.round(p*2/3)))].map(()=>({id:'skeleton'})),
  map:['RRRRRRRRR........RRRRRRRRR','R........................R','R....R..............R....R','R........................R','R........................R','R....R..............R....R','R........................R','RRRRRRRRRR......RRRRRRRRRR','..........................','..........................','.....T..............T.....','..........................','..........................','...T................T.....','..........................','..........................']},
 {id:'i-boar', group:'intro', name:'The boar in the bracken', src:'Introductory', text:'A single furious boar bursts out of the bracken and fights until it drops. Best with three or more heroes.', morale:'fanatic', enemies:()=>[{id:'boar'}],
  map:['..M..M...T..M...M...T..M..','.M..T..M...M..M...M...M...','..M...M..M...T...M..M..M..','.M..M...M..M...M...M..T...','..........................','..........................','..T.......................','..........................','..........................','..............T...........','..........................','..........................','....T.....................','..........................','..........................','..........................']},
];
export const SCENARIOS = INTRO.concat(SCENARIOS_CD.map(s => Object.assign({ group: s.id === 'custom' ? 'custom' : 'croak' }, s)));
export const MORALE = {
  none:'No morale (fights to the end)',
  shaky:'Shaky – flee at the first hurt; group breaks at ¼',
  average:'Average – hurt makes them half-hearted; group retreats at ½',
  loyal:'Loyal to the group',
  self:'Self-centred',
  determined:'Determined – group retreats at ¾',
  fanatic:'Fanatic',
  mindless:'Mindless – never flees',
};
