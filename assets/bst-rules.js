/* Regles des etats (texte des conditions de D&D 5e) : rappels affiches au MJ, rien n'est lance ni applique.
   Les lignes sont calculees a partir des etats d'un token : avantage, desavantage, des a ajouter, echec automatique, vitesse. */
(function (root) {
  'use strict';
  const R = {};
  const FR = { bane: 'maudit (Bane)', blessed: 'béni', wounded: 'blessé', blinded: 'aveuglé', poisoned: 'empoisonné', prone: 'à terre', restrained: 'entravé', frightened: 'effrayé', paralyzed: 'paralysé', stunned: 'étourdi', unconscious: 'inconscient', invisible: 'invisible', grappled: 'agrippé' };
  R.name = k => FR[k] || k;
  const has = (s, k) => s.includes(k);
  const norm = c => { c = String(c || '').toUpperCase().replace(/[^A-Z]/g, ''); return /^(FOR|STR)/.test(c) ? 'FOR' : /^DEX/.test(c) ? 'DEX' : /^(CON)/.test(c) ? 'CON' : /^(INT)/.test(c) ? 'INT' : /^(SAG|WIS)/.test(c) ? 'SAG' : /^(CHA)/.test(c) ? 'CHA' : c; };
  R.carac = norm;

  /* des a ajouter ou retirer : Bane et Bless sur attaque et sauvegarde, Blesse (regle maison) sur tous les jets (test de caracteristique compris) */
  const dfx = (s, kind) => { const o = []; if (kind !== 'check') { if (has(s, 'bane')) o.push({ n: 'Bane', k: 'bane', die: 4, sign: -1 }); if (has(s, 'blessed')) o.push({ n: 'Béni', k: 'blessed', die: 4, sign: 1 }); } if (has(s, 'wounded')) o.push({ n: 'Blessé', k: 'wounded', die: 4, sign: 1 }); return o; };
  const dice = (s, kind) => dfx(s, kind).map(x => (x.sign < 0 ? '-' : '+') + '1d4 (' + (x.n === 'Bane' ? 'maudit, Bane' : x.n === 'Blessé' ? 'blessé, règle maison' : 'béni') + ')');
  R.diceFx = dfx;

  /* jet d'attaque : etats de l'attaquant + etats de la cible. near = cible a 1,5 m ou moins (null si inconnu) */
  R.attack = (att, tgt, near) => {
    att = att || []; tgt = tgt || [];
    const adv = [], dis = [], crit = [];
    ['blinded', 'poisoned', 'prone', 'restrained'].forEach(k => { if (has(att, k)) dis.push(FR[k] + ' (attaquant)'); });
    if (has(att, 'frightened')) dis.push('effrayé (si la source de peur est en vue)');
    if (has(att, 'invisible')) adv.push('invisible (attaquant)');
    ['blinded', 'paralyzed', 'stunned', 'unconscious', 'restrained'].forEach(k => { if (has(tgt, k)) adv.push(FR[k] + ' (cible)'); });
    if (has(tgt, 'invisible')) dis.push('invisible (cible)');
    if (has(tgt, 'prone')) {
      if (near === true) adv.push('à terre à 1,5 m ou moins (cible)');
      else if (near === false) dis.push('à terre à plus de 1,5 m (cible)');
      else { adv.push('à terre, si à 1,5 m ou moins'); dis.push('à terre, si plus loin'); }
    }
    if (near !== false && (has(tgt, 'paralyzed') || has(tgt, 'unconscious'))) crit.push(near ? 'touché = critique (1,5 m ou moins)' : 'critique si touché à 1,5 m ou moins');
    return { adv, dis, crit, dice: dice(att, 'atk'), net: net(adv, dis, near == null && has(tgt, 'prone')) };
  };

  /* jet de sauvegarde de la cible contre un sort : seuls Entrave et les etats qui font rater FOR/DEX comptent (Empoisonne n'y change rien) */
  R.save = (tgt, carac) => {
    tgt = tgt || []; const c = norm(carac), adv = [], dis = [], auto = [];
    if (c === 'DEX' && has(tgt, 'restrained')) dis.push('entravé (jet de DEX)');
    if (c === 'FOR' || c === 'DEX') ['paralyzed', 'stunned', 'unconscious'].forEach(k => { if (has(tgt, k)) auto.push(FR[k] + ' : échec automatique en ' + c); });
    return { adv, dis, auto, dice: dice(tgt, 'save'), net: net(adv, dis, false) };
  };

  /* test de caracteristique ou de competence : Empoisonne et Effraye donnent le desavantage */
  R.check = st => { st = st || []; const dis = [], disK = []; ['poisoned', 'frightened'].forEach(k => { if (has(st, k)) { dis.push(FR[k]); disK.push(k); } }); return { adv: [], dis, disK, auto: [], dice: dice(st, 'check'), net: net([], dis, false) }; };

  /* avantage et desavantage s'annulent quel que soit leur nombre */
  function net(adv, dis, unsure) { if (unsure) return null; return adv.length && dis.length ? 'norm' : adv.length ? 'adv' : dis.length ? 'dis' : null; }
  R.net = net;

  /* vitesse : 0 (agrippe, entrave, paralyse, etourdi, inconscient) ou deplacement en rampant (a terre : chaque case coute double) */
  R.speed = s => {
    s = s || [];
    const z = ['grappled', 'restrained', 'paralyzed', 'stunned', 'unconscious'].find(k => has(s, k));
    if (z) return { mult: 0, short: 'vit. 0', why: FR[z] + ' : vitesse 0' };
    if (has(s, 'prone')) return { mult: .5, short: 'vit. ½', why: 'à terre : ramper coûte le double, se relever coûte la moitié de la vitesse' };
    return null;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = R; else root.__bstRules = R;
})(typeof window !== 'undefined' ? window : this);
