/* Regles des etats (assets/bst-rules.js) : avantage, desavantage, des, echec automatique, vitesse. */
const assert = require('assert');
const R = require('../assets/bst-rules.js');
const eq = (a, b, m) => assert.deepStrictEqual(a, b, m);

// attaque : l'empoisonne attaque avec desavantage
eq(R.attack(['poisoned'], [], null).net, 'dis');
// a terre : avantage a 1,5 m, desavantage plus loin, inconnu sinon
eq(R.attack([], ['prone'], true).net, 'adv');
eq(R.attack([], ['prone'], false).net, 'dis');
eq(R.attack([], ['prone'], null).net, null);
// avantage et desavantage s'annulent, meme a plusieurs
eq(R.attack(['poisoned', 'blinded'], ['prone', 'restrained'], true).net, 'norm');
// aveugle : attaques contre lui avantage, ses attaques desavantage
eq(R.attack([], ['blinded'], false).net, 'adv');
eq(R.attack(['blinded'], [], false).net, 'dis');
// invisible
eq(R.attack(['invisible'], [], null).net, 'adv');
eq(R.attack([], ['invisible'], null).net, 'dis');
// paralyse et inconscient : avantage et critique au corps a corps
assert(R.attack([], ['paralyzed'], true).crit.length === 1);
assert(R.attack([], ['unconscious'], true).crit.length === 1);
assert(R.attack([], ['paralyzed'], false).crit.length === 0, 'pas de critique a distance');
assert(R.attack([], ['paralyzed', 'unconscious'], true).crit.length === 1, 'une seule ligne de critique');
eq(R.attack([], ['stunned'], false).net, 'adv');
// des : Bane, Bless, regle maison Blesse
eq(R.attack(['bane'], [], null).dice.length, 1);
eq(R.attack(['blessed', 'wounded'], [], null).dice.length, 2);

// sauvegarde : Empoisonne ne change rien, Entrave donne le desavantage en DEX seulement
eq(R.save(['poisoned'], 'DEX').net, null);
eq(R.save(['restrained'], 'DEX').net, 'dis');
eq(R.save(['restrained'], 'CON').net, null);
eq(R.save(['paralyzed'], 'DEX').auto.length, 1);
eq(R.save(['stunned'], 'STR').auto.length, 1);
eq(R.save(['unconscious'], 'CON').auto.length, 0);
eq(R.save(['blessed'], 'CON').dice.length, 1);
eq(R.carac('Dextérité'), 'DEX');

// vitesse
eq(R.speed([]), null);
eq(R.speed(['grappled']).mult, 0);
eq(R.speed(['restrained']).mult, 0);
eq(R.speed(['prone']).mult, 0.5);
eq(R.speed(['prone', 'grappled']).mult, 0);

/* test de caracteristique ou de competence */
assert(R.check(['poisoned']).net === 'dis', 'empoisonne : desavantage aux tests');
assert(R.check(['frightened']).net === 'dis', 'effraye : desavantage aux tests');
assert(R.check(['bane']).dice.length === 0, 'Bane ne touche pas les tests');
assert(R.check(['wounded']).dice.length === 1, 'Blesse : +1d4 aussi sur les tests');
assert(R.save(['bane'], 'DEX').dice.length === 1, 'Bane touche les sauvegardes');
assert(R.diceFx(['bane', 'wounded'], 'save').map(x => x.sign).join() === '-1,1');
console.log('Regles des etats OK');
