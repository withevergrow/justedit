#!/usr/bin/env node
/* The classic text reader's language data (Tesseract, Apache-2.0): the full language list, with every file pinned by size
 * and sha256, and the downloads that put the files where the site serves them (all git-ignored except English).
 *
 *   node scripts/fetch-ocr-data.js                     # list the languages and sizes
 *   node scripts/fetch-ocr-data.js hin spa             # tessdata_fast into assets/models/ocr/more/<id>.traineddata
 *   node scripts/fetch-ocr-data.js all                 # every fast pack (about 340 MB)
 *   node scripts/fetch-ocr-data.js --best-int eng hin  # the "Classic, sharper" data into assets/models/ocr/best/<id>.traineddata
 *   node scripts/fetch-ocr-data.js --best-int all
 *   node scripts/fetch-ocr-data.js --catalogue         # rewrite the generated table in assets/js/le-pdf-ocr.js from PACKS
 *   node scripts/fetch-ocr-data.js --check             # exit 1 when that table and PACKS differ
 *
 * Sources:
 *   fast      https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/<id>.traineddata (Apache-2.0, licence text in
 *             assets/vendor/licenses/tessdata_fast-LICENSE.txt).
 *   best_int  the npm registry tarball of @tesseract.js-data/<id> 1.0.0, file package/4.0.0_best_int/<id>.traineddata.gz:
 *             tessdata_best (Apache-2.0, tesseract-ocr/tessdata_best) converted to integer weights by the tesseract.js
 *             project (the wrapper package is MIT; the data keeps the upstream Apache-2.0 licence). The tarball is checked
 *             against the registry's sha512 integrity, the unpacked file against PACKS.
 * Every file is kept once in the shared cache (node_modules/.cache/justedit/ocr-models/, found by walking up from the
 * repo, so every git worktree shares one download; LE_OCR_MODEL_CACHE overrides it) and copied from there. A file whose
 * size or sha256 differs from PACKS is refused. English fast data (assets/models/ocr/eng.traineddata) is committed.
 * Findings: docs/research/pdf-ocr-scan.md, docs/PDF-OCR-SCAN.md.
 */
'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const DEST_FAST = path.join(ROOT, 'assets', 'models', 'ocr', 'more');
const DEST_BEST = path.join(ROOT, 'assets', 'models', 'ocr', 'best');
const CATALOGUE = path.join(ROOT, 'assets', 'js', 'le-pdf-ocr.js');
const FAST_URL = 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/';
const NPM = 'https://registry.npmjs.org/@tesseract.js-data/';
const NPM_VERSION = '1.0.0';
const BEST_DIR = '4.0.0_best_int';

/* The first node_modules folder above the repo (a worktree lives inside the main checkout, so it finds the main one). */
function cacheDir() {
  if (process.env.LE_OCR_MODEL_CACHE) return path.resolve(process.env.LE_OCR_MODEL_CACHE);
  let d = ROOT;
  for (;;) {
    if (fs.existsSync(path.join(d, 'node_modules'))) return path.join(d, 'node_modules', '.cache', 'justedit', 'ocr-models');
    const up = path.dirname(d);
    if (up === d) return path.join(ROOT, 'node_modules', '.cache', 'justedit', 'ocr-models');
    d = up;
  }
}

/* id: Tesseract language code. script: the writing system (the language picker groups by it; the names match the routes in
   assets/js/le-ocr-paddle.js). fast / best: [bytes, sha256] of the unpacked .traineddata; best null where the npm registry
   has no best_int copy. The vertical-text, orientation (osd), equation and empty (frk) files are left out. */
/* BEGIN PACKS */
const PACKS = [
  { id: 'afr', label: 'Afrikaans', script: 'Latin', fast: [2652786, '126d480bfae95be2a911ed4916465e27bde75fea2da631e21b96762e5f239646'], best: [2652786, '2069b1b2e778a71f3472416254b7f8468f8ff6def2d697674391a506b4a2f31b'] },
  { id: 'amh', label: 'Amharic', script: 'Ethiopic', fast: [5470094, '3ec3311833a108e07d58a1152b00c0cf1848752e4f85769d46e8ca2b718a2ccc'], best: [5470118, '8c23ac7398d428a138e3a9593c401e58cd77510387bafaef39817ad292dc5395'] },
  { id: 'ara', label: 'Arabic', script: 'Arabic', rtl: true, fast: [1432056, 'e3206d3dc87fd50c24a0fb9f01838615911d25168f4e64415244b67d2bb3e729'], best: [2495395, 'e7d6494e2ef249ee97ad151eb01e0e6ae3aaf429256442ad6af534862a2a8c0f'] },
  { id: 'asm', label: 'Assamese', script: 'Bengali', fast: [2045427, '299c7f6135ac72ca4820d4c39e3cf65b32b24127fc78c4938d11153adbb9fa77'], best: [2045467, 'bda24bb7865a58cfa089d5d55ef91e36925da4afe4e77af3778c7e008d935342'] },
  { id: 'aze', label: 'Azerbaijani', script: 'Latin', fast: [3524799, 'a365310848aecb739f19369cb3831d4660fcd9345d798e91a3042455f9ccc9f0'], best: [3524855, '0a685c4b50defb41b26b2bc3d15a70183446ffe80d4d814864053cf16a0d170b'] },
  { id: 'aze_cyrl', label: 'Azerbaijani (Cyrillic)', script: 'Cyrillic', fast: [1943672, '2e96ab67817819e14a3a2d6250261130457c8e78dde3077841ab391fe003551c'], best: [1943728, '895b8c16b3f0b0ee701871b70e40aeb028739b46bf9307eb7651dbbc654b00fd'] },
  { id: 'bel', label: 'Belarusian', script: 'Cyrillic', fast: [3692098, '9c6668a0b202f3dcfe074b64620d108e1902ca7498a40b5a11b4a3da6112d58f'], best: [4363344, '843116b7ad1434c59103532f252e3bce7566551262f796a3f2bb41eaece4ca03'] },
  { id: 'ben', label: 'Bengali', script: 'Bengali', fast: [855841, '31163084c279aaebd376216f0c3d5c17ad4b5fee8db49dae79c20000b5de5964'], best: [1789844, '0b3319da916ce374b1863955d1d61e2aebdebe37bf4e0dbfa59c8596f6d2e57f'] },
  { id: 'bod', label: 'Tibetan', script: 'Tibetan', fast: [1966440, '1aab1db8dae337dfc8fa0f94a1c137c47e4c7857c3e6b30093ec726cef912a0b'], best: [1966440, '0b1765dcbfef1ece5f3f425ad1eb9826024a72d71db24ca8e3e2a76a011f906f'] },
  { id: 'bos', label: 'Bosnian', script: 'Latin', fast: [2498242, '6cc8cc87cf1afbfa6a41febb725dbadb14bed96a46685906440a6eb8a7892f04'], best: [2498242, '2683780090c085179a111e4dd8f023352f35bfbae0e83554604635174cb88035'] },
  { id: 'bre', label: 'Breton', script: 'Latin', fast: [6335007, 'db8b31f76b986d63b82dfff9e84e252bf5f7dc53d9128167aaab18b3ec96dd49'], best: [6335031, '782c308073a3646580749885fea57f54a2048ceb9d8a3b65770173e9ed03dd49'] },
  { id: 'bul', label: 'Bulgarian', script: 'Cyrillic', fast: [1675212, 'aebc9b0fcc8cfaf8a9f38a02bb7b85052bd850744696a2c11cf0081820e5b21e'], best: [2345764, '8582d99f327aa5a5cf2ef5c1b2f33d9908ace710518565d6fcc5b1e899457383'] },
  { id: 'cat', label: 'Catalan', script: 'Latin', fast: [1146012, '250db73cd5b380d2798581295dc12f20d0828cdb335a65d833d12dfdbf57117d'], best: [1146068, '8231128312990386f024051cb4e4bc69130ca57202f01655c8010d8dd5a3a8b2'] },
  { id: 'ceb', label: 'Cebuano', script: 'Latin', fast: [716214, '346a39de801495c93ece6656d018d7d19d298af7db42d82ebae99dfe8ee14961'], best: [716262, '3b7232c2fa1521003052da0b3d4e7fc289d1452e65bbe69151cbff2ef9c07897'] },
  { id: 'ces', label: 'Czech', script: 'Latin', fast: [3795684, '934bcaf97ef3348413263331131c9fa7f55f30db333c711929c124fb635f7e1b'], best: [4342164, '8602be919dc0368d01255e1f03ba1003cffdca434f1ba5cc33cfec3ff72aaa32'] },
  { id: 'chi_sim', label: 'Chinese (simplified)', script: 'Han', fast: [2469156, 'a5fcb6f0db1e1d6d8522f39db4e848f05984669172e584e8d76b6b3141e1f730'], best: [2471033, '9784f7c917c546424b690fcde708ce1f604a4393d08bb51ddab146d7d7c794e6'] },
  { id: 'chi_tra', label: 'Chinese (traditional)', script: 'Han', fast: [2366642, '529c5b5797d64b126065cd55f2bb4c7fd7b15790798091b1ff259941a829330b'], best: [2368636, '6abfb87cce5db0d09624f16eedd8a0b24173718856121f721b6d1214193d4dab'] },
  { id: 'chr', label: 'Cherokee', script: 'Cherokee', fast: [374944, 'a4da60d844ebb9dbaeb8843a92290083c1fd275b167fc9c9686d790ccd311fab'], best: [374952, '6189c2f2ac7857ce05715be672f75573606fe8d79d40b25ec81e8cbe8c0f56f9'] },
  { id: 'cos', label: 'Corsican', script: 'Latin', fast: [2299099, '018952d1b4b3d4fd6ee5ebbacf90603c9cef6221951359937c274fe1f190f8d3'], best: [2299155, '54d53e737ffc8226c96f13a1bdbcfe7aae1844b71b8841a41ff5cfca50a7640d'] },
  { id: 'cym', label: 'Welsh', script: 'Latin', fast: [2208919, '7f6ee3374749645a7c92dfe773f5c3d6492194d371712ecfd775edc53c363fb4'], best: [2208943, '2f4a68e58130b8b2ebbc44a57b049fc29247795cbc2d4f93d2b33e4125b78ef3'] },
  { id: 'dan', label: 'Danish', script: 'Latin', fast: [2580059, 'acb1fd074487a31d1294fcdfd7d7c673467ffd8aeacb2ccd61ebcbf04eb4e2fa'], best: [3237797, '8caa660af31fe83225a341e525a9b591ed9c12fc42f23508834ddd3aa02360ed'] },
  { id: 'deu', label: 'German', script: 'Latin', fast: [1525436, '19d219bbb6672c869d20a9636c6816a81eb9a71796cb93ebe0cb1530e2cdb22d'], best: [2070514, 'a1b72cc25753eac167edfef5af4448a8dc34973503a2265c34c84520f896eb03'] },
  { id: 'deu_latf', label: 'German (Fraktur)', script: 'Latin', fast: [6423052, '7cd1b541e9d3884b9546a7d292c4f349cdb45ff646b4b43166dfc5099a8ad1a1'], best: null },
  { id: 'div', label: 'Dhivehi', script: 'Thaana', rtl: true, fast: [1774535, '06051412588963b34b663cc59a468dbf10753329f015ccd574ee711e8c6b84c3'], best: [1774591, '8747355178da3523387feb57a9c07424c87df8155adcd7520b49698666604680'] },
  { id: 'dzo', label: 'Dzongkha', script: 'Tibetan', fast: [449596, '364d244fad3f8d4438c9f7ee7642b9b876a4620cf76c0115619b979d6bfef1fa'], best: [449620, '024bf5be79a98b382cf1ece109cc4afad86a277a3e5bc01fb1d3ef99714519ea'] },
  { id: 'ell', label: 'Greek', script: 'Greek', fast: [1419514, '4fba8a0b461038d51f1c20d043d4f2ac38c4e778f1b90830847f7bd8fa3ba726'], best: [2121037, 'c8dc383cf201efee45b3f83bf3f8d005bf544ace6a937c46813de5196ea5d79f'] },
  { id: 'eng', label: 'English', script: 'Latin', fast: [4113088, '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2'], best: [5199098, '5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747'] },
  { id: 'enm', label: 'English, Middle (1100-1500)', script: 'Latin', fast: [3101551, 'd312ab5aafc9f99a78082c75e035b0873d2da6cb6d95cde03e219c1b26750034'], best: [3101607, 'f909fcd70a2de53cff28c362bf40f0d8196757520ec878f3cb081e8b148894ec'] },
  { id: 'epo', label: 'Esperanto', script: 'Latin', fast: [4728393, '71181a6a07af3812aeedfa1aa993623424f4b8a6aac3e271b36ec11774e674d9'], best: [4728409, '447559082f1ccfa65741627e83f4695bc8aa40122edcecbc7c4d845bfe330c2c'] },
  { id: 'est', label: 'Estonian', script: 'Latin', fast: [4458101, '515d4a773682b286369511e83fe412bcff16a92a886f99c761c1d760a7e30456'], best: [5657319, '5a5f44c68cdf1365a127c0dad6153b1203cd370d89c1e8bc2ea2caa718b2f3c1'] },
  { id: 'eus', label: 'Basque', script: 'Latin', fast: [5175921, '40e7418296c355d9fd9ca843d115c51e740089e576e887443e61704823cd6624'], best: [5175969, '65c59088ab2dbea2429078b3dd16aab0aa5d3dff8af3bc6ba0f5c61f68d88da7'] },
  { id: 'fao', label: 'Faroese', script: 'Latin', fast: [3439772, '0ed46203c283c952b7de0530d1c6e6ac9a25a79773fb89cadd149275ffea9a80'], best: [3439780, 'a9f75ae22bc35de6ca2ecae52923c22649b4f24f75f5311b8d12117a768ed85d'] },
  { id: 'fas', label: 'Persian', script: 'Arabic', rtl: true, fast: [431500, 'db1c0a91208aff00d3cf1ed2c1d23f76419afd5f024688b4f71adc3f2ce4a505'], best: [561300, 'ff6a6743a643ebd93717346ae6526aed110aad4e08ca10240279787fc567522c'] },
  { id: 'fil', label: 'Filipino', script: 'Latin', fast: [1841715, '2b17f68014ab44b88b5e2334ebcd0ce0090d9af7c6fbef6fab22e0bbd9a934dd'], best: [2509475, '51465645c3ab88b86047b01c9963c3a5bab612f236b3bd84f81c5ffc28eaf738'] },
  { id: 'fin', label: 'Finnish', script: 'Latin', fast: [7865732, '61a04cd62b507c3d9ae0e1cda399e6715ebf49dea9df47897c8acdcd3bd3e13c'], best: [7865740, '035636c84749b0a946d4c0c6faf12ff1768f189324a42183c08711abf3a3d50e'] },
  { id: 'fra', label: 'French', script: 'Latin', fast: [1130365, 'ced037562e8c80c13122dece28dd477d399af80911a28791a66a63ac1e3445ca'], best: [1248107, 'bf83833fa957ff0076f6aa93f69e3bdf7b014dea829ea0c0d6be6b48a3ceef6d'] },
  { id: 'frm', label: 'French, Middle (1400-1600)', script: 'Latin', fast: [2024948, '3fe6eed7108136a85dbbf53baf23d9fb435afe1262323f5fba7711b6c6048728'], best: [2024972, 'fb686c3c9f4a15c68eb9cbba0cd1a7f99300321d6290d5515807dd573d5c435f'] },
  { id: 'fry', label: 'Frisian', script: 'Latin', fast: [1906018, '7c9dbc47ef3848e33b623d1b927dd4d998ed39ff750fbc0f14aeb0f627b5da15'], best: [1906058, 'a5aa19d2059d006fe5b20c99925d8ce8a6ba4b39080ecc4d02d19c31b3a3a0c5'] },
  { id: 'gla', label: 'Scottish Gaelic', script: 'Latin', fast: [3068307, 'cb7b206d9f56b601d1666683ea8a516c8bb9c04362dbb874fc9665b339b72adf'], best: [3068363, '3022f744ba10f6e7ad11d4a40974e54e7bf30a60edf1b09c3f62bc84d9880509'] },
  { id: 'gle', label: 'Irish', script: 'Latin', fast: [1181824, '2fe9ba6119aac7e2a20d6cfb69ed91afe9520f41bc7e3a903f84280f2663858d'], best: [1181856, '65400f1036678c6478e8880c8a89e22c832af638928a57e8b9dcbb878b27abc4'] },
  { id: 'glg', label: 'Galician', script: 'Latin', fast: [2554555, '7947619c5544d86849f563bd737ad90dbea9f5319fbd838c4747a7a1cd40b260'], best: [2554603, 'c4b429605bb586cabc15422ad4be562646e3b80f9d3274ec5be31de301a5d640'] },
  { id: 'grc', label: 'Greek, Ancient', script: 'Greek', fast: [2246328, '57b735557eeb67503803cf9f99786dd0b62417931352601952a0b1a23b6c4759'], best: [2246360, '62697eb17f1d70d814ec1aa8393b067bbd82a9408b732d9b7b336436dfc6f7c2'] },
  { id: 'guj', label: 'Gujarati', script: 'Gujarati', fast: [1418394, 'fa69658614b4946a9afae8853d67e0689838803dfa3d12c2e35ec53ee6f8df34'], best: [1963204, 'e01a404f73030a18cfdfd08dc0c714f64dfb7c4bc1c5a84743b66d7fe4060b9b'] },
  { id: 'hat', label: 'Haitian Creole', script: 'Latin', fast: [1976902, '842e489a0e0eb12c72b5cb12e9e6624aae5928de1d097d76445474c263ce8b5a'], best: [1976958, '4eb50aa405580aeb837c23f2dd55cbb3e1517d29947a7f544d04276989b6852a'] },
  { id: 'heb', label: 'Hebrew', script: 'Hebrew', rtl: true, fast: [961404, '11f9e43ab227f786352a50f75c94c2e9906f1baba86d93276da19da7ce0904db'], best: [1074644, 'a95d74d445e9bbb772a3572b4f01741309b3ab2c015773ef6fe7f25829c2dd0b'] },
  { id: 'hin', label: 'Hindi', script: 'Devanagari', fast: [1122751, '4c73ffc59d497c186b19d1e90f5d721d678ea6b2e277b719bee4e2af12271825'], best: [1651097, '187d00e09ac523b0e7c8c3edf93050ffc1caa8083674fd637f6a493178c5caff'] },
  { id: 'hrv', label: 'Croatian', script: 'Latin', fast: [4103348, '9e515d9832ce259dbab550b1cc6b998f8b929faf2edacaaca981b05adb130571'], best: [4661668, '8b46d68f321075eb632397945fd206dc1ccd6c278c5d4fdb6c40314ca37cdc1a'] },
  { id: 'hun', label: 'Hungarian', script: 'Latin', fast: [5296273, '35067e7cfe102dcdc953f9a758fdfaa6296b17a1ee6d874ee780fa306430b9fb'], best: [5838145, 'f46ebe2687bc1f283a64e6e6ce5fd9a80db987dd5227257b2194bafc97c02f41'] },
  { id: 'hye', label: 'Armenian', script: 'Armenian', fast: [3463717, 'b701d0d95799a716143dedb0197504e56f27a1bb133d6607ff5778c6988cb67c'], best: [3594205, '900f4b38060da01abb515bce07ccb6da2d71168d3d00cd078f918eb15e773af2'] },
  { id: 'iku', label: 'Inuktitut', script: 'Canadian syllabics', fast: [2802266, '81ef16ee0fa0a3548c8a2d1ff10786e3278b6720e51cefd9a81a506f52660223'], best: [2802298, 'ae02f3ce2f560f05b7afddf74a210aa170f6354cb0cb87a19a87f58593fd7d80'] },
  { id: 'ind', label: 'Indonesian', script: 'Latin', fast: [1122661, '69786901da87ab8766c1ea7fbb10b28f2110c14da3f6c8f2735df131fba95d88'], best: [1776253, '431ad6931126cfd70a35db57eb14823c090fc6174e0eaf1f400dd06b9cb1baf3'] },
  { id: 'isl', label: 'Icelandic', script: 'Latin', fast: [2278973, '5ec828c363f3f0062c3caf08216677cf5f3c0c981b05fab445123a16b98f10a9'], best: [2939205, '4a65a839c8741e902ad913863609ccd63bc28f88fd0c2e2ef52a00261014655d'] },
  { id: 'ita', label: 'Italian', script: 'Latin', fast: [2701314, 'b8f89e1e785118dac4d51ae042c029a64edb5c3ee42ef73027a6d412748d8827'], best: [3126172, '36ec897f5f1f489b257801881286167a79b99a16040c6fbc7e3e30f03821b10b'] },
  { id: 'ita_old', label: 'Italian (old)', script: 'Latin', fast: [3286123, 'ee85de25acf70d5eeefdb3012424814a18ab368183099cc2c3f2fe2d3dce3b02'], best: [3286139, '54f832106790cf9bd6e3e64156ffa6978294d8bac3ad7da79f12bfb58e9cf7c7'] },
  { id: 'jav', label: 'Javanese', script: 'Latin', fast: [2982741, '46107b6bed3bf2d9617e5e192e52524e368242543fead1a7175c363dddd400f2'], best: [2982765, 'a185f427cff4dedfba38569d01debb4780eb4e401e3c25ccb1c120db93d5db85'] },
  { id: 'jpn', label: 'Japanese', script: 'Japanese', fast: [2471260, '1f5de9236d2e85f5fdf4b3c500f2d4926f8d9449f28f5394472d9e8d83b91b4d'], best: [3039374, '1a0175291ea145d4a66be681d1084496f10af938aacab247c5d40b31359a604e'] },
  { id: 'kan', label: 'Kannada', script: 'Kannada', fast: [3608331, 'bd31e6b6ae93271e3bcf5383d306d8eefbb91542937cd6d735a5930c970e61d8'], best: [3608633, '31eebac751c78e5ebd14340f694806c78852c37f24ce489d1f6dd4572ff2ab3e'] },
  { id: 'kat', label: 'Georgian', script: 'Georgian', fast: [2524769, '557abb6f1c68bc1b286f1bdd00bb6b82f85a427a91899807dab6c2f6c7986731'], best: [2524777, 'e431463c52ed976b33ef10fc60b0a03443866e896f9b547c1e156bf1acdbd0a1'] },
  { id: 'kat_old', label: 'Georgian (old)', script: 'Georgian', fast: [423167, '7b77290303d5d88db6adc5b679d1eb876e3c62f64c8999e919bcb4608af379bc'], best: [423191, 'fce0b82c4226f4b6c0884dd2c0067e5b59958f6719d1880680b2cbd21395fa86'] },
  { id: 'kaz', label: 'Kazakh', script: 'Cyrillic', fast: [4734644, 'fcc01eed3815a42b9c6321c4c9d3606f39b166cbf95ade98b7d8d12063eae53d'], best: [4734668, '472b8b232ac99ea6d84af2e9377ed79effe6bab014b4a2f1e1cefcfae95e7517'] },
  { id: 'khm', label: 'Khmer', script: 'Khmer', fast: [1446926, '47f110575341b322052f3becbefee61a3ecf1ef549352b5d4d33d28afe30d099'], best: [1446926, 'bef2a03cd3614818c906f6b30f0f4623e9745d3f8324d066d9080e1e1e056534'] },
  { id: 'kir', label: 'Kyrgyz', script: 'Cyrillic', fast: [9928497, '9777956300900b528d26932cf80693f95e75143433fb851d567194bcc38a31ae'], best: [9928505, '9df9e1ff77f27b1b84fc6cebb913d70ea72b11f3344d8a3b4a167eae92e99c17'] },
  { id: 'kmr', label: 'Kurdish (Kurmanji)', script: 'Latin', fast: [3568615, 'a3ef2daa828399ca8d6ae69edfa21ed21aa5abb3f868e2024d3235406312e7b6'], best: [3568639, '3de1b1c82e8155c469ca02b2d091e5df11f053c2c1afc81d0b4b94601eb49f2d'] },
  { id: 'kor', label: 'Korean', script: 'Hangul', fast: [1677415, '6b85e11d9bbf07863b97b3523b1b112844c43e713df8b66418a081fd1060b3b2'], best: [2208378, 'ec1749377d49ac38fb3d3cd05dd5e2a53359d329f359762bc638a81132109992'] },
  { id: 'lao', label: 'Lao', script: 'Lao', fast: [6386744, '20124962e93e68121e02c49a949d1f9df5db87dd62e5e4aa578362ca532444f8'], best: [7055198, 'f0de56e30a7f64eb33553ce6b49334729aa14aac54fc052bf7bdac618c7a285f'] },
  { id: 'lat', label: 'Latin', script: 'Latin', fast: [3187463, '3859d8ba60404f4b79830622625bbc76fb4ee2808eac1ad360ffa77f0a533328'], best: [3187495, 'fde3f53729e50dc41441d167208be57da9cf6ec42efabd5af6871218b63e114e'] },
  { id: 'lav', label: 'Latvian', script: 'Latin', fast: [2717247, '7d9eaf22254b381f18b806cd6cb647862a397a7221adbce3e22cc421793a8847'], best: [2833341, 'de392dc31273671df002175d084f91e607b71211a8935a4297b183a628578f34'] },
  { id: 'lit', label: 'Lithuanian', script: 'Latin', fast: [3154896, '1e383df5b055583bc01cb5764ecdf74c540753f2cb3f8205e7105361da4bc989'], best: [3713534, '4df456630e257f88cbbbe21bc2aec813faba2d2d7cd1373ff0207306490dfa30'] },
  { id: 'ltz', label: 'Luxembourgish', script: 'Latin', fast: [2606426, '5516a78efa30c050da7eb0727fec3de59670c19735c00678a67fdad98e4b3ec1'], best: [2606434, '8643bb8d01d0587012022e4b40258732b8a0509d410d1b82596d0c4a9ddc8289'] },
  { id: 'mal', label: 'Malayalam', script: 'Malayalam', fast: [5275996, 'bd05cbf1b197e7810d2903419aedb06f9ef77bfedf50b358673c1d18d707cdb4'], best: [5953545, '5d1177f46381dcb3b245d65c59a0bb299638b2ef43b857b34eef971fbc7f1f87'] },
  { id: 'mar', label: 'Marathi', script: 'Devanagari', fast: [2118233, '0ba3f2d116972e72fe9e176bc84c38e81dfb6670f4ed1f7f6c8e16a27da7cb61'], best: [3193203, '7c1ad6bcd414d47f22445adf878509d57a9d1dd3565779b1db8d50fcd7db648d'] },
  { id: 'mkd', label: 'Macedonian', script: 'Cyrillic', fast: [1600188, '58622bf154830fa62103359938564aeb8112b929759e22a48224f3ecfaac34c6'], best: [1486044, 'e253e7f3e55832a89ba5ff8ef56047a8ccc339897123308b698656e3cca7e72f'] },
  { id: 'mlt', label: 'Maltese', script: 'Latin', fast: [2308796, '3040b443d5d49e4183da0eaaf58d1033c3a616153d35d2342a56777f9bbb31c7'], best: [2308820, '24057e5fa50611052552fdf51b9add25d3508d464b47c926c9de9c2bbe9477a5'] },
  { id: 'mon', label: 'Mongolian', script: 'Cyrillic', fast: [2137042, 'a151a3806d61ac43619cd383896d551ba5c3b07388ffec6fc83c8c604d677570'], best: [2137098, 'f5b793d0690a87ec337a3f30cdf25d3fb019cbb19f4a736cf3e5146c71241393'] },
  { id: 'mri', label: 'Maori', script: 'Latin', fast: [862973, '8552be985e8fa0210d6d815d736151d645089b590a56f2d92391fb864e8bf9c9'], best: [863021, 'b7d3df44ab3efb6ef5622acfdea9e274fab61624163a78123f89d0b09b7c9674'] },
  { id: 'msa', label: 'Malay', script: 'Latin', fast: [1747801, 'e41a3e5febfec50c90371eb1cbb17a48b10cad387900e3420b1f134c1b766cba'], best: [1747809, 'e82c6e95deb6acddf647e8ac433eedc8cdd38e160f5822e6a42acf3f7c935a7b'] },
  { id: 'mya', label: 'Burmese', script: 'Myanmar', fast: [4640561, '02aa6c25cfe9e583fa7b5d4131eac948f962308983f0f397df077dea58212b03'], best: [4640601, '83c45c20343b5572197007645ed62e7ce9e2751a477143f8ee0a37cf40bba421'] },
  { id: 'nep', label: 'Nepali', script: 'Devanagari', fast: [1002911, '280ba9450b4f21afbf5985e0de87857b75a972577c50ef0603c141ddde4f1cb8'], best: [2189487, '27fa989ea5f0226f547233d95ab66a75e27bd6a8150dd3ee382c63ef22b0e73d'] },
  { id: 'nld', label: 'Dutch', script: 'Latin', fast: [6050296, 'ced0e5e046a84c908a6aa7accbef9a232c4a5d9a8276691b81c6ee64d02963f6'], best: [6065224, '363c360db9838838ff7ed3d8b885b33acc0d61d37165708303cf8a81e50164f3'] },
  { id: 'nor', label: 'Norwegian', script: 'Latin', fast: [3610079, '0451eb4f8049ae78196806bf878a389a2f40f1386fe038568cf4441226ba6ef2'], best: [4135903, '4fd754e511aa9f88f4fd270c8b5f34bceff1c1a5ad639d52242c5f78fe1046a1'] },
  { id: 'oci', label: 'Occitan', script: 'Latin', fast: [6322087, '747b9be4c5b80b4c730ce4f426a3b85060a1bb0de54cd566fcbdcb7f407940c9'], best: [6322143, '833f84617c7638061e817b1f136f9f3d31c51b46a6c129de06d9a23a848b6f3d'] },
  { id: 'ori', label: 'Odia', script: 'Oriya', fast: [1480066, '36f3135e61d501a3acfad41f5fe60b8e791274fff4c5375c969fdcca980cdbac'], best: [1480082, '6e5b38cd5100dd480259a99714a48b1cc7c5540438caef1488da39a8a8729637'] },
  { id: 'pan', label: 'Punjabi', script: 'Gurmukhi', fast: [497721, '1ec0907fc3534065ea9ae190c6bb7ec9e5c74fd9d2fa996aaec7407f11ad8131'], best: [1698833, '6c685b3dfff4f3b52c11b7db867302091a7c06f11d1f3495670d176638cb8149'] },
  { id: 'pol', label: 'Polish', script: 'Latin', fast: [4765518, 'c4476cdbc0e33d898d32345122b7be1cbf85ace15f920f06c7714756e1ef79b2'], best: [5426310, '02b89cad819f1374631b4a3c92bdac79c214150f97a3686df78de6c8c30782db'] },
  { id: 'por', label: 'Portuguese', script: 'Latin', fast: [1982756, 'c4932b937207a9514b7514d518b931a99938c02a28a5a5a553f8599ed58b7deb'], best: [2422444, '42fab1f017aedab69b92bdecc01bbb11166cd3b177575612ee860f8e2825ece0'] },
  { id: 'pus', label: 'Pashto', script: 'Arabic', rtl: true, fast: [1772087, 'f15550bfe3a20ca781cf5afb7b2af6ee769c6521cf4bb990848e72856b484600'], best: [1772127, 'b827e17bd6900c76b16ff63b449fc30d5fa6c79c1b1f97e77bc1615963dcc1bb'] },
  { id: 'que', label: 'Quechua', script: 'Latin', fast: [5026336, '9a3f78b010254ae237a7ca89e65e6d0c349221e437ac1575df1877e63a76bf57'], best: [5026376, 'a986ff219f1b307942f07bb6c0ce3f9a7c96e8ce901ad41804d893af318ff8a1'] },
  { id: 'ron', label: 'Romanian', script: 'Latin', fast: [2376323, '9adfde6b51ba4b97efd10ea37c3070fd3fc2bad7815e81f5c3c198cd96216cc9'], best: [3051219, 'd25de8fa98f58eb80365a5c53482a591caf02afd0719a57dcd5eaa081d48486b'] },
  { id: 'rus', label: 'Russian', script: 'Cyrillic', fast: [3861738, 'e16e5e036cce1d9ec2b00063cf8b54472625b9e14d893a169e2b0dedeb4df225'], best: [5053706, 'eb9be824435f6bb0f993925acb85fd842c8418d6db7613c818e749e619a1ad6d'] },
  { id: 'san', label: 'Sanskrit', script: 'Devanagari', fast: [12404677, 'a399958921c64e7d2319369ade1e74b4db2577744ac5bfeabd16663cf743b91c'], best: [12404733, '215cdbb9c05ffec214cf5968fd4dcfd14518ce935c45f7933cecdedd4c3afb51'] },
  { id: 'sin', label: 'Sinhala', script: 'Sinhala', fast: [1727413, 'bc75c6df2375a30c9f7e759fa7d4b58ae3ecf9ce72668a702d01acb13e551422'], best: [1727461, '6b49f3ca8cc83f94d236c9483bc02d2d109a5d8d7db376f3bed513e79e69bdf0'] },
  { id: 'slk', label: 'Slovak', script: 'Latin', fast: [4427661, 'fbcc400a9c74c6a13d922fcb1211b655d1b165387b675ed75cd2dbd756b974a5'], best: [4973525, '61122262503493a7893397e13b7182aade824a8113a65ec3e9a414484ba4907a'] },
  { id: 'slv', label: 'Slovenian', script: 'Latin', fast: [3003829, 'b937632c17ce5fdf20535d25feec044da10a0c4c8234f4302d5606fd671cf60d'], best: [3118549, 'b432c0be7d58465be202c43cd73978ae5af5de0d95c81c42b32cc5c29d4b9b25'] },
  { id: 'snd', label: 'Sindhi', script: 'Arabic', rtl: true, fast: [1694035, 'f25cae3b325b0a6dc4dd5d8aeb3ac40b129a18bdd92666317022ee198f7878a7'], best: [1694043, '41c8b76d2e03cb327fabdb31fbedd8aafdafd4f3d5ca84c7b647ada41f768ea2'] },
  { id: 'spa', label: 'Spanish', script: 'Latin', fast: [2294433, '6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464'], best: [3379457, '0062377729b81cc268b1822f09eb1c08c09f3f7f1c6b422540b51555a7eeea70'] },
  { id: 'spa_old', label: 'Spanish (old)', script: 'Latin', fast: [2894755, '11d89a6763ff134ef8f7e41b995974d36fba5d1a807156d3202d7bf991bb1823'], best: [2894787, '06dd864644a2d45b90e82e1cc9bafa5259a297578a09d771f5052e5720084ee5'] },
  { id: 'sqi', label: 'Albanian', script: 'Latin', fast: [1874705, '1d89621d9afe8ddf35b403ecf8951edea52c3a960d241f287b1a7b2c5ba8daac'], best: [1988619, 'e3ff7ae4703d46ac300b5132e8d0ee063ad3e39a4cf6143699c5c711caa6e463'] },
  { id: 'srp', label: 'Serbian', script: 'Cyrillic', fast: [2149931, 'aa41ae3d9cc705e60d398ab38a5c3cc8b772c0d420c7d4f0859beb13d0e321b6'], best: [2822811, 'e61ac6db0ba96603194d152b54b5b446c564f3490f2ac1c821395eba27ce570a'] },
  { id: 'srp_latn', label: 'Serbian (Latin)', script: 'Latin', fast: [3281787, '54b2e001bd8a336bdffc249c1487b8b7cb712f0a031f2551930ba050ebefa2a0'], best: [3281787, 'b6629956bf16e01c0cf75fa51c2cac7886a3bd268cda14c8a07270f92d7b7c87'] },
  { id: 'sun', label: 'Sundanese', script: 'Latin', fast: [1369500, 'fa939213b005b3477a1032b7222f63cd0b0ac486f83fd9554caf653d6e6c6ffe'], best: [1369516, 'ec27d1d3ce8f72576fe98ab5ada1e9044372860d6eaf19ce9a915299642fe9c2'] },
  { id: 'swa', label: 'Swahili', script: 'Latin', fast: [2167651, '395439d1ec308535066cbaea9b15e0e4cc81f8609170af76ab7e7e8d3ec42f3e'], best: [2167699, 'f4a1ca12a79c1475429126a22c33dcb4b15a67ca2705702f743b0693c4dd790d'] },
  { id: 'swe', label: 'Swedish', script: 'Latin', fast: [4167034, 'f7304988d41f833efebcc2d529df54b1903ecebbc3da1faabd19a0fddd4fe586'], best: [4167074, 'a4c33cbd23d988c84b5f9d5d5b2417fc16da061e3dc7b16acb904a4566088b14'] },
  { id: 'syr', label: 'Syriac', script: 'Syriac', rtl: true, fast: [2207208, '7435b43466da8343619bdc43c4da8dc8581f21aab3337fa1bd22ed8a8c10af04'], best: [2207208, '4db15534e6128e35a4fbdd6417115b63b20b2d0054946a1a03874b11baa5771e'] },
  { id: 'tam', label: 'Tamil', script: 'Tamil', fast: [3237963, 'd02fbec24be4b07e32e80d0ccfc3b6b67a3c5d61c9d0a7c8532677990912c6ec'], best: [3353494, '84bd618771f88ac6611f257949b4807a1527563a499d79e38b921674465ae22e'] },
  { id: 'tat', label: 'Tatar', script: 'Cyrillic', fast: [1072896, '7ad946d753f4b9688e4e4bcf525a931f486da4aaa9020e32b6a7262718bdf093'], best: [1072944, '54bf8c811b52821fee5928d26f5b88cbb367b7093e4feeba32f7ccb6e1438a11'] },
  { id: 'tel', label: 'Telugu', script: 'Telugu', fast: [2769654, 'd10691fddd5b67802e1c12800ebb321d3b8bcd8d24a2ac3ff206f93188c04ab5'], best: [3315613, 'eb4be5d1b62cc4be1669a7cda89855ec097a4cb698469aa176c0c9e44d2f6c72'] },
  { id: 'tgk', label: 'Tajik', script: 'Cyrillic', fast: [2602685, '7b32ed1374649b9b44b9a20ed07f1e86c1e1004c3bd11ce182496a47a18cb321'], best: [2602741, 'ee9c8988d756576163b6038468a3108aafdb17c2c7f74980f78e8b96a3eb0bca'] },
  { id: 'tha', label: 'Thai', script: 'Thai', fast: [1072600, '294227cc2d1292b0acb28d61d4115c88252b96d466ca90b417cf4cf0c67bf07c'], best: [1072730, 'e8cf7af22c02b1cbd1b3a29a76c8e8bacc22c67dac28d8c95a2b40f36c359a70'] },
  { id: 'tir', label: 'Tigrinya', script: 'Ethiopic', fast: [378822, '73d7430c22a062b061f603a2c1d70c4ea4aa092f7a932a97921926e15b4fdb3d'], best: [378854, 'd7fb60bff79c7485b748366aba1f9319486e642aa381e5fcf79896eb26b4c4a0'] },
  { id: 'ton', label: 'Tongan', script: 'Latin', fast: [947249, '23d36448a3c59499da59502419ffcaa279056fa369a0fa2c798e066321d01bd1'], best: [947281, 'c4ef22a294d8a9d286b8670bc8f02fc346a32e7d4a4fd831d220bca608cc45df'] },
  { id: 'tur', label: 'Turkish', script: 'Latin', fast: [4550554, '7393381111e1152420fc4092cb44eef4237580d21b92bf30d7d221aad192c6b7'], best: [4680866, 'f0127d0f3745f9c65e2ae7ec6b23198fbe5aa186a61b35661426f5e1ef9dedd7'] },
  { id: 'uig', label: 'Uyghur', script: 'Arabic', rtl: true, fast: [2794272, '163b360268c39fc69e0c0dc9299c06dfe7a6c51ef8f33766da75022217b69b22'], best: [2794296, 'a98e7e70cdad88791a8e7f7bf0d99f3af2a1f9d9d4408ea0bc4a8b87ced711b2'] },
  { id: 'ukr', label: 'Ukrainian', script: 'Cyrillic', fast: [3825102, 'd59e53e2bded32f4445f124b4b00240fcac7e8044c003ab822ccb94f0b3db59b'], best: [4365622, 'c9bceda0ec7f1cd8dc7642ec62221395066b98359fa0e988d5db82ceae727892'] },
  { id: 'urd', label: 'Urdu', script: 'Arabic', rtl: true, fast: [1398718, '62e8250ce2a994106e313a82e26a516a39e2cf159d0ce3c5b5008387fd0d555f'], best: [1398774, '18bf5caf8d79fdd0c2448e2516b8a2a4161d6bf704e62479f8a56f449e763471'] },
  { id: 'uzb', label: 'Uzbek', script: 'Latin', fast: [6470703, '0e39021eefe692906b50d9bd22e580fa57fe43fa35db6846ad8b6369ddc21ea8'], best: [6470711, '673f17b258b1532249b1d4f294dafeb6c80c4a25da41d0e8d8e9fdcdc0a52a7e'] },
  { id: 'uzb_cyrl', label: 'Uzbek (Cyrillic)', script: 'Cyrillic', fast: [1563501, 'a2fe0b3f0eb4a5e46252470160ad51cc5f3c4c0f390ba67d1911beb0dbe80cc8'], best: [1563525, '8b2c5644adab9cedcc5862bc59d0265e4d741b35b494395cd61f417f302722b2'] },
  { id: 'vie', label: 'Vietnamese', script: 'Latin', fast: [531275, '79df64caf7bcfb2a27df5042ecb6121e196eada34da774956995747636d5bfa1'], best: [1667949, '112f6fd1d04ab4cb0208cad9cada8de214ae33a1e4db3750ffcda69262aef0a8'] },
  { id: 'yid', label: 'Yiddish', script: 'Hebrew', rtl: true, fast: [545606, 'f9a3d74076460a505dc0c6b59a0f5bd1108c6436d570954223b3695988d1666d'], best: [644222, '22589f05422bab687767d057fdf8852aa501099fa633f8e00176d8a7012dbd35'] },
  { id: 'yor', label: 'Yoruba', script: 'Latin', fast: [963400, '17ab3855f1ba9056183759a84e4c11cebf417a7d3c8c2cdcc37537d7fbffba3d'], best: [963424, '054e985c4bbb3cdcce01686bd86d351e75b37f307beb623e65e103a50ff99800'] }
];
/* END PACKS */

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const fastPath = (p) => p.id === 'eng' ? 'assets/models/ocr/eng.traineddata' : 'assets/models/ocr/more/' + p.id + '.traineddata';
const bestPath = (p) => 'assets/models/ocr/best/' + p.id + '.traineddata';

function get(url, redirects) {
  return new Promise((resolve, reject) => {
    if (new URL(url).protocol !== 'https:') return reject(new Error('Refusing a non-https hop: ' + url));
    https.get(url, { headers: { 'User-Agent': 'justedit-fetch-ocr-data' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if ((redirects || 0) >= 5) return reject(new Error('Too many redirects'));
        return resolve(get(new URL(res.headers.location, url).href, (redirects || 0) + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode + ' for ' + url)); }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

/* One file out of a (decompressed) ustar archive. */
function untar(buf, want) {
  let o = 0;
  while (o + 512 <= buf.length) {
    const name = buf.subarray(o, o + 100).toString('utf8').split('\0')[0];
    if (!name) break;
    const prefix = buf.subarray(o + 345, o + 500).toString('utf8').split('\0')[0];
    const size = parseInt(buf.subarray(o + 124, o + 136).toString('utf8').split('\0')[0].trim() || '0', 8);
    const full = prefix ? prefix + '/' + name : name;
    if (full === want) return buf.subarray(o + 512, o + 512 + size);
    o += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}

function check(buf, want, what) {
  if (buf.length !== want[0]) throw new Error(what + ': ' + buf.length + ' bytes, PACKS says ' + want[0]);
  const h = sha256(buf);
  if (h !== want[1]) throw new Error(what + ': sha256 ' + h + ', PACKS says ' + want[1]);
  return buf;
}
function cached(sub, id, want) {
  const f = path.join(cacheDir(), sub, id + '.traineddata');
  if (!fs.existsSync(f)) return null;
  const b = fs.readFileSync(f);
  try { return check(b, want, 'cached ' + sub + '/' + id); } catch (e) { fs.unlinkSync(f); return null; }
}
function keep(sub, id, buf) {
  const d = path.join(cacheDir(), sub);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, id + '.traineddata'), buf);
}

async function fetchFast(p) {
  let b = cached('tessdata_fast', p.id, p.fast);
  if (!b) { b = check(await get(FAST_URL + p.id + '.traineddata'), p.fast, p.id + ' (fast)'); keep('tessdata_fast', p.id, b); }
  return b;
}
async function fetchBest(p) {
  if (!p.best) throw new Error(p.id + ': no best_int copy on the npm registry');
  let b = cached('best_int', p.id, p.best);
  if (b) return b;
  const meta = JSON.parse((await get(NPM + p.id)).toString('utf8'));
  const v = meta.versions && meta.versions[NPM_VERSION];
  if (!v || !v.dist || !v.dist.tarball || !v.dist.integrity) throw new Error(p.id + ': no ' + NPM_VERSION + ' tarball on the npm registry');
  const tgz = await get(v.dist.tarball);
  const m = /^sha512-(.+)$/.exec(v.dist.integrity);
  if (!m || crypto.createHash('sha512').update(tgz).digest('base64') !== m[1]) throw new Error(p.id + ': the tarball does not match its registry integrity');
  const gz = untar(zlib.gunzipSync(tgz), 'package/' + BEST_DIR + '/' + p.id + '.traineddata.gz');
  if (!gz) throw new Error(p.id + ': the tarball has no ' + BEST_DIR + ' file');
  b = check(zlib.gunzipSync(gz), p.best, p.id + ' (best_int)');
  keep('best_int', p.id, b);
  return b;
}

/* The catalogue table in le-pdf-ocr.js (scripts/build.js reads it into assets/data/models.json). Each file is one entry
   on its own line, sha256 just before its path and bytes and licence just after it, so the build's midpoint scan gives
   each entry its own values (tests/pdf-ocr-tiers.test.js checks this). */
function catalogueBlock() {
  const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const rows = PACKS.map((p, i) => {
    const fast = '{ sha256: ' + q(p.fast[1]) + ', path: ' + q(fastPath(p)) + ', bytes: ' + p.fast[0] + ", licence: 'Apache-2.0 (tessdata_fast)' }";
    const best = p.best ? '{ sha256: ' + q(p.best[1]) + ', path: ' + q(bestPath(p)) + ', bytes: ' + p.best[0] + ", licence: 'Apache-2.0 (tessdata_best, integer)' }" : 'null';
    return '    T(' + q(p.id) + ', ' + q(p.label) + ', ' + q(p.script) + ', ' + (p.rtl ? 1 : 0) + ', ' + fast + ',\n      ' + best + ')' + (i < PACKS.length - 1 ? ',' : '');
  });
  return '  /* BEGIN catalogue: generated by node scripts/fetch-ocr-data.js --catalogue from its PACKS table (do not edit by hand) */\n' +
    '  var PACKS = [\n' + rows.join('\n') + '\n  ];\n  /* END catalogue */';
}
const BLOCK_RE = /  \/\* BEGIN catalogue:[\s\S]*?\/\* END catalogue \*\//;

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--catalogue') || args.includes('--check')) {
    const src = fs.readFileSync(CATALOGUE, 'utf8');
    if (!BLOCK_RE.test(src)) throw new Error('No generated catalogue block in ' + path.relative(ROOT, CATALOGUE));
    const next = src.replace(BLOCK_RE, () => catalogueBlock());
    if (args.includes('--check')) {
      if (next.replace(/\r\n/g, '\n') !== src.replace(/\r\n/g, '\n')) { console.error('assets/js/le-pdf-ocr.js is out of date: run node scripts/fetch-ocr-data.js --catalogue'); process.exit(1); }
      console.log('Catalogue matches PACKS (' + PACKS.length + ' languages).');
      return;
    }
    fs.writeFileSync(CATALOGUE, next);
    console.log('Wrote ' + PACKS.length + ' languages into ' + path.relative(ROOT, CATALOGUE) + '. Run node scripts/build.js to refresh assets/data/models.json.');
    return;
  }
  const bestInt = args.includes('--best-int');
  const want = args.filter((a) => !a.startsWith('--'));
  if (!want.length) {
    console.log('Languages (fast / best_int):');
    PACKS.forEach((p) => console.log('  ' + p.id.padEnd(9) + p.label.padEnd(30) + mb(p.fast[0]).padStart(9) + (p.best ? mb(p.best[0]).padStart(10) : '         -')));
    console.log('\nUsage: node scripts/fetch-ocr-data.js <id ...> | all   [--best-int]   |   --catalogue | --check');
    console.log('Shared cache: ' + cacheDir());
    return;
  }
  const list = want.includes('all') ? PACKS.filter((p) => bestInt ? p.best : p.id !== 'eng') : PACKS.filter((p) => want.includes(p.id));
  const unknown = want.filter((w) => w !== 'all' && !PACKS.some((p) => p.id === w));
  if (unknown.length) throw new Error('Unknown language: ' + unknown.join(', '));
  const dest = bestInt ? DEST_BEST : DEST_FAST;
  fs.mkdirSync(dest, { recursive: true });
  for (const p of list) {
    if (!bestInt && p.id === 'eng') { console.log('eng: the English fast data is committed (assets/models/ocr/eng.traineddata)'); continue; }
    process.stdout.write((bestInt ? 'best_int ' : 'fast ') + p.id + ' ... ');
    const buf = bestInt ? await fetchBest(p) : await fetchFast(p);
    fs.writeFileSync(path.join(dest, p.id + '.traineddata'), buf);
    console.log(buf.length + ' bytes, sha256 ' + sha256(buf).slice(0, 16) + ' -> ' + path.relative(ROOT, path.join(dest, p.id + '.traineddata')));
  }
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { PACKS, catalogueBlock, BLOCK_RE, fastPath, bestPath, cacheDir };
