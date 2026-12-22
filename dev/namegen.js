// Unwip - name ideas (no AI): first, middle and last names, each rolled on its own, with the whole name previewed at
// the bottom. The lists come from real naming traditions (medieval Europe, today's world, everyday English), plus
// invented names built from real sound patterns and place names built the way real ones are. No stock "fantasy"
// names: no Kael, no Lyra, nothing "Ashen" or "Vale".
window.UnwipNames = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const { $, $$, esc, S } = U;
  const R = a => a[Math.floor(Math.random() * a.length)];
  const split = s => s.trim().split(/\s+/);

  const L = {
    // medieval and early-modern Europe (English, Norman, Welsh, Cornish, Norse, German, French)
    oldF: split(`Agnes Alys Avice Beatrix Cecily Clemence Edith Elspeth Emmeline Ermengarde Gisela Gunhild Hawise Hedda Ingrith Isobel Joan Juliana
      Mabel Margery Matilda Petronel Rohese Sibyl Thomasina Ysolde Brigid Eithne Morwenna Tamsin Wenna Branwen Rhonwen Odile Perrine Sabine Ottilie
      Astrid Sigrid Ragna Solveig Hild Aldith Wulfrun Gwenllian Nest Orable Amice Dulcie Felise Gytha Lettice Maud Osanna Parnel Rosamund Tiffany`),
    oldM: split(`Aldric Anselm Baldwin Bertram Conrad Cuthbert Drogo Eadric Fulk Gervase Godfrey Hamon Hereward Hugh Ivo Lambert Leofric Osbert
      Piers Ralf Reynard Roderic Swithin Thurstan Walter Wystan Brannoc Cadoc Emrys Gethin Idris Madoc Rhodri Tudur Ulf Torvald Halvard Einar Leif Odo
      Tancred Amaury Aymer Guiscard Alard Benedict Crispin Edmund Faramond Gilbert Jocelin Matthias Nicol Oswin Ranulf Simund Theobald Warin`),
    oldL: split(`Barrow Brewer Carver Cobb Coldwell Crane Dyer Fairweather Fletcher Furnival Gannet Hardacre Harrow Holloway Kemp Lark Longshanks
      Marlow Merrick Mudge Nettleship Oakes Pennock Quill Reeve Ridley Sayer Shepherd Skelton Tanner Thatcher Trask Varley Wainwright Warrender
      Weaver Whitlock Wolsey Yarrow Drummond Ashby Bracegirdle Catesby Despenser Gaunt Hawtrey Lovell Mortimer Pole Scrope Tyrrell Vachell Wake`),
    // today's world, many places
    nowF: split(`Amara Bao Dagny Farida Ines Leilani Nadia Priya Saoirse Uma Ximena Zofia Ngozi Mei Lucía Anouk Esi Ilse Kalinda Mirela Nilufar
      Rania Valentina Ayesha Bethan Chiara Dalia Elif Fenna Greta Hana Ingrid Jolene Keiko Leticia Marisol Nkechi Oona Paloma Rukmini Sunniva Tamar
      Wanjiru Yara Zuzana Adaeze Birte Carmen Divya Eszter`),
    nowM: split(`Bao Chidi Emeka Goran Haruto Jun Kofi Mateus Oskar Quang Rafael Tomasz Vikram Yusuf Arjun Teodor Kenji Bjørn Dmitri Hamid Joaquín
      Lior Pavel Sione Tariq Wiremu Ade Bastian Cosmin Davi Emil Farid Gideon Hiroshi Ismail Jarek Kwame Lukas Matteo Nikhil Obi Paulo Rasmus
      Santiago Tobias Vusi Wojciech Yannick Zoran Anders Bilal`),
    nowL: split(`Okafor Nakamura Lindqvist Petrov Haddad Castellanos Novak Sørensen Achterberg Kowalski Zhou Ferreira Adeyemi Takahashi Moreau Brandt
      Iyer Quispe Halloran Varga Ndiaye Osei Lund Reyes Vasquez Bergström Okoye Szabo Tran Kaur Gallagher Ishikawa Mendoza Yilmaz Abara Delacroix
      Eriksen Fonseca Grünewald Hossain Ivanova Jovanović Kariuki Lopes Mwangi Nguyen Oyelaran Pereira Rasmussen Silva Tanaka Urquhart Volkov`),
    // everyday English (contemporary and LitRPG)
    dayF: split(`Abby Becky Chloe Dani Ellie Fran Gemma Hannah Izzy Jess Kate Lauren Megan Nat Olivia Paige Rachel Sophie Tash Vicky Zoe Amy Beth
      Claire Donna Emma Fiona Grace Holly Jade Kerry Lucy Molly Nicola Rosie Sam Tara`),
    dayM: split(`Adam Ben Callum Dave Ethan Finn Gary Harry Jake Kyle Liam Matt Nathan Ollie Pete Rob Sam Tom Will Zach Alfie Brad Chris Dean Ed
      Frank Greg Jamie Kev Luke Mike Neil Owen Rich Steve Tony`),
    dayL: split(`Smith Jones Taylor Brown Wilson Evans Thomas Johnson Roberts Walker Wright Robinson Thompson White Hughes Edwards Green Hall Wood
      Harris Lewis Martin Jackson Clarke Clark Turner Hill Scott Cooper Morris Ward Moore King Watson Baker Harrison Morgan Patel Young Allen
      Mitchell James Anderson Phillips Lee Bell Parker Davies Kelly Bennett`),
    // player handles
    hAdj: split(`Lazy Grim Tiny Salty Feral Sleepy Crispy Rusty Lucky Moody Soggy Bold Sneaky Angry Polite Spicy Wobbly Quiet Loud Sticky Frosty Cheap
      Feisty Clumsy Humble Smug Noble Sad Dizzy Jolly Nervous Brave Mild Tired Hungry`),
    hNoun: split(`Goose Toast Badger Spoon Gnome Pickle Wrench Turnip Mango Kettle Waffle Otter Llama Crumpet Ferret Biscuit Noodle Pigeon Moth
      Walrus Muffin Sprout Tadpole Brick Cabbage Hamster Possum Beetle Parsnip Crab Gherkin Teapot Lobster Sock Donut`),
    // ---- historic traditions (owner, 20 Dec). Real given names from each; surnames follow each tradition's own habit
    // (a father's name, a place, a trade), built below. Names of the most famous single figures are left out so a
    // random pair is unlikely to land on a real person.
    norseM: split(`Arne Asgeir Bjorn Egil Einar Eirik Finn Geir Grim Gunnar Hakon Halfdan Harald Hrolf Ingvar Ivar Ketil Knut Leif Magnus Olaf Orm
      Rolf Sigurd Skuli Snorri Stein Sven Thorbjorn Thorfinn Thorgeir Thorkel Thorstein Toki Ulf Vagn Vigfus Hallvard Gudmund Bardi Kari Flosi Hoskuld Gizur`),
    norseF: split(`Asa Aslaug Astrid Aud Bergthora Freydis Gudrid Gudrun Gunnhild Gyda Halla Hallgerd Helga Hild Ingibjorg Ingrid Jorunn Ragnhild
      Sigrid Solveig Svanhild Thora Thordis Thorgerd Thorunn Thyra Unn Valgerd Vigdis Yrsa Alfhild Bera Dalla Groa Herdis Oddny`),
    norseDad: split('Eirik Olaf Bjorn Harald Sigurd Gunnar Ivar Leif Knut Thorstein Hakon Einar Ulf Sven Halfdan Ketil Grim Thorkel Egil Finn Orm Hrolf Gudmund Thorfinn'),
    norseBy: ['the Red', 'the Black', 'the White', 'the Tall', 'the Stout', 'the Wise', 'the Silent', 'the Lucky', 'the Old', 'the Young', 'the Deep-Minded', 'the Far-Travelled', 'Flat-Nose', 'the Lame', 'the Strong', 'Long-Leg'],
    gerM: split(`Adalbert Arnulf Berengar Bernhard Dagobert Dietrich Eberhard Ekkehard Gerhard Gerold Gottfried Gunther Hartmann Heinrich Hildebrand
      Liutpold Lothar Ludwig Meinhard Otto Reinhard Rudolf Ulrich Volker Walther Wilhelm Wolfram Burkhard Hagen Alaric Widukind Sigmund Engelbert Folkmar Gebhard Ruprecht`),
    gerF: split(`Adelheid Bertha Brunhild Clotilde Gerberga Gisela Gertrud Hedwig Hildegard Ida Irmgard Kunigunde Liutgard Mathilde Mechthild Richenza
      Roswitha Swanhild Theodelinda Uta Walburga Amalaberga Bertrada Radegund Oda Hemma Gundrada Ermentrude Engelberga Herlinde Reglindis`),
    gerTrade: split('Müller Schmidt Weber Fischer Becker Zimmermann Köhler Jäger Schäfer Wagner Schreiber Kessler Bauer Vogt Ritter Schulte Brenner Fassbinder Glaser Seiler'),
    gerA: split('Hohen Alten Wolfs Falken Eber Hirsch Wald Lichten Schwarzen Rauhen Greifen Adlers Bären Reichen Weissen Roten Neuen Krähen'),
    gerB: ['burg', 'berg', 'fels', 'stein', 'eck', 'au', 'tal', 'feld', 'bach', 'heim', 'wald', 'brunn'],
    jpM: split(`Akira Daichi Takeshi Hiroshi Kenji Masaru Tadashi Yoshiro Isamu Jiro Saburo Shiro Goro Ichiro Taro Kenta Shinji Tetsuo Noboru Minoru
      Makoto Kazuo Hideo Nobuo Susumu Yasuo Katsuro Genji Kojiro Gennosuke Shinnosuke Heisuke Kansuke Tasuke Matabei Gonbei Yahei Kihei Seibei Jinbei
      Sojiro Eijiro Kotaro Rintaro Shintaro Kentaro`),
    jpF: split(`Aiko Akemi Chiyo Emi Fumiko Hana Haruko Kaede Kiku Kiyo Mariko Michiko Miyo Natsu Sachiko Setsuko Shizu Sumi Tomoe Ume Yae Yuki
      Yuriko Ayame Chika Hisa Kane Masa Mitsu Nobu Rin Sada Tama Toki Tsuru Kayo Fuji Ine Sayo Tae`),
    jpL: split(`Abe Aoki Endo Fujita Hayashi Hirano Ikeda Inoue Ishikawa Ito Kato Kimura Kobayashi Kondo Matsumoto Miyamoto Mori Murakami Nakagawa
      Nakamura Nishimura Ogawa Okada Ono Saito Sakamoto Sasaki Shimizu Takahashi Tamura Tanaka Ueda Wada Watanabe Yamada Yamaguchi Yamamoto Yoshida
      Hasegawa Ishida Kuroda Maeda Sugiyama Noguchi Morita Uchida Kikuchi Iwasaki`),
    romM: split('Marcus Lucius Gaius Quintus Titus Publius Aulus Decimus Sextus Gnaeus Tiberius Manius Servius Appius Numerius Spurius'),
    romGens: split(`Aemilius Antonius Aurelius Caecilius Calpurnius Cassius Claudius Cornelius Domitius Fabius Flavius Fulvius Horatius Junius Licinius
      Livius Lucretius Marcius Octavius Papirius Pompeius Porcius Sempronius Servilius Sulpicius Terentius Tullius Valerius Vibius Vitellius`),
    romCog: split(`Rufus Longus Crassus Varro Balbus Celer Corvus Dento Falco Florus Gallus Lentulus Macer Naso Niger Paullus Pictor Piso Priscus Pulcher
      Scaeva Severus Silanus Strabo Tubero Turdus Varus Vetus Albinus Flaccus`),
    grM: split(`Nikandros Theron Lysandros Kleitos Demetrios Philon Xenon Kallias Timon Diokles Euandros Menandros Nikias Straton Zenon Agathon Damon
      Heron Iason Lykos Myron Nestor Orestes Pyrrhos Sosthenes Telamon Archias Hippias Polydoros Theokles Antenor Eumenes Kleon Phaidros`),
    grF: split(`Agathe Berenike Chloe Damaris Eirene Phoebe Ianthe Kallisto Melitta Nikaia Rhode Thais Xanthe Zoe Kleio Daphne Eudora Galene Ione
      Korinna Lysandra Myrto Nysa Philomela Theano Timo Aspasia Hipparchia Praxilla Telesilla Anyte Erinna`),
    grCity: split('Athens Corinth Thebes Argos Miletos Ephesos Rhodes Samos Delos Naxos Chios Megara Syracuse Kyrene Pergamon Smyrna Knidos Elis Tegea Abdera'),
    slM: split(`Vladimir Yaroslav Sviatoslav Mstislav Boris Gleb Igor Oleg Vsevolod Rostislav Dobrynya Radomir Bogdan Miroslav Stanislav Borislav
      Vratislav Kazimir Bronislav Izyaslav Vyacheslav Yaropolk Lubomir Ratibor Svetozar Tihomir Velimir`),
    slF: split(`Olga Ludmila Milena Dobrava Zlata Vesna Rada Mira Bogdana Yaroslava Predslava Dragomira Miroslava Vera Bozhena Danica Jarmila
      Libuse Zdenka Radmila Stanislava Vladislava Zora Milica Dubravka Snezhana Lada Zhivana`),
    slDad: [['Boris', 'ovich', 'ovna'], ['Gleb', 'ovich', 'ovna'], ['Igor', 'evich', 'evna'], ['Oleg', 'ovich', 'ovna'], ['Vladimir', 'ovich', 'ovna'], ['Yaroslav', 'ich', 'na'], ['Mstislav', 'ich', 'na'],
      ['Bogdan', 'ovich', 'ovna'], ['Miroslav', 'ovich', 'ovna'], ['Stanislav', 'ovich', 'ovna'], ['Radomir', 'ovich', 'ovna'], ['Vsevolod', 'ovich', 'ovna'], ['Rostislav', 'ovich', 'ovna'], ['Kazimir', 'ovich', 'ovna'], ['Lubomir', 'ovich', 'ovna'], ['Velimir', 'ovich', 'ovna']],
    cyM: split('Rhys Owain Llywelyn Gruffudd Maredudd Hywel Iorwerth Cadell Bleddyn Madog Ifor Dafydd Gwion Cynan Einion Goronwy Ieuan Morgan Rhodri Tudur Trahaearn Cadwgan Elidir Heilyn'),
    cyF: split('Angharad Nest Gwenllian Gwladus Tangwystl Lleucu Efa Mared Morfudd Dyddgu Eleri Tegwen Generys Gwerful Hunydd Myfanwy Perweur Senena Susanna Tudful'),
    gaM: split('Aodh Brian Cathal Conall Cormac Diarmait Domhnall Eoghan Fergus Fionn Niall Oisin Ruaidri Tadhg Cian Lorcan Murchadh Donnchadh Ailill Colm Fiachra Flann Muirchertach Cellach'),
    gaF: split('Aoife Brighid Caoimhe Deirdre Eimear Fionnuala Grainne Niamh Orlaith Sadhbh Sorcha Una Dearbhail Gormlaith Eithne Lasair Muirenn Ailbhe Derbforgaill Finnguala'),
    gaDad: split('Cormaic Néill Aodha Briain Cathail Domhnaill Fergusa Diarmata Taidg Murchada Conaill Eogain Fiachrach Flainn Cellaig Lorcáin')
  };
  // invented names from real sound patterns (Germanic / Romance / Slavic-ish), not stock fantasy syllables
  const INV = {
    start: split('Bar Bor Cal Dag Dor Ed Fal Ger Gor Hal Hed Ing Jor Kas Lod Lud Mag Mer Nor Od Os Per Rad Ros Sig Tam Tor Ul Var Ved Wen Yor Zed Bran Drav Grim Stef Tav'),
    midF: ['', '', 'i', 'e', 'el', 'en', 'ar', 'is'], endF: ['a', 'ia', 'ine', 'ette', 'ild', 'una', 'ika', 'ola', 'gard', 'is'],
    midM: ['', '', 'o', 'e', 'an', 'er', 'ul'], endM: ['ric', 'mund', 'o', 'an', 'ek', 'ard', 'win', 'ulf', 'or', 'ian', 'as', 'it'],
    lastStart: split('Brack Hol Kes Dun Tav Lin Mor Cal Pen Gol Wex Sund Hart Rud Stav Farn Abb Lod Skel Hask Wend Blen Cran Hun Kil Ross Sel Bran'),
    lastEnd: ['er', 'ing', 'ley', 'wick', 'stead', 'ford', 'dale', 'mouth', 'ton', 'ham', 'well', 'more', 'combe', 'den', 'by', 'holm', 'garth', 'ett', 'ock', 'iss', 'ovic', 'enko', 'berg']
  };
  const tidy = s => { s = s.replace(/([aeiou])\1+/g, '$1').replace(/(.)\1\1/g, '$1$1').replace(/oa|ao|eo|ua|ae(?!l)/g, m => m[0]).replace(/([aeiou])([aeiou])([aeiou])/g, '$1$2'); return s[0].toUpperCase() + s.slice(1).toLowerCase(); };
  const invFirst = lean => { const f = lean === 'f' || (lean === 'any' && Math.random() < 0.5); return tidy(R(INV.start) + (f ? R(INV.midF) + R(INV.endF) : R(INV.midM) + R(INV.endM))); };
  const invLast = () => tidy(R(INV.lastStart) + R(INV.lastEnd));
  const place = () => { const m = window.UnwipMaps && window.UnwipMaps.placeName; return m ? m() : invLast(); };

  // each style: a name for its button, a first name for a lean ('f', 'm' or 'any') and a surname for the same lean (some
  // traditions give a daughter and a son different surnames)
  const fm = (lean, F, M) => R(lean === 'f' ? F : lean === 'm' ? M : [...F, ...M]);
  const isF = lean => lean === 'f' || (lean !== 'm' && Math.random() < 0.5);
  const STYLES = {
    old: { name: 'Old-world fantasy', first: lean => fm(lean, L.oldF, L.oldM), last: () => Math.random() < 0.2 ? 'of ' + place() : R(L.oldL) },
    made: { name: 'Invented fantasy', first: lean => invFirst(lean), last: () => Math.random() < 0.15 ? 'of ' + place() : invLast() },
    scifi: { name: 'Sci-fi', first: lean => fm(lean, L.nowF, L.nowM), last: () => Math.random() < 0.12 ? R(L.nowL) + '-' + R(L.nowL) : R(L.nowL) },
    today: { name: 'Contemporary / LitRPG', first: lean => fm(lean, L.dayF, L.dayM), last: () => R(L.dayL) },
    // historic
    norse: { name: 'Norse (Viking Age)', hist: 1, first: lean => fm(lean, L.norseF, L.norseM), last: lean => Math.random() < 0.2 ? R(L.norseBy) : R(L.norseDad) + (isF(lean) ? 'sdottir' : 'sson'),
      note: 'A Norse surname is the father’s name: Eiriksson for a son, Eiriksdottir for a daughter. Some people were known by a byname instead.' },
    german: { name: 'Germanic (medieval)', hist: 1, first: lean => fm(lean, L.gerF, L.gerM), last: () => Math.random() < 0.55 ? 'von ' + R(L.gerA) + R(L.gerB) : R(L.gerTrade) },
    japan: { name: 'Japanese', hist: 1, first: lean => fm(lean, L.jpF, L.jpM), last: () => R(L.jpL),
      note: 'In Japanese order the family name comes first: the name below would be said last name, then first.' },
    roman: { name: 'Roman', hist: 1, first: lean => lean === 'f' || (lean === 'any' && Math.random() < 0.5) ? R(L.romGens).replace(/us$/, 'a') : R(L.romM),
      last: lean => lean === 'f' ? R(L.romGens).replace(/us$/, 'a') : lean === 'm' ? R(L.romGens) + (Math.random() < 0.6 ? ' ' + R(L.romCog) : '') : R(L.romCog),
      note: 'A Roman man had a personal name, a family name and often a nickname (Marcus Valerius Corvus). A woman went by the family name in its -a form, so pick Feminine or Masculine for names that fit together.' },
    greek: { name: 'Ancient Greek', hist: 1, first: lean => fm(lean, L.grF, L.grM), last: lean => Math.random() < 0.5 ? 'of ' + R(L.grCity) : (isF(lean) ? 'daughter of ' : 'son of ') + R(L.grM),
      note: 'Ancient Greeks had one name, told apart by their father or their city.' },
    slavic: { name: 'Slavic (medieval)', hist: 1, first: lean => fm(lean, L.slF, L.slM), last: lean => { const d = R(L.slDad); return d[0] + (isF(lean) ? d[2] : d[1]); },
      note: 'The second name is the father’s: -ovich for a son, -ovna for a daughter.' },
    welsh: { name: 'Welsh (medieval)', hist: 1, first: lean => fm(lean, L.cyF, L.cyM), last: lean => { const d = R(L.cyM); return isF(lean) ? 'ferch ' + d : (/^[AEIOU]/.test(d) ? 'ab ' : 'ap ') + d; },
      note: '“ap” means son of and “ferch” daughter of, followed by the father’s name.' },
    gaelic: { name: 'Irish (Gaelic)', hist: 1, first: lean => fm(lean, L.gaF, L.gaM), last: lean => (isF(lean) ? 'ingen ' : 'mac ') + R(L.gaDad),
      note: '“mac” means son of and “ingen” daughter of, followed by the father’s name.' }
  };

  // ---- beyond people (owner, 20 Dec): places, peoples, groups and LitRPG extras. All built from plain word lists at
  // random on this device (no AI), in the same spirit as the names: grounded words, nothing lifted from a franchise.
  const stem = () => tidy(R(INV.lastStart) + R(['en', 'er', 'ing', 'ley', 'ow', 'ett', 'ock', 'well']));
  const W = {
    region: split('Marches Reach Fells Wolds Fens Downs Moors Weald Levels Hundreds Riding Flats Heath Barrens Uplands Lowlands Shore Coast'),
    riverA: split('Wen Tam Ald Der Nid Cal Yar Sev Tor Lod Wend Hel Bran Mer Ren Sor Ket Ous Fen Lim'), riverB: ['', 'e', 'er', 'ow', 'en', 'el', 'and', 'le', 'ey', 'ock'],
    hill: split('Fell Pike Tor Crag Edge Law Knott Head Horn Peak Scar Barrow Rigg Howe'),
    wood: split('Wood Forest Chase Holt Weald Hanger Shaw Copse Thicket Grove Carr'),
    innA: split('Red White Black Golden Green Blue Old Three Crooked Laughing Sleeping Drowned Blind Merry Silent Hungry Lame Gilded Wandering Patient'),
    innB: split('Hart Swan Bell Plough Anchor Crown Lamb Boar Fox Goose Oak Barrel Lantern Wheel Kettle Heron Magpie Hound Stag Bull Rose Fiddle Pony Miller Ferryman'),
    shipA: split('Swift Dawn Grey Merry Bold Lucky Patient Sea Storm Wind North Salt Morning Silver Fair Steady Bright Homeward'),
    shipB: split('Gull Heron Tern Petrel Maid Wake Star Venture Promise Fortune Wanderer Cormorant Kestrel Dolphin Pilgrim Resolve Tide Lark'),
    pplA: split('Ald Bren Cor Dun Fal Gar Hal Ist Jur Kes Lom Mar Nor Ost Pel Sarn Tol Ul Var Wes Zan Thren Skar Drel Mov Ket Oru Vash'),
    pplC: ['ari', 'eni', 'ori', 'ani', 'ans', 'ish', 'ites', 'ar', 'en', 'im', 'ae', 'uri', 'eth', 'ovar', 'enes'],
    folkA: split('Stone Marsh Reed Salt Moss Deep Tall Grey Night River Hill Dune Frost Thorn Tide Barrow Hollow Burrow Cliff Lake Bog Root Mist Kiln'),
    folkB: ['folk', 'kin', 'born', 'walkers', 'backs', 'hands', 'eyes', 'people', 'dwellers', 'singers', 'herders', 'wardens', 'diggers', 'weavers'],
    guildA: split('Worshipful Honest Free Ancient Sworn United Loyal Humble Chartered'),
    trade: split('Chandlers Coopers Dyers Fullers Glovers Masons Mercers Salters Tanners Vintners Wheelwrights Lamplighters Ferrymen Mapmakers Bellfounders Ropemakers Scriveners Cartwrights Apothecaries Clockmakers Glassblowers Netmakers'),
    ordA: split('Grey Quiet Open Last Long Mended Patient Narrow Hidden Unlit Bare Level Second Empty Broken Silent'),
    ordB: split('Road Lantern Bell Hand Watch Key Gate Ford Wheel Cup Ledger Thread Furrow Scale Door Candle Well'),
    ordC: split('Order Brothers Sisters Keepers Wardens Companions Servants Watchers'),
    bandA: split('Idle Late Sorry Lucky Borrowed Unpaid Second Muddy Honest Loud Hungry Spare Stubborn Ragged'),
    bandB: split('Hounds Magpies Sons Spears Lanterns Crows Shovels Coins Boots Drums Hands Brothers Daughters Kettles'),
    bandC: ['Company', 'Lances', 'Irregulars', 'Regulars', 'Free Company', 'Riders', 'Pikes'],
    crewA: split('Wharf Ditch Tallow Gutter Bridge Kiln Lime Rope Soot Brick Canal Market Tannery Quay Chapel'),
    crewB: ['Rats', 'Cats', 'Lads', 'Hands', 'Crew', 'Dogs', 'Sisters', 'Row Gang', 'Street Boys', 'Lane Mob', 'Yard Men'],
    skA: split('Power Quick Heavy Steady Keen Iron Silent Second Deep Sure Rapid Brutal Patient Twin Rising Low'),
    skB: split('Strike Step Guard Grip Draw Cleave Sense Wind Footing Throw Parry Lunge Breath Focus Sprint Bash Slash Feint Stance Riposte'),
    skR: ['', '', '', 'Minor ', 'Lesser ', 'Greater ', 'Improved ', 'Basic ', 'Advanced '],
    spA: split('Fire Frost Stone Storm Spark Light Water Wind Mud Thorn Mist Salt Iron Glass Smoke Root Tide Dust'),
    spB: split('Bolt Lance Wall Ward Burst Bind Veil Lash Shard Pulse Snare Mantle Step Shell Spike Ring Lantern Hand'),
    itA: ['Worn', 'Cracked', 'Sturdy', 'Fine', 'Masterwork', 'Rusted', 'Apprentice’s', 'Journeyman’s', 'Guard’s', 'Traveller’s', 'Hunter’s', 'Miner’s', 'Scout’s', 'Borrowed', 'Mended', 'Heirloom'],
    itB: split('Shortsword Hatchet Buckler Spear Dagger Longbow Mace Staff Boots Gloves Cloak Helm Hauberk Ring Amulet Belt Satchel Lantern Sling Cudgel'),
    itC: ['Steady Hands', 'the Long Road', 'Small Mercies', 'Quiet Steps', 'Second Chances', 'Warding', 'Vigour', 'Clarity', 'the Deep', 'Keen Sight', 'Good Timing', 'the Last Mile', 'Thrift', 'Sure Footing'],
    moA: split('Lesser Greater Dire Young Elder Feral Cave Marsh Tunnel Rot Bog Dust Scree Thorn Pale Horned Armoured Blind Mottled Giant'),
    moB: split('Rat Boar Wolf Spider Beetle Toad Crab Stag Viper Bat Lizard Hound Crow Eel Mole Wasp Slime Leech Centipede Bear Pike Newt'),
    moC: ['Matriarch', 'Alpha', 'Brood-mother', 'Stalker', 'Burrower', 'Spitter', 'Runt', 'Sentinel', 'Swarm', 'Hatchling'],
    clA: ['', '', 'Apprentice ', 'Novice ', 'Journeyman ', 'Adept ', 'Veteran '],
    clB: split('Spearman Warden Scout Hedge-mage Tinker Bonesetter Lamplighter Pathfinder Shieldbearer Herbalist Trapper Duellist Quartermaster Runesmith Cartographer Ferryman Bellringer Gleaner Saltwright Wayfinder')
  };
  const k = () => Math.random();
  const TABS = {
    people: { name: 'People' },
    places: { name: 'Places', kinds: {
      town: ['Town or village', () => place()],
      region: ['Region', () => k() < 0.7 ? 'The ' + place() + ' ' + R(W.region) : tidy(R(INV.lastStart) + R(['shire', 'land', 'mark', 'march']))],
      river: ['River', () => { const n = tidy(R(W.riverA) + R(W.riverB)); return k() < 0.6 ? 'River ' + n : n + ' ' + R(['Water', 'Burn', 'Beck', 'Brook']); }],
      hill: ['Hill or mountain', () => k() < 0.8 ? stem() + ' ' + R(W.hill) : 'Mount ' + stem()],
      wood: ['Forest', () => stem() + ' ' + R(W.wood)],
      inn: ['Inn or tavern', () => { const x = k(); return x < 0.6 ? `The ${R(W.innA)} ${R(W.innB)}` : x < 0.85 ? `The ${R(W.innB)} and ${R(W.innB)}` : `The ${R(W.trade).replace(/s$/, '')}’s Arms`; }],
      ship: ['Ship', () => k() < 0.75 ? `The ${R(W.shipA)} ${R(W.shipB)}` : `The ${R(W.shipB)} of ${place()}`] } },
    peoples: { name: 'Peoples', kinds: {
      nation: ['A people or nation', () => 'the ' + tidy(R(W.pplA) + R(W.pplC))],
      folk: ['Other folk', () => { const a = R(W.folkA), b = R(W.folkB); return 'the ' + (/^(folk|kin|born)$/.test(b) ? a + b : a + '-' + b); }] } },
    groups: { name: 'Groups', kinds: {
      guild: ['Guild or company', () => k() < 0.6 ? `The ${R(W.guildA)} Company of ${R(W.trade)}` : `The ${R(W.trade)}’ Guild of ${place()}`],
      order: ['Order', () => `The ${R(W.ordC)} of the ${R(W.ordA)} ${R(W.ordB)}`],
      house: ['Noble house', () => 'House ' + (k() < 0.5 ? R(L.oldL) : invLast())],
      band: ['Mercenary band', () => k() < 0.6 ? `The ${R(W.bandA)} ${R(W.bandB)}` : `${R(L.oldL)}’s ${R(W.bandC)}`],
      crew: ['Gang or crew', () => `The ${R(W.crewA)} ${R(W.crewB)}`] } },
    litrpg: { name: 'LitRPG', kinds: {
      skill: ['Skill', () => R(W.skR) + R(W.skA) + ' ' + R(W.skB)],
      spell: ['Spell', () => R(W.skR) + R(W.spA) + ' ' + R(W.spB)],
      item: ['Item', () => `${R(W.itA)} ${R(W.itB)}` + (k() < 0.35 ? ' of ' + R(W.itC) : '')],
      monster: ['Monster', () => `${R(W.moA)} ${R(W.moB)}` + (k() < 0.3 ? ' ' + R(W.moC) : '')],
      class: ['Class', () => R(W.clA) + R(W.clB)] } }
  };
  const ideas = (tab, kind, n = 10) => { const T = TABS[tab], K = T && T.kinds && (T.kinds[kind] || Object.values(T.kinds)[0]); return K ? uniq(K[1], n) : []; };
  // a name already in use, split into the parts the columns show ("Mina Harker" → Mina / Harker)
  const parts = (cur, mid) => { const w = String(cur || '').trim().split(/\s+/).filter(Boolean); if (!w.length || /^(untitled|new)$/i.test(w[0])) return null;
    return mid && w.length >= 3 ? { first: w[0], middle: w[1], last: w.slice(2).join(' ') } : { first: w[0], middle: '', last: w.slice(1).join(' ') }; };

  function handle() {
    const a = R(L.hAdj), n = R(L.hNoun), k = Math.random();
    return k < 0.3 ? a + n : k < 0.55 ? `${a}_${n}${Math.floor(Math.random() * 99) + 1}` : k < 0.75 ? `${n}${R(['Lord', 'King', 'Slayer', 'Enjoyer', 'Wrangler', 'Botherer'])}` : k < 0.9 ? `x${a}${n}x` : `${a.toLowerCase()}.${n.toLowerCase()}`;
  }
  const uniq = (fn, n) => { const out = new Set(); let tries = 0; while (out.size < n && tries++ < n * 12) out.add(fn()); return [...out]; };

  // ---- the dialog. opts.onUse(name) puts the name where it's needed (a character sheet, a Build sheet).
  // opts.current is the name already there: the columns start from it, so changing one part keeps the others, and each
  // column gets its own "Use … only" (owner, 20 Dec). opts.only = 'people' hides the other tabs.
  async function open(opts = {}) {
    const st = Object.assign({ tab: 'people', style: 'old', lean: 'any', middle: false, handle: false, kind: {} }, (() => { try { return JSON.parse(localStorage.getItem('unwip-namegen') || '{}'); } catch { return {}; } })());
    if (!STYLES[st.style]) st.style = 'old'; if (!TABS[st.tab] || opts.only) st.tab = opts.only || (TABS[st.tab] ? st.tab : 'people'); st.kind = st.kind || {};
    const pick = { first: '', middle: '', last: '', handle: '' };
    const base = parts(opts.current, st.middle), touched = {};
    let lists = {}, other = [], otherPick = '';
    const body = document.createElement('div'); body.className = 'ng';
    const S2 = () => STYLES[st.style] || STYLES.old;
    const roll = part => {
      if (part === 'first' || part === 'middle') lists[part] = uniq(() => S2().first(st.lean), 8);
      if (part === 'last') lists.last = uniq(() => S2().last(st.lean), 8);
      if (part === 'handle') lists.handle = uniq(handle, 8);
    };
    const rollAll = () => { ['first', 'middle', 'last', 'handle'].forEach(roll); for (const k of Object.keys(pick)) if (!pick[k] || !lists[k].includes(pick[k])) pick[k] = '';
      // the parts of the name already in use stay until that column is touched
      if (base) for (const k of ['first', 'middle', 'last']) if (!touched[k] && base[k]) pick[k] = base[k];
      pick.first = pick.first || lists.first[0]; pick.last = pick.last || lists.last[0]; if (st.middle) pick.middle = pick.middle || lists.middle[0]; if (st.handle) pick.handle = pick.handle || lists.handle[0]; };
    const full = () => [pick.first, st.middle ? pick.middle : '', pick.last].filter(Boolean).join(' ');
    const kindOf = () => { const K = TABS[st.tab].kinds; return K[st.kind[st.tab]] ? st.kind[st.tab] : Object.keys(K)[0]; };
    const rollOther = () => { other = ideas(st.tab, kindOf()); if (!other.includes(otherPick)) otherPick = other[0] || ''; };
    const shut = () => { const b = body.closest('.modal-back'); const c = b && b.querySelector('.m-foot .btn.ghost'); if (c) c.click(); };
    // one part only: the name in use with just that part changed
    const usePart = part => { if (!opts.onUse || !pick[part]) return;
      const b = base || { first: '', middle: '', last: '' }, n = { first: b.first, middle: b.middle, last: b.last }; if (part !== 'handle') n[part] = pick[part];
      const name = [n.first, n.middle, n.last].filter(Boolean).join(' '); if (!name) return;
      opts.onUse({ name, first: n.first, middle: n.middle, last: n.last, handle: part === 'handle' ? pick.handle : '' }); shut(); };
    const word = { first: 'first name', middle: 'middle name', last: 'last name', handle: 'handle' };
    const col = (part, label) => `<div class="ng-col" data-part="${part}"><div class="ng-head"><b>${label}</b><button type="button" class="icon-btn small" data-roll="${part}" title="New ${label.toLowerCase()} ideas (the others stay)">↻</button></div>
      ${lists[part].map(n => `<button type="button" class="ng-name ${pick[part] === n ? 'on' : ''}" data-pick="${esc(n)}">${esc(n)}</button>`).join('')}
      <input type="text" class="ng-own" data-own="${part}" placeholder="or type your own" value="${pick[part] && !lists[part].includes(pick[part]) ? esc(pick[part]) : ''}">
      ${opts.onUse ? `<button type="button" class="btn small ghost ng-use" data-use="${part}" title="Change only the ${word[part]} and keep the rest of the name as it is">Use ${word[part]} only</button>` : ''}</div>`;
    const tabsRow = () => opts.only ? '' : `<div class="ng-tabs" role="tablist">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" class="ng-tab ${st.tab === k ? 'on' : ''}" data-tab="${k}">${v.name}</button>`).join('')}</div>`;
    // the name styles in one drop-down (owner, 21 Dec: two rows of chips were cluttered): the usual ones, then Historic
    const opt = hist => Object.entries(STYLES).filter(([, v]) => !!v.hist === hist).map(([k, v]) => `<option value="${k}" ${st.style === k ? 'selected' : ''}>${v.name}</option>`).join('');
    const styleBox = () => `<label class="ng-style"><span class="ng-lab">Style</span><select data-style-pick aria-label="Name style">${opt(false)}<optgroup label="Historic">${opt(true)}</optgroup></select></label>`;
    const draw = () => {
      if (st.tab === 'people') {
        body.innerHTML = `${tabsRow()}
        <div class="ng-opts">
          <div class="ng-row2">${styleBox()}<div class="chip-row">${[['any', 'Any'], ['f', 'Feminine'], ['m', 'Masculine']].map(([k, l]) => `<button type="button" class="chip small ${st.lean === k ? 'on' : ''}" data-lean="${k}">${l}</button>`).join('')}</div>
          <label class="check"><input type="checkbox" data-opt="middle" ${st.middle ? 'checked' : ''}> Middle name</label>
          <label class="check"><input type="checkbox" data-opt="handle" ${st.handle ? 'checked' : ''}> Player handle (LitRPG)</label></div>
          ${S2().note ? `<p class="hint ng-note">${esc(S2().note)}</p>` : ''}</div>
        <div class="ng-cols n${2 + (st.middle ? 1 : 0) + (st.handle ? 1 : 0)}">${col('first', 'First')}${st.middle ? col('middle', 'Middle') : ''}${col('last', 'Last')}${st.handle ? col('handle', 'Handle') : ''}</div>
        <div class="ng-preview"><div><span class="ng-full">${esc(full() || '…')}</span>${st.handle && pick.handle ? `<span class="ng-h">“${esc(pick.handle)}”</span>` : ''}</div>
          <div class="ng-acts"><button type="button" class="btn small ghost" id="ng-all">↻ New ideas for all</button><button type="button" class="btn small" id="ng-copy">Copy</button></div></div>
        <p class="hint">Click a name to use it; ↻ above a column gives new ideas for just that part.${opts.onUse ? ' “Use … only” under a column changes that part and keeps the rest of the name.' : ''} Names come from real naming traditions and sound patterns, picked at random on this device (no AI).</p>`;
      } else {
        const K = TABS[st.tab].kinds, kd = kindOf();
        body.innerHTML = `${tabsRow()}
        <div class="ng-opts"><div class="chip-row">${Object.entries(K).map(([k, v]) => `<button type="button" class="chip ${kd === k ? 'on' : ''}" data-kind="${k}">${v[0]}</button>`).join('')}</div></div>
        <div class="ng-list" data-part="other">${other.map(n => `<button type="button" class="ng-name ${otherPick === n ? 'on' : ''}" data-other="${esc(n)}">${esc(n)}</button>`).join('')}</div>
        <input type="text" class="ng-own ng-own-wide" id="ng-other-own" placeholder="or type your own" value="${otherPick && !other.includes(otherPick) ? esc(otherPick) : ''}">
        <div class="ng-preview"><div><span class="ng-full">${esc(otherPick || '…')}</span></div>
          <div class="ng-acts"><button type="button" class="btn small ghost" id="ng-more">↻ New ideas</button><button type="button" class="btn small" id="ng-copy">Copy</button></div></div>
        <p class="hint">Click one to pick it. These are built from plain word lists at random on this device (no AI), so treat them as a starting point and change what you like.</p>`;
      }
      $$('[data-tab]', body).forEach(b => b.onclick = () => { st.tab = b.dataset.tab; save(); if (st.tab !== 'people') { otherPick = ''; rollOther(); } draw(); });
      $$('[data-style-pick]', body).forEach(b => b.onchange = () => { st.style = b.value; save(); for (const k of Object.keys(pick)) pick[k] = ''; rollAll(); draw(); });
      $$('[data-lean]', body).forEach(b => b.onclick = () => { st.lean = b.dataset.lean; save(); pick.first = ''; pick.middle = ''; roll('first'); roll('middle'); rollAll(); draw(); });
      $$('[data-opt]', body).forEach(c => c.onchange = () => { st[c.dataset.opt] = c.checked; save(); rollAll(); draw(); });
      $$('[data-roll]', body).forEach(b => b.onclick = () => { roll(b.dataset.roll); draw(); });
      $$('[data-pick]', body).forEach(b => b.onclick = () => { const p = b.closest('[data-part]').dataset.part; pick[p] = b.dataset.pick; touched[p] = true; draw(); });
      $$('[data-own]', body).forEach(i => i.oninput = () => { pick[i.dataset.own] = i.value.trim(); touched[i.dataset.own] = true; const f = $('.ng-full', body); if (f) f.textContent = full() || '…'; $$(`[data-part="${i.dataset.own}"] .ng-name`, body).forEach(x => x.classList.remove('on')); });
      $$('[data-use]', body).forEach(b => b.onclick = () => usePart(b.dataset.use));
      $$('[data-kind]', body).forEach(b => b.onclick = () => { st.kind[st.tab] = b.dataset.kind; save(); otherPick = ''; rollOther(); draw(); });
      $$('[data-other]', body).forEach(b => b.onclick = () => { otherPick = b.dataset.other; draw(); });
      const oo = $('#ng-other-own', body); if (oo) oo.oninput = () => { otherPick = oo.value.trim(); const f = $('.ng-full', body); if (f) f.textContent = otherPick || '…'; $$('.ng-list .ng-name', body).forEach(x => x.classList.remove('on')); };
      const all = $('#ng-all', body); if (all) all.onclick = () => { for (const k of Object.keys(pick)) pick[k] = ''; rollAll(); draw(); };
      const more = $('#ng-more', body); if (more) more.onclick = () => { otherPick = ''; rollOther(); draw(); };
      $('#ng-copy', body).onclick = () => U.copyText(st.tab === 'people' ? full() + (st.handle && pick.handle ? ` (${pick.handle})` : '') : otherPick).then(ok => U.toast(ok ? 'Copied.' : 'Couldn’t copy here.', ok ? '' : 'warn'));
    };
    const save = () => { try { localStorage.setItem('unwip-namegen', JSON.stringify(st)); } catch {} };
    rollAll(); if (st.tab !== 'people') rollOther(); draw();
    const v = await U.modal({ title: 'Name ideas', body, wide: true, buttons: [{ label: 'Close', value: null, kind: 'ghost' }, ...(opts.onUse ? [{ label: opts.useLabel || 'Use this name', value: 'use', kind: 'primary' }] : [])] });
    if (v !== 'use') return;
    if (st.tab !== 'people') { if (otherPick) opts.onUse({ name: otherPick, first: '', middle: '', last: '', handle: '' }); return; }
    if (full()) opts.onUse({ name: full(), first: pick.first, middle: st.middle ? pick.middle : '', last: pick.last, handle: st.handle ? pick.handle : '' });
  }

  // ---- on a character sheet: puts the name in the title and the Full name / Name line (and Player handle if there is one)
  // put the caret at the end of a line and type there (so Undo takes it back like typing)
  function addAtEnd(p, text) {
    const r = document.createRange(); r.selectNodeContents(p); r.collapse(false);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); document.execCommand('insertText', false, text);
  }
  function useOnSheet(n) {
    const title = document.getElementById('doc-title');
    if (title) { title.value = n.name; title.dispatchEvent(new Event('input', { bubbles: true })); title.dispatchEvent(new Event('change', { bubbles: true })); }
    const set = (re, val) => {
      if (!val) return;
      const p = [...U.editor.querySelectorAll('p')].find(x => re.test(x.textContent || '')); if (!p) return;
      const t = p.textContent, i = t.indexOf(':') + 1; const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let node, at = 0, r = document.createRange(), started = false;
      while ((node = w.nextNode())) { const len = node.nodeValue.length; if (!started && at + len >= i) { r.setStart(node, i - at); started = true; } at += len; r.setEnd(node, node.nodeValue.length); }
      if (!started) return; const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      document.execCommand('insertText', false, ' ' + val);
    };
    set(/^\s*(full name|name)\s*:/i, n.name);
    // the handle (beta, 19 Dec: it went nowhere on a sheet with no "Player handle:" line): its own line if the sheet has
    // one, else added to "Aliases:" (so Appears in finds it in the chapters too), else a new "Player handle:" line
    // under the name
    if (n.handle) {
      const line = re => [...U.editor.querySelectorAll('p')].find(x => re.test(x.textContent || ''));
      const own = line(/^\s*player handle\s*:/i), al = line(/^\s*aliases\s*:/i);
      if (own) set(/^\s*player handle\s*:/i, n.handle);
      else if (al) { const rest = (al.textContent.split(':').slice(1).join(':') || '').trim(); if (!rest.split(/\s*,\s*/).includes(n.handle)) addAtEnd(al, rest ? ', ' + n.handle : ' ' + n.handle); }
      else { const nm = line(/^\s*(full name|name)\s*:/i); if (nm) { const p = nm.cloneNode(false); p.textContent = 'Player handle: ' + n.handle; nm.after(p); } }
    }
    U.scheduleSave(); U.toast(n.handle ? `Named ${esc(n.name)} (${esc(n.handle)}).` : `Named ${esc(n.name)}.`);
  }
  const sheetName = () => { const t = document.getElementById('doc-title'); return t ? t.value : ''; };
  { const b = document.getElementById('btn-names'); if (b) b.onclick = () => open({ onUse: useOnSheet, current: sheetName() }); }
  return { open, useOnSheet, sheetName, STYLES, TABS, ideas, _test: { handle, invFirst, invLast, parts } };
})();
