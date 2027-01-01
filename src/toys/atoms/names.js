/**
 * Element and molecule names in the toy's languages. The non-English names
 * still need a check by native speakers. Klingon and Lojban hold only the
 * words we are sure of; anything missing falls back to English.
 */
import { enabledLanguages, speakableLanguages, SPEECH_LANG } from '../globe-intl.js';
import { catalogName, stereoMode } from './catalog.js';

const CODES = ['en', 'es', 'zh', 'hi', 'ar', 'fr', 'bn', 'pt', 'ru', 'id', 'eo'];
const row = (list, tlh, jbo) => {
  const out = Object.fromEntries(CODES.map((c, i) => [c, list[i]]));
  if (tlh) out.tlh = tlh;
  if (jbo) out.jbo = jbo;
  return out;
};

const HYDROGEN = ['Hydrogen', 'Hidrógeno', '氢', 'हाइड्रोजन', 'هيدروجين', 'Hydrogène', 'হাইড্রোজেন', 'Hidrogénio', 'Водород', 'Hidrogen', 'Hidrogeno'];
const OXYGEN = ['Oxygen', 'Oxígeno', '氧', 'ऑक्सीजन', 'أكسجين', 'Oxygène', 'অক্সিজেন', 'Oxigénio', 'Кислород', 'Oksigen', 'Oksigeno'];
const NITROGEN = ['Nitrogen', 'Nitrógeno', '氮', 'नाइट्रोजन', 'نيتروجين', 'Azote', 'নাইট্রোজেন', 'Azoto', 'Азот', 'Nitrogen', 'Nitrogeno'];
const CARBON = ['Carbon', 'Carbono', '碳', 'कार्बन', 'كربون', 'Carbone', 'কার্বন', 'Carbono', 'Углерод', 'Karbon', 'Karbono'];
const gas = list => list.map((n, i) => (i === 2 ? `${n}气` : n));

export const NAMES = {
  H: row(HYDROGEN, null, 'cidro'),
  O: row(OXYGEN, null, 'kijno'),
  N: row(NITROGEN, null, 'trano'),
  C: row(CARBON, null, 'tabno'),
  h2: row(gas(HYDROGEN), null, 'cidro'),
  o2: row(gas(OXYGEN), null, 'kijno'),
  n2: row(gas(NITROGEN), null, 'trano'),
  h2o: row(['Water', 'Agua', '水', 'पानी', 'ماء', 'Eau', 'পানি', 'Água', 'Вода', 'Air', 'Akvo'], 'bIQ', 'djacu'),
  co2: row(['Carbon dioxide', 'Dióxido de carbono', '二氧化碳', 'कार्बन डाइऑक्साइड', 'ثاني أكسيد الكربون', 'Dioxyde de carbone', 'কার্বন ডাই অক্সাইড', 'Dióxido de carbono', 'Углекислый газ', 'Karbon dioksida', 'Karbona dioksido']),
  ch4: row(['Methane', 'Metano', '甲烷', 'मीथेन', 'ميثان', 'Méthane', 'মিথেন', 'Metano', 'Метан', 'Metana', 'Metano']),
  nh3: row(['Ammonia', 'Amoníaco', '氨', 'अमोनिया', 'أمونيا', 'Ammoniac', 'অ্যামোনিয়া', 'Amoníaco', 'Аммиак', 'Amonia', 'Amoniako']),
  h2o2: row(['Hydrogen peroxide', 'Peróxido de hidrógeno', '过氧化氢', 'हाइड्रोजन पेरोक्साइड', 'بيروكسيد الهيدروجين', 'Peroxyde d’hydrogène', 'হাইড্রোজেন পারঅক্সাইড', 'Peróxido de hidrogénio', 'Перекись водорода', 'Hidrogen peroksida', 'Hidrogena peroksido']),
  c2h4: row(['Ethylene', 'Etileno', '乙烯', 'एथिलीन', 'إيثيلين', 'Éthylène', 'ইথিলিন', 'Etileno', 'Этилен', 'Etilena', 'Etileno']),
  ethanol: row(['Ethanol', 'Etanol', '乙醇', 'इथेनॉल', 'إيثانول', 'Éthanol', 'ইথানল', 'Etanol', 'Этанол', 'Etanol', 'Etanolo']),
};

// New structural matches use verified English names until translated.
Object.assign(NAMES, {
  acetylene: { en: 'Acetylene' },
  ethane: { en: 'Ethane' },
  formaldehyde: { en: 'Formaldehyde' },
  methanol: { en: 'Methanol' },
  dimethylEther: { en: 'Dimethyl ether' },
  methylamine: { en: 'Methylamine' },
});

export const nameOf = (key, code) => NAMES[key]?.[code] || NAMES[key]?.en || catalogName(key);

/** The name to show: in the first enabled language. */
// Do not claim the example stereoisomer is what the child made.
export function moleculeName(key,code){
  const name=nameOf(key,code), mode=stereoMode(key);
  return mode==='example'?'Connectivity of '+name:name;
}
export function stereoQualifier(key){
  return stereoMode(key)?'stereo unspecified':'';
}
export const labelFor = (key, configManager) => {
  const name=moleculeName(key,enabledLanguages(configManager)[0]);
  return stereoMode(key)?name+' (stereochemistry unspecified)':name;
};

/** [{ text, lang }] to say, one per enabled language that has a voice. */
export function spokenNames(key, configManager) {
  const seen = new Set();
  return speakableLanguages(configManager).map(code => ({
    text: moleculeName(key, code) + (stereoMode(key)?', stereochemistry unspecified':''),
    lang: NAMES[key]?.[code] ? SPEECH_LANG[code] : 'en-US',
  })).filter(n => { const id = n.lang + ':' + n.text; if (seen.has(id)) return false; seen.add(id); return true; });
}
