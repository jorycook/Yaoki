"""Makes the N1 kanji bank, content/kanji.json, from the EDRDG dictionaries (CC BY-SA 4.0) and the jōyō table.

usage: python3 tools/make-kanji.py <kanjidic2.xml.gz> <JMdict_e.gz> [--review] [--fresh]        (from yaoki-n1/)
--review writes content/kanji-review.json instead: the kanji of the old JLPT level 2 (the ones the N2 course is
built on), up to three words each, for the N1 app's review of the earlier levels.
The two files come from http://www.edrdg.org/kanjidic/kanjidic2.xml.gz and http://ftp.edrdg.org/pub/Nihongo/JMdict_e.gz.
The jōyō table (常用漢字表, the Cabinet notice of 2010) is in tools/joyo.txt: each kanji and its readings as the table
gives them (on in katakana, kun in hiragana with a hyphen before the okurigana, the table's special readings in
brackets).

Which kanji: the 2,136 jōyō kanji less the 1,023 of the old JLPT levels 4 to 2, which the N5 to N2 lists are built on.
That leaves 1,113, ordered by how often they appear in newspapers (KANJIDIC2's frequency rank), the kanji added to
the jōyō list in 2010 last among those of equal standing.

The words stay where they are. Saved plans and notebooks name a kanji and its words by their places in the file
(k.<kanji>.<word>, x.k.<kanji>.<word>, the plan's kanji lists), so the script reads the file it is about to write and
keeps its kanji in their order and each kanji's words (spelling and reading) in theirs; only kanji that are not in it
yet get words chosen. A new JMdict would otherwise move some (合併, 併用, 併せる became 合併, 併用, 併殺 in 2026).
--fresh chooses every kanji's words again, which breaks every saved plan: only for a new bank.

For each kanji:
- on and kun: its readings in the jōyō table (none of KANJIDIC2's others: 扱 ソウ, 距 けづめ), those that common words
  use most first. A special reading of the table (in brackets there) is shown only when a common word uses it, or when
  the kanji has no other (岡 おか). Which reading a word uses is found by reading the word kanji by kanji (align()): a
  kun reading counts where the word writes its okurigana after the kanji, inflected or not (扱う and 扱い for あつか.う,
  neither for あつか.る), or leaves it out (煮物 for に.る); KANJIDIC2's prefix and suffix forms (-に) are never shown.
- en: up to three English meanings: MEANINGS below where KANJIDIC2's first three would mislead (扱 handle, entertain,
  thresh), else KANJIDIC2's first three in British spelling, radical names and (kokuji) notes left out.
- s: the stroke count.
- w: up to three common words that use it (JMdict words marked as common), with their reading, a short meaning and
  three wrong readings for the reading quiz (x).

A word's short meaning is its first JMdict sense, in British spelling, as many of its glosses as fit in 30
characters; never cut: a longer first gloss is kept whole, and GLOSSES below holds the words whose meaning was written
by hand (a first gloss too long, only a romanised reading, American, or unfit for the learner).

The wrong readings (x) are made the way 漢字読み questions make them, kanji by kanji, the okurigana kept: a kanji read
with another of its readings (拍子 はくし, 猿 えん), voiced or unvoiced where a word's kanji meet (獲得 かくどく, 粘り強い ねばりつよい), a
long or short vowel (同氏 どし), a small っ added or taken away (獲得 かっとく, 最も もつとも), ん left out or a vowel said once where
two meet (申請 しせい, 隊員 たいん), a look-alike kanji's reading (LOOKALIKE below: 廉価 けんか, after 兼; 刑 けん, after 研; 扱う すう, after
吸う), and for a kun word a kanji of the same radical read with the same okurigana (扱う はらう, 嫁 ひめ) or, in a word of one
kanji, any kanji's kun reading of that shape (嫁ぐ みつぐ, 尽くす かくす); the on reading of a kanji of the same radical only
where nothing likelier is left (欄 はん). A kanji is taken for another only when it is the kanji the word is shown for,
or one as hard (懇談 is not read こんえん, after 炎, under 懇). Where two kanji of a word both have a likely change, they are
changed in the exam's way: once each and both together (日没 じつぼつ, にちほつ, じつほつ); one kanji may also have two sounds
changed at once (傲慢 こまん). A word that cannot be read kanji by kanji (相撲 すもう) gets its kanji's usual readings (そうぼく).
None is a reading JMdict gives the word (today's or the older one Yaoki Reader has: 大阪 おおざか) or one ALSO_READ gives it
(埼玉 さきたま, a place's own reading), none is a つ said as っ where two kanji meet (吸血鬼 きゅうけっき: speech says it
so), none is malformed (a small ゃゅょ or っ out of place, ぢ or づ that are not in the reading, a p-sound after anything
but ん or っ), none reads a kanji with a reading of another kanji of the word (申請 せいせい, 曖昧 まいまい), none uses
KANJIDIC2's loanword readings (米 メートル), and none spells a word whose every sense JMdict marks vulgar or derogatory
(検討 けとう). The word's hash picks among equals, so every run gives the same."""
import gzip
import hashlib
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
JOYO_FILE = os.path.join(HERE, 'joyo.txt')
JOYO_GRADES = {'1', '2', '3', '4', '5', '6', '8'}


# ---------- hand tables (kept here, so a regeneration keeps them) ----------
# kanji -> its English meanings, where KANJIDIC2's first three would mislead a learner: an old or rare sense first
# (扱 handle, entertain, thresh; 盛 boom, prosper, copulate), the sense of a reading the jōyō table does not give
# (距 spur and fetlock, of けづめ; 廉 reason and charge, of かど), none of the senses the kanji's words have (載 ride,
# board, get on), or a bare romanisation or odd English (里 ri; 僅 a wee bit)
MEANINGS = {
    # the N1 kanji (the sheets show these)
    '扱': ['handle', 'deal with', 'treat'], '距': ['distance', 'gap', 'interval'], '廉': ['honest', 'pure', 'cheap'],
    '統': ['unify', 'govern', 'overall'], '挙': ['raise', 'cite', 'act'], '沢': ['marsh', 'mountain stream', 'lustre'],
    '援': ['help', 'aid', 'support'], '施': ['give', 'carry out', 'bestow'], '鮮': ['fresh', 'vivid', 'Korea'],
    '視': ['look at', 'regard as', 'inspect'], '宮': ['shrine', 'palace', 'prince'], '監': ['oversee', 'supervise', 'watch'],
    '訴': ['sue', 'accuse', 'appeal'], '閣': ['cabinet', 'tower', 'palace'], '渉': ['negotiate', 'interfere', 'cross water'],
    '推': ['push', 'recommend', 'infer'], '討': ['examine', 'debate', 'attack'], '攻': ['attack', 'aggression', 'major in'],
    '督': ['supervise', 'command', 'urge'], '及': ['reach', 'extend to', 'as well as'], '弁': ['speech', 'dialect', 'valve'],
    '就': ['take up a post', 'settle', 'concerning'], '献': ['offer', 'present', 'dedicate'],
    '維': ['maintain', 'fibre', 'tie'], '遺': ['leave behind', 'bequeath', 'remains'], '素': ['element', 'plain', 'bare'],
    '遣': ['dispatch', 'send', 'use'], '模': ['pattern', 'model', 'imitation'], '盛': ['prosper', 'heap up', 'serve (food)'],
    '興': ['revive', 'rise', 'interest'], '創': ['create', 'start', 'wound'], '崩': ['crumble', 'collapse', 'demolish'],
    '聴': ['listen', 'hear', 'heed'], '博': ['doctor', 'extensive', 'exposition'], '房': ['room', 'tuft', 'tassel'],
    '措': ['measure', 'set aside', 'place'], '載': ['load', 'publish', 'carry'], '抑': ['suppress', 'restrain', 'hold down'],
    '弾': ['bullet', 'bounce', 'play (an instrument)'], '致': ['do (humble)', 'bring about', 'send'],
    '項': ['item', 'clause', 'paragraph'], '懸': ['hang', 'depend on', 'concern'], '露': ['dew', 'expose', 'Russia'],
    '却': ['withdraw', 'reject', 'rather'], '析': ['analyse', 'divide', 'split'], '譲': ['yield', 'transfer', 'concede'],
    '納': ['pay', 'store', 'accept'], '挑': ['challenge', 'provoke', 'contend for'],
    '紛': ['confuse', 'dispute', 'be mistaken for'], '誕': ['birth', 'be born', 'nativity'],
    '綱': ['rope', 'cable', 'main principle'], '甲': ['shell', 'armour', 'first (A)'], '薦': ['recommend', 'advise', 'encourage'],
    '妙': ['exquisite', 'strange', 'mystery'], '誠': ['sincerity', 'truth', 'fidelity'], '趣': ['interest', 'gist', 'elegance'],
    '貫': ['pierce', 'penetrate', 'carry through'], '仙': ['hermit', 'wizard', 'immortal'],
    '慰': ['console', 'comfort', 'amuse'], '旬': ['ten-day period', 'season (for food)'], '旨': ['gist', 'intent', 'delicious'],
    '繁': ['prosper', 'frequent', 'luxuriant'], '斉': ['equal', 'simultaneous', 'alike'], '脚': ['leg', 'foot', 'base'],
    '彩': ['colour', 'paint', 'make-up'], '唆': ['instigate', 'tempt', 'suggest'], '賄': ['bribe', 'provide', 'cover (costs)'],
    '漏': ['leak', 'escape', 'omit'], '丁': ['town block', 'counter', 'fourth (in a series)'],
    '克': ['overcome', 'conquer', 'carefully'], '岳': ['peak', 'mountain'], '慢': ['conceit', 'laziness', 'chronic'],
    '胞': ['cell', 'sac', 'placenta'], '漫': ['comics', 'aimless', 'rambling'], '栃': ['horse chestnut'],
    '鏡': ['mirror', 'lens'], '阜': ['hill', 'mound'], '缶': ['can', 'tin', 'container'],
    '庶': ['common people', 'all', 'general'], '疾': ['illness', 'rapid'], '征': ['conquer', 'subjugate', 'expedition'],
    '謙': ['modest', 'humble'], '碁': ['go (board game)'], '鎮': ['calm', 'quell', 'suppress'], '虎': ['tiger'],
    '寸': ['a little', 'measure', 'inch (old)'], '賓': ['guest', 'VIP'], '虜': ['captive', 'prisoner'],
    '昆': ['insect', 'descendants'], '尻': ['buttocks', 'rear', 'end'], '蛇': ['snake', 'serpent'],
    '唐': ['Tang (dynasty)', 'China', 'foreign'], '弊': ['harm', 'evil', 'our (humble)'], '宜': ['good', 'right', 'suitable'],
    '盲': ['blind', 'blindness'], '窒': ['block', 'obstruct', 'nitrogen'], '摂': ['take in', 'absorb', 'act for'],
    '紳': ['gentleman'], '幣': ['currency', 'money', 'offering'], '坪': ['unit of area (3.3 square metres)'],
    '厘': ['one hundredth', 'rin (old unit)'], '濁': ['muddy', 'impure', 'voiced (sound)'],
    '斗': ['measure of 18 litres', 'dipper'], '藩': ['feudal domain', 'clan'], '椎': ['spine', 'vertebra', 'mallet'],
    '剖': ['dissect', 'divide'], '侍': ['samurai', 'serve', 'attend'], '闇': ['darkness', 'gloom'],
    '屯': ['camp', 'station (troops)', 'barracks'], '擬': ['imitate', 'mock', 'mimic'], '塀': ['fence', 'wall'],
    '尉': ['military officer', 'officer rank'], '頃': ['time', 'about (a time)', 'around'], '蛍': ['firefly'],
    '嬢': ['young woman', 'Miss', 'daughter'], '牙': ['tusk', 'fang'], '升': ['measuring box', '1.8 litres'],
    '嫡': ['legitimate wife', 'legitimate heir'], '斬': ['cut (with a sword)', 'behead'], '餅': ['rice cake'],
    '摯': ['sincere', 'earnest'], '匂': ['smell', 'be fragrant', 'hint'], '宵': ['evening', 'early night'],
    '謄': ['copy', 'transcribe'], '畝': ['furrow', 'ridge'], '婆': ['old woman', 'grandma'],
    '諦': ['give up', 'abandon', 'truth'], '斤': ['axe', 'loaf (of bread)', 'old unit of weight'], '朕': ["royal 'we'"],
    '巾': ['cloth', 'towel'], '拉': ['kidnap', 'take away', 'crush'], '酎': ['distilled spirit'],
    '舷': ['side of a ship', 'gunwale'], '梗': ['block', 'stem', 'outline'], '戚': ['relatives', 'grieve'],
    '腺': ['gland'], '詮': ['examine', 'explain', 'after all'],
    '里': ['village', 'home town', 'old unit of distance'], '赴': ['proceed', 'go to', 'head for'],
    '為': ['do', 'act', 'for the sake of'], '括': ['tie up', 'fasten', 'sum up'], '往': ['go', 'journey', 'formerly'],
    '呉': ['kingdom of Wu', 'old China'], '緯': ['latitude', 'weft', 'horizontal'],
    '滋': ['nourishing', 'more and more', 'luxuriant'], '僅': ['a little', 'slight', 'few'],
    '酌': ['pour (sake)', 'serve drinks', 'take into account'], '凸': ['convex', 'bulging', 'uneven'],
    '朽': ['decay', 'rot'], '喝': ['shout', 'scold', 'threaten'], '隆': ['high', 'rise', 'prosperity'],
    '舎': ['house', 'building', 'lodging'], '顕': ['clear', 'manifest', 'appear'], '駄': ['pack horse', 'trivial', 'worthless'],
    '丈': ['length', 'height', 'stature'], '憤': ['indignation', 'resent', 'anger'],
    '陪': ['accompany', 'attend on', 'follow'], '彰': ['clear', 'make known', 'commend'], '熟': ['ripen', 'mature', 'skilled'],
    '至': ['reach', 'arrive', 'utmost'], '妖': ['bewitching', 'supernatural', 'calamity'], '肪': ['fat', 'grease'],
    '慨': ['lament', 'sigh', 'deplore'], '篤': ['sincere', 'kind', 'serious (illness)'], '伎': ['skill', 'performing art'],
    '鑑': ['model', 'judge', 'appreciate'], '凄': ['tremendous', 'uncanny', 'dreadful'],
    # the review kanji (the games read the first)
    '対': ['opposite', 'versus', 'pair'], '経': ['pass through', 'sutra', 'longitude'], '性': ['nature', 'gender', 'sex'],
    '機': ['machine', 'opportunity', 'mechanism'], '第': ['number (ordinal)', 'order'],
    '参': ['visit', 'take part', 'three (in documents)'], '変': ['change', 'strange', 'unusual'],
    '基': ['basis', 'foundation', 'counter for machines'], '直': ['straight', 'direct', 'fix'],
    '無': ['nothing', 'none', 'without'], '流': ['flow', 'current', 'style'], '役': ['role', 'duty', 'service'],
    '構': ['build', 'structure', 'posture'], '由': ['reason', 'cause'], '優': ['excel', 'gentle', 'actor'],
    '象': ['phenomenon', 'elephant', 'image'], '然': ['so', 'thus', 'natural'], '張': ['stretch', 'spread', 'insist'],
    '額': ['amount', 'forehead', 'frame'], '負': ['lose', 'bear', 'negative'],
    '申': ['say (humble)', 'report', 'monkey (zodiac)'], '様': ['manner', 'way', 'Mr or Ms'],
    '識': ['know', 'discern', 'recognise'], '細': ['thin', 'fine', 'detailed'], '積': ['pile up', 'load', 'product (maths)'],
    '座': ['seat', 'sit', 'theatre'], '除': ['remove', 'exclude', 'divide'], '故': ['reason', 'late (deceased)', 'old'],
    '介': ['mediate', 'between', 'shellfish'], '根': ['root', 'basis', 'perseverance'],
    '異': ['different', 'unusual', 'strange'], '歴': ['history', 'career', 'passage of time'],
    '幅': ['width', 'range', 'hanging scroll'], '般': ['general', 'all', 'kind'], '換': ['exchange', 'change', 'convert'],
    '暴': ['violent', 'rough', 'expose'], '背': ['back', 'height', 'go against'], '険': ['steep', 'dangerous', 'rugged'],
    '億': ['hundred million'], '精': ['refined', 'spirit', 'energy'], '測': ['measure', 'fathom', 'estimate'],
    '徒': ['pupil', 'follower', 'on foot'], '更': ['renew', 'again', 'further'], '宇': ['eaves', 'space (universe)', 'roof'],
    '枚': ['counter for flat things', 'sheet'], '郵': ['post', 'mail'], '節': ['node', 'joint', 'season'],
    '君': ['you', 'ruler', 'Mr (to juniors)'], '緒': ['cord', 'beginning'], '章': ['chapter', 'badge', 'composition'],
    '訓': ['instruction', 'kun reading', 'lesson'], '兆': ['sign', 'omen', 'trillion'],
    '殿': ['hall', 'palace', 'Mr or Ms (formal)'], '頂': ['top', 'summit', 'receive (humble)'],
    '匹': ['counter for small animals', 'equal'], '軒': ['eaves', 'counter for houses'], '才': ['talent', 'genius', 'years old'],
    '召': ['summon', 'call', 'wear (honorific)'], '灰': ['ash', 'ashes', 'grey'], '菓': ['sweets', 'cakes', 'confectionery'],
}

# word -> its short English meaning (at most 40 characters), where JMdict's first sense is too long to show whole, only
# a romanised reading or a loanword a learner may not know, American (蛇口 faucet, 駐車場 parking lot), or unfit for the
# learner: a misleading or old first sense (脚 foot; paw, 核 stone; pit), jargon, slang or an obscure word
GLOSSES = {
    # cut off at 30 characters before (…), or too long to show whole
    '神宮': 'major Shinto shrine',
    '縄文': 'Jomon period; cord-marked pottery',
    '早慶戦': 'match between two rival universities',
    '懐': 'bosom; inside pocket',
    '冠': 'crown; court headdress',
    '冠婚葬祭': 'family ceremonies (weddings, funerals)',
    '赴任': 'moving to take up a new post',
    '関脇': 'sumo wrestler of the third highest rank',
    'もつ鍋': 'offal hotpot',
    '扶桑': 'legendary land in the east; Japan',
    '長唄': 'long ballad sung to the shamisen',
    '小唄': 'short ballad sung to the shamisen',
    '和洋折衷': 'blend of Japanese and Western styles',
    '情状酌量': 'allowing for extenuating circumstances',
    '狂言': 'comic play staged with noh',
    '還暦': "one's sixtieth birthday",
    '坪': 'unit of area, about 3.3 square metres',
    '斗': 'old unit of volume, about 18 litres',
    '牛丼': 'bowl of rice topped with beef',
    '天丼': 'bowl of rice topped with tempura',
    '浄瑠璃': 'chanted narrative for puppet theatre',
    '勾玉': 'comma-shaped jewel of ancient Japan',
    '焼酎': 'Japanese distilled spirit',
    '件数': 'number of cases or items',
    '日の丸': 'rising-sun flag; red sun disc',
    '上越': 'region around Niigata',
    '訓': 'Japanese reading of a kanji',
    '拝む': 'to pray (with palms together)',
    '石': 'old unit of volume (about 180 litres)',
    '焼きそば': 'fried noodles',
    # only a romanised reading, or a loanword a learner may not know
    '煮物': 'simmered dish',
    '漬物': 'pickled vegetables',
    '料亭': 'traditional Japanese restaurant',
    '座禅': 'seated Zen meditation',
    '尺八': 'end-blown bamboo flute',
    '俳諧': 'humorous linked verse',
    '餅': 'rice cake',
    '琴': 'koto (Japanese zither)',
    '碁': 'the board game go',
    '囲碁': 'the board game go',
    '碁盤': 'go board',
    '銭': 'old coin (a hundredth of a yen)',
    '貫': 'old unit of weight (about 3.75 kg)',
    '斤': 'old unit of weight; a loaf (of bread)',
    '横綱': 'sumo grand champion',
    '江戸': 'Edo (old name of Tokyo)',
    '近畿': 'Kinki region (around Osaka and Kyoto)',
    '畿内': 'provinces around the old capital',
    '豚カツ': 'breaded pork cutlet',
    '吟醸酒': 'high-grade sake',
    '本因坊': 'title of the top go player',
    '普賢': 'Fugen (a bodhisattva)',
    '昭和': 'Showa era (1926-1989)',
    '高麗': 'Goryeo (old Korean kingdom)',
    '日本酒': 'sake; Japanese rice wine',
    # unfit for the learner: a misleading or old first sense, jargon, slang, an obscure word
    '拙速': 'hasty; slapdash',
    '拙守': 'poor fielding (in baseball)',
    '食糧庁': 'the former Food Agency',
    '禅': 'Zen; meditation',
    '三昧': 'total absorption; indulging in',
    '形骸': 'mere shell; empty form',
    '派遣': 'dispatch; deployment',
    '提げる': 'to carry in the hand',
    '藤': 'wisteria',
    '証券': 'securities; bond',
    '弁護士': 'lawyer',
    '核': 'nucleus; core; nuclear arms',
    '督促': 'urging; pressing; reminder',
    '野郎': 'fellow (rude word)',
    '女郎': 'courtesan (Edo period)',
    '隊員': 'member of a team or unit',
    '弁える': 'to know; to bear in mind',
    '就任': 'taking office; inauguration',
    '就く': 'to take up (a post)',
    '維新': 'restoration; reform',
    '緊密': 'close; tight; intimate',
    '同僚': 'colleague; co-worker',
    '闘う': 'to fight; to struggle',
    '聴く': 'to listen to',
    '博士': 'doctor; expert',
    '為替': 'exchange; money order',
    '抑え': 'restraint; check',
    '開幕': 'opening; start (of a season)',
    '傷む': 'to be damaged; to spoil',
    '償い': 'atonement; making amends',
    '致す': 'to do (humble)',
    '尾': 'tail',
    '活躍': 'active role; success',
    '緩やか': 'gentle; gradual; slow',
    '購読': 'subscription (to a paper)',
    '発揮': 'display (of ability)',
    '鹿': 'deer',
    '併せる': 'to combine; to put together',
    '徹する': 'to devote oneself to',
    '奪取': 'seizure; capture',
    '火災': 'fire; blaze',
    '挑む': 'to challenge; to take on',
    '謹慎': 'self-restraint; confinement',
    '握らす': "to make (someone) hold; to bribe",
    '渋い': 'astringent; subdued; tasteful',
    '撮る': 'to take (a photo); to film',
    '水稲': 'paddy rice',
    '亀裂': 'crack; fissure; rift',
    '排出': 'emission; discharge',
    '内訳': 'breakdown; itemisation',
    '顧問': 'adviser; consultant',
    '奏する': 'to play (music); to take effect',
    '勧告': 'recommendation; advice',
    '甲': 'shell; the first (A)',
    '縄張り': "territory; one's turf",
    '動揺': 'agitation; unease; shaking',
    '隣': 'next door; neighbour',
    '中華': 'Chinese (cuisine); China',
    '隠滅': 'destruction (of evidence)',
    '杉林': 'cedar forest',
    '里': 'old unit of distance (about 3.9 km)',
    '千里': 'a thousand ri; a long way',
    '強豪': 'powerhouse; strong team',
    '症': 'illness; condition',
    '後遺症': 'after-effects (of an illness)',
    '倉庫': 'warehouse; storehouse',
    '奇妙': 'strange; odd; peculiar',
    '空襲': 'air raid',
    '銘柄': 'brand; (stock) issue',
    '麻薬': 'narcotic; drug',
    '麻': 'hemp; flax; linen',
    '仙人': 'hermit; sage',
    '兼ねる': 'to double as; to combine',
    '擁する': 'to have; to boast; to embrace',
    '腐敗': 'decay; rot; corruption',
    '豆腐': 'tofu; bean curd',
    '脚': 'leg; foot',
    '風潮': 'trend; tendency',
    '滑り': 'slime; sliminess',
    '主軸': 'main axis; mainstay',
    '噴煙': 'volcanic smoke',
    '阻む': 'to block; to hinder',
    '堀': 'moat; canal',
    '絞り': 'squeezing; (camera) aperture',
    '搾り': 'squeezing; pressing',
    '矢先': 'the very moment; arrowhead',
    '懲役': 'imprisonment (with labour)',
    '表彰状': 'certificate of commendation',
    '棋士': 'professional shogi or go player',
    '装丁': 'book design; binding',
    '浮揚': 'floating; buoyancy',
    '旗揚げ': 'launch; founding (of a group)',
    '潜在': 'being latent; potential',
    '仁王': 'guardian gods at a temple gate',
    '偏差値': 'standard score (in exams)',
    '偏り': 'bias; imbalance',
    '亀甲': 'tortoiseshell',
    '特殊法人': 'special public corporation',
    '風穴': 'air hole; vent',
    '大丈夫': 'all right; safe; OK',
    '同胞': 'compatriots; brethren',
    '休暇': 'holiday; leave; day off',
    '貞': 'chastity; faithfulness',
    '飼う': 'to keep (an animal); to raise',
    '尋ねる': 'to ask; to enquire',
    '原稿用紙': 'squared manuscript paper',
    '漫画家': 'manga artist; cartoonist',
    '熟す': 'to handle; to master; to digest',
    '往復': 'round trip; return (ticket)',
    '大豆': 'soya bean',
    '豆まき': 'bean-throwing ceremony',
    '衰え': 'decline; weakening',
    '競艇': 'motorboat racing',
    '駒': 'shogi piece; pony',
    '諭す': 'to admonish; to reason with',
    '翻す': 'to turn over; to reverse',
    '失墜': 'loss (of trust); fall',
    '据え置き': 'leaving unchanged; deferment',
    '肥満': 'obesity; fatness',
    '糖尿病': 'diabetes',
    '盾': 'shield',
    '軌跡': 'track; trajectory; path',
    '土俵': 'sumo ring',
    '土俵際': 'edge of the ring; last moment',
    '別荘': 'holiday home; villa',
    '機雷': 'naval mine',
    '懐疑': 'doubt; scepticism',
    '勘定': 'calculation; bill (to pay)',
    '駄菓子屋': 'shop selling cheap sweets',
    '付き添い': 'attendance; carer; escort',
    '添う': 'to accompany; to meet (hopes)',
    '斜面': 'slope; incline',
    '浪人': 'masterless samurai; exam retaker',
    '東亜': 'East Asia',
    '報酬': 'remuneration; reward; pay',
    '奮う': 'to summon up; to exert',
    '逸れる': 'to stray; to turn away',
    '火炎瓶': 'petrol bomb',
    '地獄': 'hell',
    '和尚': 'Buddhist priest; monk',
    '顕在': 'being apparent; manifest',
    '矛': 'spear; halberd',
    '化粧': 'make-up; cosmetics',
    '厚化粧': 'heavy make-up',
    '遭う': 'to meet with (trouble)',
    '鬼ごっこ': "tag (children's game)",
    '庶民的': 'down-to-earth; popular',
    '幼稚': 'childish; infantile',
    '姫': 'princess',
    '誓って': 'I swear; upon my word',
    '宣誓': 'oath; pledge',
    '仰ぐ': 'to look up (to); to respect',
    '金剛': 'diamond; indestructible',
    '嫁': 'bride; wife; daughter-in-law',
    '菌': 'germ; bacterium; fungus',
    '起伏': 'ups and downs; undulation',
    '風邪': 'a cold; flu',
    'お墨付き': 'seal of approval',
    '履歴書': 'CV',
    '旦那': 'husband; master',
    '亭主': 'husband; master of the house',
    '麻酔': 'anaesthesia',
    '惜しむ': 'to regret; to value; to spare',
    '収穫': 'harvest; crop',
    '潤い': 'moisture; richness (of life)',
    '赴く': 'to go (to a place); to head for',
    '骨髄': 'bone marrow',
    '盆': 'tray; Bon festival',
    '傍聴': 'observing (a trial or meeting)',
    '痴漢': 'groper; molester',
    '利尿': 'urination; diuresis',
    '寮母': 'matron (of a dormitory)',
    '獣医': 'vet; veterinary surgeon',
    '跳ぶ': 'to jump; to leap',
    '垂らす': 'to hang down; to drip',
    '蛇口': 'tap',
    '僧侶': 'Buddhist priest; monk',
    '唐辛子': 'chilli pepper',
    '唐': 'Tang dynasty; China (old)',
    '丸刈り': 'close crop (haircut)',
    '穀物': 'grain; cereals',
    '西暦': 'Western calendar; AD',
    '盲導犬': 'guide dog',
    '雪辱': 'revenge (for a defeat)',
    '猿': 'monkey; ape',
    '弦': 'string; bowstring',
    '炊く': 'to cook (rice); to boil',
    '摂る': 'to take (food, nutrients)',
    '鍛錬': 'training; discipline; tempering',
    '太刀打ち': 'competing; crossing swords',
    '太鼓判': 'seal of approval; guarantee',
    '紙幣': 'paper money; banknote',
    '慌てる': 'to panic; to be flustered',
    '修羅場': 'scene of carnage; chaos',
    '厘': 'one hundredth (of a unit)',
    '瓦': 'roof tile',
    '胎動': 'foetal movement; stirrings',
    '発酵': 'fermentation',
    '脂肪': 'fat; grease',
    '奔走': 'running around; making every effort',
    '老朽': 'dilapidation; decrepitude',
    '地殻変動': 'crustal movement',
    '享受': 'enjoyment (of rights)',
    '鶏': 'chicken; hen',
    '椎間板': 'intervertebral disc',
    '笛': 'flute; whistle; pipe',
    '峠': 'mountain pass; peak (of a crisis)',
    '卑しい': 'lowly; vulgar; greedy',
    '頃': 'time; around (a time)',
    '蛍': 'firefly',
    '藍': 'indigo (plant or dye)',
    'お嬢さん': "young lady; (someone's) daughter",
    '窯元': 'pottery (workshop)',
    '醜女': 'unattractive woman',
    '升': 'square wooden measuring cup',
    '堕胎': 'abortion',
    '丼': 'bowl; rice bowl dish',
    '割り箸': 'disposable chopsticks',
    '楼閣': 'tall building; castle',
    '芯': 'core; wick; lead (of a pencil)',
    '股': 'crotch; thigh',
    '匂い': 'smell; scent',
    '憧れの的': 'object of admiration',
    '餌': 'bait; feed',
    '凄い': 'amazing; tremendous; terrible',
    '畝': 'ridge (in a field)',
    '婆さん': 'old woman; grandma',
    '朕': "royal 'we' (used by an emperor)",
    '雑巾': 'floor cloth; cleaning rag',
    '弄る': 'to fiddle with; to tamper with',
    '左舷': 'port (side of a ship)',
    '変貌': 'transformation',
    '楷書': 'standard (block) script',
    '賄賂': 'bribe',
    '溺れる': 'to drown; to indulge in',
    '遡る': 'to go back (to); to trace back',
    '漆': 'lacquer',
    '漆器': 'lacquerware',
    # the review kanji's words
    '対応': 'response; handling; correspondence',
    '機関': 'organisation; agency; engine',
    '当たり': 'hit; success; per (head)',
    '制する': 'to control; to win; to restrain',
    '期す': 'to fix (a date); to resolve',
    '取材': 'news coverage; gathering material',
    '占領': 'occupation (of territory)',
    '指す': 'to point to; to indicate',
    '点く': 'to come on (a light); to catch fire',
    '面': 'face (rude); surface',
    '面する': 'to face; to look out on',
    '参る': 'to go; to come (humble)',
    '利かせる': 'to use well; to make effective',
    '組む': 'to put together; to team up',
    '側': 'near; beside',
    '指示': 'instructions; directions',
    '減らす': 'to reduce; to decrease',
    '必ず': 'certainly; without fail; always',
    '無料': 'free of charge',
    '本格': 'genuine; full-scale',
    '検察': 'public prosecution; prosecutors',
    '供える': 'to offer (to a god or the dead)',
    '役割': 'role; part',
    '出身': "coming from; one's background",
    '供述': 'statement; testimony',
    '労る': 'to look after; to be kind to',
    '張り': 'in the style of',
    '額': 'amount; frame (for a picture)',
    '言葉': 'word; words; language',
    '葉': 'leaf; foliage',
    '葉っぱ': 'leaf',
    '担ぎ': 'carrying on the shoulder',
    '周辺': 'surroundings; outskirts',
    '渡す': 'to hand over; to pass',
    '末': 'end; close',
    '保守': 'conservatism; maintenance',
    '極める': 'to master; to go to the limit',
    '横': 'side; width; horizontal',
    '横ばい': 'levelling off; flat (trend)',
    '指針': 'guideline; compass needle',
    '専務': 'executive director',
    '専門': 'speciality; field of study',
    '一階': 'ground floor',
    '二階': 'first floor; upstairs',
    '接する': 'to come into contact with',
    '細かい': 'small; fine; detailed',
    '周年': 'anniversary; whole year',
    '飛ばし': 'skipping; hiding losses (finance)',
    '完封': 'shutout (in sport)',
    '超党派': 'cross-party; bipartisan',
    '自販': 'vending (machine)',
    '出馬': 'standing (for election)',
    '恋愛': 'love; romance',
    '彼岸': 'equinox week; the other world',
    '諸君': 'you (all); ladies and gentlemen',
    '主婦': 'housewife; homemaker',
    '鉄道': 'railway',
    '久しぶり': 'after a long time',
    '暴力': 'violence',
    '倍率': 'competition ratio; magnification',
    '羽ばたく': "to flap; to spread one's wings",
    '精': 'spirit; energy',
    '散る': 'to fall (leaves); to scatter',
    '高層': 'high-rise; multi-storey',
    '断層': 'fault (in rock); gap',
    '募る': 'to grow stronger; to recruit',
    '裏': 'back; reverse side',
    '遅延': 'delay',
    '困る': 'to be in trouble; to be at a loss',
    '創刊': 'launch (of a magazine)',
    '一枚': 'one sheet',
    '郵便': 'postal service; post',
    '札': 'ticket; tag; label',
    '探査': 'probe; investigation',
    '低迷': 'slump; stagnation',
    '君が代': "Japan's national anthem",
    '緒': 'cord; strap',
    '駐車場': 'car park',
    '草むしり': 'weeding',
    '定期預金': 'fixed-term deposit',
    '対照的': 'contrasting; in contrast',
    '奥さん': "(someone's) wife; madam",
    '障壁': 'barrier; wall',
    '純': 'pure; innocent; genuine',
    '強盗': 'robbery; robber',
    '陽': 'the sun; positive (yang)',
    '源泉': 'source; fountainhead',
    '歯止め': 'brake; check; restraint',
    '筆頭': 'top of the list; leader',
    '浴びる': 'to pour over oneself; to bask in',
    '窓口': 'counter; window; contact point',
    '同窓会': 'reunion; alumni association',
    '殿': 'Mr; Ms (formal, in letters)',
    '乾杯': 'toast; cheers',
    '甘え': "reliance on others' kindness",
    '切り捨て': 'rounding down; cutting off',
    '軟式': 'played with a soft ball',
    '恋人': 'boyfriend; girlfriend; lover',
    '卵': 'egg; spawn',
    '喫茶店': 'cafe; coffee shop',
    '干す': 'to dry; to air',
    '頂きます': 'said before eating; I receive',
    '虫': 'insect; bug',
    '一匹': 'one (small animal)',
    '軒並み': 'row of houses; across the board',
    '参拝': 'visit to a shrine or temple',
    '鉄棒': 'iron bar; horizontal bar',
    '収拾': 'bringing under control',
    '綿': 'cotton',
    '灯油': 'paraffin; heating oil',
    '歯磨き': "brushing one's teeth; toothpaste",
    '鼻水': 'runny nose',
    '菓子': 'confectionery; sweets',
    'お菓子': 'sweets; snacks',
    '枯れる': 'to wither; to die (plants)',
    '助け舟': 'helping hand; lifeboat',
    '終止符': 'full stop',
    '八分音符': 'quaver (eighth note)',
    '点滴': 'intravenous drip; raindrops',
    '伺う': 'to ask; to visit (humble)',
    '九州': 'Kyushu',
}


# kanji a learner may take for one another, for the wrong readings (廉価 けんか, from 兼; 扱う すう, from 吸う): groups
# of jōyō kanji that share the part giving their sound, as KanjiVG marks it (kanjivg.tagaini.net, release r20240807,
# CC BY-SA 3.0), or, where it marks none, the part beside the radical (曖 愛, 勢 熱), with that part itself where it is
# a jōyō kanji; parts that are common radicals or of fewer than four strokes left out, but for a few sound series
# such as 工 and 及; then a few kanji alike in shape (網 綱, 遣 遺). A kanji may stand in more than one group.
LOOKALIKE = (
    '愛曖 亜悪 屋握 及扱吸級 宛怨 風嵐 安案 音暗闇 立位泣商拉粒 井囲耕丼 共異供恭洪 多移 委萎 偉違緯衛 '
    '奇椅寄騎埼崎 維雑准進推堆誰稚椎唯 尉慰 貴遺潰 域惑 免逸晩勉 次茨姿恣資盗 因咽姻恩 完院 飲飾 員韻損 '
    '浦哺捕補舗 軍運揮輝 永泳詠 央英映 景影憬 鋭悦閲税説脱 易物 疫股穀設投般没役 夜液 尺駅釈択沢訳 '
    '謁喝渇褐掲 正延症証征政整 沿鉛船 媛援緩暖 園猿遠 豊艶 主往住注柱駐 甲押岬 区欧殴駆枢 公翁松訟 黄横 '
    '至屋室致窒 意億憶臆 呉虞娯誤 反仮坂阪板版販飯返 可何河苛奇 化花貨靴 佳街封 斗科 加架賀 家逐 何荷 '
    '果菓課巣裸 渦過禍鍋 家嫁稼 固箇個錮 文蚊紋 牙芽雅邪 我餓義 快決 己改忌紀記起配妃包 怪径茎経軽 '
    '毎悔海梅敏侮 介界 戒械 会絵 開刑形研 皆階楷諧 鬼塊 劾該骸核刻 崖涯 既慨概 垣恒宣 市柿姉肺 広拡鉱 '
    '各格閣客絡酪略賂路 享郭 交較効郊校絞 確鶴 獲穫護 丘岳兵 客額 舌括活話 害割轄 骨滑 朱株殊珠 兼鎌嫌謙廉 '
    '干刊汗肝軒 元完玩頑 巻券 甚勘堪 串患 喚換 官棺管館 感減 貫慣 関咲送朕 感憾 還環 間簡 監艦鑑濫藍 '
    '九丸軌究尻 今含琴吟貪念 石岩拓妬 眼銀限恨根痕退 顔煩 原願源 止企祉歯 支伎岐技枝肢 気汽 斤祈丘近析折 '
    '基期棋欺碁 夫規失扶 幾機 且宜査助狙阻祖租粗組 為偽 義儀犠議 虚戯 疑擬凝 契喫 吉詰結周 去却法 却脚 '
    '呂宮侶 求救球 合給拾答 臭嗅 古居苦固故枯 巨拒距 処拠 虚虜慮 午許 卸御 魚漁 協脅脇 兄況呪祝 峡挟狭 '
    '孝教酵 境鏡 橋矯 郷響 敬驚警 仰迎 暁焼 句局拘駒 林禁森麓 錦綿 禁襟 具惧真 愚偶遇隅 '
    '工空功江攻紅貢項虹 出屈拙 屈掘窟堀 能熊態罷 繰操燥 君郡群 系係孫 刑型 渓鶏 京景鯨涼 頃傾 旨詣指脂 '
    '行桁 牛件告 建津筆律 倹剣険検験 建健鍵 巻圏 南献 玄弦舷 見現 孤弧 戸雇所炉 雇顧 悟語 父交 坑抗航 '
    '康逮 空控 更梗硬便 侯喉 荒慌 溝構講購 岡綱鋼剛 高稿 考拷 告酷造 比昆批 昆混 甘紺 左佐 '
    '少沙砂抄省秒歩妙劣 唆酸俊 詐作昨酢 座挫 砕粋酔枠 辛宰 采彩採菜 斉済剤 取最趣 責債積績漬 祭際察 '
    '才材財閉 非罪俳排輩悲扉 肖削宵消硝 冊柵 策刺 昔錯借惜措 最撮 察擦 桟残浅践銭 天蚕 参惨 斬暫漸 '
    '司伺詞嗣飼 吏使 台始治怠胎冶 氏紙 紫雌 式試拭 寺詩侍持時待等特 志誌 執摯 易賜 以似 旧児 滋慈磁 '
    '耳餌恥 識織職 由軸袖宙抽笛届油 矢疾 疾嫉 実春泰 舎捨 赤赦 余斜叙徐除途 者煮暑署緒諸著都賭箸 庶遮 射謝 '
    '酌釣的約 右若 叔寂淑督 未朱妹昧味魅 守狩 重腫種衝動 受授 需耐 需儒 示宗奈 冬終 白習伯拍泊迫舶 '
    '周週彫調 秋愁 州酬 就蹴 襲籠 充銃統 従縦 米粛迷 宿縮 塾熟 述術 旬殉 屯純頓鈍 盾循 尊遵 予序野預 '
    '召招沼昭紹詔超 升昇 羊祥詳鮮洋養 称弥 笑妖沃 歩渉捗頻 早章草卓 尚掌賞常党堂 将奨 昭照 章彰障 童憧鐘瞳 '
    '賞償 焦礁 成城盛誠 争浄 乗剰 青情清晴精静請 場腸湯揚陽瘍 壌嬢譲醸 定錠綻 直植殖値置 属嘱 申伸神紳 '
    '唇娠振震 真慎鎮 番審翻 新薪 匹甚 垂睡唾郵 恵穂 宗崇踪 数楼 居据裾 頼瀬 是疎定 生姓性星牲 妻凄 '
    '折逝誓哲 勢熱 制製 星醒 責素毒 跡蛮変恋 切窃 即節 色絶 先洗 羽扇翌 全栓詮 単戦禅弾 前煎 泉腺線 '
    '替潜 善膳繕 斥訴 塑遡 壮荘装 捜痩 掃婦 倉創 曽僧層増憎贈 相想霜箱 曹遭槽 象像 蔵臓 束速勅頼辣 '
    '則側測 谷俗裕容浴欲 売続読 尊猶 孫遜 他地池 太汰駄 丁打庁町頂亭訂灯 代袋貸 帯滞 是題堤提 竜滝 濯躍曜 '
    '若諾 旦但担胆量 棚崩 灰炭 炎淡談 豆短痘登頭闘 延誕 段鍛 知痴 致緻 畜蓄 失秩迭鉄 嫡摘滴適敵 中仲沖忠 '
    '寿鋳 兆挑眺跳逃桃 長帳張 占貼店点粘 朝嘲潮 登澄 徴懲 沈枕 東陳凍棟練錬 任賃 隊墜 通痛踊 平坪評 '
    '廷任妊 底抵邸 廷庭艇 亭停 貞偵 呈程 帝締諦 尼泥 弱溺 曲典農豊 走徒 度渡 奴努怒 到倒 鳥島 秀透誘 '
    '卓悼 塔搭 同筒洞胴銅 唐糖 朕謄 里童埋理厘 首道 動働 道導 雲曇 利梨痢 迷謎 乳浮 刃忍 忍認 念捻 '
    '然燃 内納丙 農濃 把肥 皮波破彼披疲被 派脈 波婆 馬罵 不杯否 北背 発廃 倍培陪賠部剖 某媒謀 博縛 薄簿 '
    '漠募墓慕暮幕膜模 暴爆 伐閥 半伴判畔 般搬盤 分頒貧粉紛雰盆 敏繁 必秘泌 費沸 卑碑 避壁璧癖 毛尾耗 表俵 '
    '票漂標 丙病柄 苗描猫 兵浜 瓶併餅 付府附符 布怖 富副幅福 並普 府腐 胃膚 武賦 普譜 犬伏 復腹複 '
    '復覆履 噴墳憤 門聞問 幣弊蔽 偏遍編 方芳放訪坊妨防房肪紡 包抱泡胞砲飽 奉俸棒 放倣 峰蜂 保褒 亡忘妄盲 '
    '冒帽 貿柳留 牧枚 僕撲 黒墨黙 麻摩磨魔 末抹 慢漫 密蜜 民眠 矛務 務霧 良娘郎朗浪 明盟 名銘 面麺 '
    '楽薬 喩愉諭輸 勇湧 憂優 揺謡 容溶 要腰 異翼 維羅 璃離 流硫 僚寮療瞭 令領冷鈴零齢 量糧 緑録 倫輪論 '
    '留瑠 戻涙 列例烈裂 路露 郎廊 宛腕 網綱鋼 遣遺 微徴徹撤 壊懐壌 輸輪論 侯候 末未 鳥島 拾捨 衰哀衷 '
    '宣宜 徒従 往住 旅族 衛衝衡 貸賃 綿線 縁緑録 辛幸 刷刻 栄営労 汗汚 氷永 失矢 牛午 載戴'
).split()


# ---------- kana ----------
def kata2hira(s):
    return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)


def is_kana(ch):
    return '぀' <= ch <= 'ヿ'


def is_kanji(ch):
    return '㐀' <= ch <= '鿿' or '豈' <= ch <= '﫿' or ord(ch) >= 0x20000 or ch in '々〆'


VOICED = dict(zip('かきくけこさしすせそたちつてとはひふへほ', 'がぎぐげござじずぜぞだぢづでどばびぶべぼ'))
UNVOICED = {v: k for k, v in VOICED.items()}
HALF = dict(zip('はひふへほ', 'ぱぴぷぺぽ'))
UNHALF = {v: k for k, v in HALF.items()}
I_ROW = dict(zip('うくぐすつぬぶむる', 'いきぎしちにびみり'))
ROWS = {'う': 'わいうえおっ', 'く': 'かきくけこい', 'ぐ': 'がぎぐげごい', 'す': 'さしすせそ', 'つ': 'たちつてとっ',
        'ぬ': 'なにぬねのん', 'ぶ': 'ばびぶべぼん', 'む': 'まみむめもん', 'る': 'らりるれろっ'}
O_ROW = set('おこごそぞとどのほぼぽもよろをょ')
U_ROW = set('うくぐすずつづぬふぶぷむゆるゅ')
E_ROW = set('えけげせぜてでねへべぺめれ')
I_COL = set('いきぎしじちぢにひびぴみりゐ')
SMALL_Y = {'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ'}
KSTP = set('かきくけこさしすせそたちつてとぱぴぷぺぽ')
P_ROW = set('ぱぴぷぺぽ')


def morae(s):
    return len([ch for ch in s if ch not in 'ゃゅょぁぃぅぇぉ'])


def well_formed(s):
    """hiragana only, with the small kana where they can stand (the games' rule, SPEC 3.1)"""
    if not re.fullmatch('[ぁ-ゖ]+', s):
        return False
    for i, c in enumerate(s):
        p, n = s[i - 1] if i else '', s[i + 1] if i + 1 < len(s) else ''
        if c in SMALL_Y and p not in 'きしちにひみりぎじぢびぴ':
            return False
        if c in 'ぁぃぅぇぉゎゕゖ':
            return False
        if c == 'っ' and (not n or n in 'あいうえおっんゃゅょ'):
            return False
        if c == 'ん' and i == 0:
            return False
    return True


def sounds_right(s, reading):
    """the sounds a Japanese word can have: っ only before k, s, t and p; a p-sound only after ん or っ; ぢ and づ only
    where the reading has them; no ゐ or ゑ"""
    if 'ー' in reading:        # a loanword in the word (缶コーヒー): its long-vowel mark is not the wrong part
        s, reading = s.replace('ー', 'う'), reading.replace('ー', 'う')
    if not well_formed(s) or re.search('[ゐゑ]', s):
        return False
    for i, c in enumerate(s):
        p, n = s[i - 1] if i else '', s[i + 1] if i + 1 < len(s) else ''
        if c == 'っ' and (n not in KSTP or p in ('ん', 'っ', 'ー', '')):
            return False
        if c in P_ROW and p not in 'んっ' and not (i < len(reading) and reading[i] == c):
            return False
        if c in 'ぢづ' and c not in reading:
            return False
    return True


# ---------- the jōyō table ----------
def read_joyo(path):
    """kanji -> [(label, special)]: on readings in katakana, kun readings with a dot before the okurigana"""
    table = {}
    for line in open(path, encoding='utf-8'):
        if not line.strip() or line.startswith('#'):
            continue
        k, rd = line.rstrip('\n').split('\t')
        table[k] = [(x.strip('（）').replace('-', '.'), x.startswith('（')) for x in rd.split('、')]
    return table


# ---------- KANJIDIC2 ----------
def read_kanjidic(path):
    root = ET.fromstring(gzip.open(path).read())
    out = {}
    for c in root.iter('character'):
        lit = c.findtext('literal')
        misc = c.find('misc')
        rm = c.find('reading_meaning')
        on, kun, en = [], [], []
        if rm is not None:
            for g in rm.iter('rmgroup'):
                for r in g.findall('reading'):
                    if r.get('r_type') == 'ja_on':
                        on.append(r.text)
                    elif r.get('r_type') == 'ja_kun':
                        kun.append(r.text)
                en += [m.text for m in g.findall('meaning') if m.get('m_lang') is None]
        freq = misc.findtext('freq')
        rad = c.find('radical/rad_value[@rad_type="classical"]')
        out[lit] = {'grade': misc.findtext('grade'), 'jlpt': misc.findtext('jlpt'), 'freq': int(freq) if freq else None,
                    's': int(misc.findtext('stroke_count')), 'on': on, 'kun': kun, 'en': en,
                    'rad': rad.text if rad is not None else ''}
    return out


# ---------- JMdict ----------
def read_jmdict(path):
    """[(k_ele [(keb, pri, inf)], r_ele [(reb, restr, inf, pri)], senses [(stagk, stagr, misc, glosses)])]"""
    text = gzip.open(path).read().decode('utf-8')
    # entity references (&n; and the like) become their names, so the XML parser need not know them
    text = re.sub(r'<!DOCTYPE.*?]>', '', text, flags=re.S)
    text = re.sub(r'&([\w-]+);', r'\1', text)
    out = []
    for e in ET.fromstring(text).iter('entry'):
        kes = [(k.findtext('keb'), frozenset(x.text for x in k.findall('ke_pri')), frozenset(x.text for x in k.findall('ke_inf')))
               for k in e.findall('k_ele')]
        if not kes:
            continue
        res = [(r.findtext('reb'), frozenset(x.text for x in r.findall('re_restr')), frozenset(x.text for x in r.findall('re_inf')),
                frozenset(x.text for x in r.findall('re_pri'))) for r in e.findall('r_ele') if r.find('re_nokanji') is None]
        senses = [(frozenset(x.text for x in s.findall('stagk')), frozenset(x.text for x in s.findall('stagr')),
                   frozenset(x.text for x in s.findall('misc')), tuple(g.text for g in s.findall('gloss') if g.text))
                  for s in e.findall('sense')]
        out.append((kes, res, senses))
    return out


def read_reader_list(paths):
    """written form -> its readings, from Yaoki Reader's shortened JMdict (docs/reader/engine/jm-1.txt, jm-2.txt): an
    older JMdict, which still gives some readings today's has dropped (大阪 おおざか, 誰 たれ, 国内 こくだい); a wrong
    reading must not be one of those either"""
    out = {}
    for path in paths:
        if not os.path.exists(path):
            continue
        for line in open(path, encoding='utf-8'):
            p = line.rstrip('\n').split('\t')
            if len(p) < 3 or not p[0]:
                continue
            rs = {kata2hira(r) for r in p[1].split(';') if r}
            for w in p[0].split(';'):
                out.setdefault(w, set()).update(rs)
    return out


STRONG = {'news1', 'ichi1', 'spec1', 'gai1'}
WEAK = {'news2', 'ichi2', 'spec2', 'gai2'}
BAD_KE = {'iK', 'ik', 'oK', 'rK', 'sK', 'io', 'ateji'}
BAD_RE = {'ik', 'ok', 'rk', 'sk'}
BAD_SENSE = {'arch', 'obs', 'rare', 'vulg', 'X', 'derog', 'sl', 'uk'}


def score_of(pri):
    nf = min([int(p[2:]) for p in pri if p.startswith('nf')] or [60])
    return (10 if pri & STRONG else 4 if pri & WEAK else 0) + (60 - nf) / 6 if pri else -10


class Dict:
    """what the script needs of JMdict: the best record of each written form (for choosing words), every reading the
    dictionary allows a written form, and the common words (for which readings are used)"""

    def __init__(self, entries, more=None):
        self.words = {}          # keb -> best record {w, r, gl, score}
        self.readings = {}       # keb -> every reading (hiragana) any entry gives it, rare and irregular ones too
        self.records = {}        # keb -> [(score, reading list, senses)] for every entry, to look a kept word up
        self.common = []         # (keb, reading) of every common word, for the readings in use
        rude, fine = set(), set()  # readings of words that are only vulgar or derogatory (毛唐 けとう), and of others
        for keb, rs in (more or {}).items():
            self.readings.setdefault(keb, set()).update(rs)
        for kes, res, senses in entries:
            only_rude = all(m & {'vulg', 'X', 'derog'} for st, sr, m, g in senses)
            (rude if only_rude else fine).update(kata2hira(r[0]) for r in res)
            for keb, pri, inf in kes:
                rs = [reb for reb, restr, rinf, rpri in res if not restr or keb in restr]
                self.readings.setdefault(keb, set()).update(kata2hira(r) for r in rs)
                good = [reb for reb, restr, rinf, rpri in res if (not restr or keb in restr) and not (rinf & BAD_RE)]
                score = score_of(pri)
                self.records.setdefault(keb, []).append((score, good, senses))
                if inf & BAD_KE:
                    continue
                if pri and not any(ch in 'ゐゑ' for ch in keb):
                    usual = [reb for reb, restr, rinf, rpri in res if reb in good and rpri] or good[:1]
                    self.common += [(keb, kata2hira(r)) for r in usual]
                sense = next(((m, g) for st, sr, m, g in senses if (not st or keb in st) and g), None)
                if not good or not sense:
                    continue
                one_kanji = sum(1 for ch in keb if not is_kana(ch)) == 1
                if (sense[0] & (BAD_SENSE - {'uk'})) or ('uk' in sense[0] and not one_kanji):
                    continue
                rec = {'w': keb, 'r': good[0], 'gl': sense[1], 'score': score}
                if keb not in self.words or self.words[keb]['score'] < score:
                    self.words[keb] = rec
        self.rude = rude - fine  # a wrong reading must not spell one of these

    def glosses(self, w, r):
        """the glosses of the first sense of the best entry that writes w and reads it r (a sense meant for another
        spelling or reading passed over), or None"""
        best = None
        r = kata2hira(r)
        for score, good, senses in self.records.get(w, []):
            if r not in [kata2hira(x) for x in good]:
                continue
            pick = [g for st, sr, m, g in senses if (not st or w in st) and (not sr or r in {kata2hira(x) for x in sr}) and g]
            if pick and (best is None or score > best[0]):
                best = (score, pick[0])
        return best[1] if best else None


# ---------- glosses ----------
# American spellings JMdict uses, and the British ones; -ize and -yze are turned into -ise and -yse below
UK = {
    'color': 'colour', 'colors': 'colours', 'colored': 'coloured', 'coloring': 'colouring', 'colorful': 'colourful',
    'honor': 'honour', 'honors': 'honours', 'honored': 'honoured', 'honorable': 'honourable', 'honorific': 'honorific',
    'favor': 'favour', 'favors': 'favours', 'favorable': 'favourable', 'favorite': 'favourite', 'favored': 'favoured',
    'labor': 'labour', 'labors': 'labours', 'laborer': 'labourer', 'laborers': 'labourers', 'harbor': 'harbour',
    'harbors': 'harbours', 'neighbor': 'neighbour', 'neighbors': 'neighbours', 'neighborhood': 'neighbourhood',
    'neighboring': 'neighbouring', 'behavior': 'behaviour', 'behaviors': 'behaviours', 'humor': 'humour',
    'humorous': 'humorous', 'flavor': 'flavour', 'flavors': 'flavours', 'flavoring': 'flavouring', 'rumor': 'rumour',
    'rumors': 'rumours', 'vapor': 'vapour', 'armor': 'armour', 'endeavor': 'endeavour', 'endeavors': 'endeavours',
    'savior': 'saviour', 'parlor': 'parlour', 'valor': 'valour', 'candor': 'candour', 'clamor': 'clamour',
    'ardor': 'ardour', 'fervor': 'fervour', 'splendor': 'splendour', 'rancor': 'rancour', 'tumor': 'tumour',
    'tumors': 'tumours', 'rigor': 'rigour', 'vigor': 'vigour', 'odor': 'odour', 'odors': 'odours', 'glamor': 'glamour',
    'demeanor': 'demeanour', 'center': 'centre', 'centers': 'centres', 'centered': 'centred', 'fiber': 'fibre',
    'fibers': 'fibres', 'theater': 'theatre', 'theaters': 'theatres', 'meager': 'meagre', 'specter': 'spectre',
    'luster': 'lustre', 'somber': 'sombre', 'saber': 'sabre', 'caliber': 'calibre', 'liter': 'litre', 'liters': 'litres',
    'kilometer': 'kilometre', 'kilometers': 'kilometres', 'centimeter': 'centimetre', 'millimeter': 'millimetre',
    'defense': 'defence', 'defenses': 'defences', 'offense': 'offence', 'offenses': 'offences', 'pretense': 'pretence',
    'license': 'licence', 'licenses': 'licences', 'catalog': 'catalogue', 'dialog': 'dialogue', 'analog': 'analogue',
    'traveler': 'traveller', 'travelers': 'travellers', 'traveling': 'travelling', 'traveled': 'travelled',
    'canceled': 'cancelled', 'canceling': 'cancelling', 'cancellation': 'cancellation', 'labeled': 'labelled',
    'labeling': 'labelling', 'modeling': 'modelling', 'counselor': 'counsellor', 'counselors': 'counsellors',
    'counseling': 'counselling', 'jewelry': 'jewellery', 'fulfill': 'fulfil', 'fulfillment': 'fulfilment',
    'enroll': 'enrol', 'enrollment': 'enrolment', 'skillful': 'skilful', 'skillfully': 'skilfully', 'willful': 'wilful',
    'installment': 'instalment', 'gray': 'grey', 'grayish': 'greyish', 'plow': 'plough', 'mold': 'mould',
    'molding': 'moulding', 'aluminum': 'aluminium', 'sulfur': 'sulphur', 'pajamas': 'pyjamas', 'mustache': 'moustache',
    'ax': 'axe', 'cozy': 'cosy', 'maneuver': 'manoeuvre', 'maneuvers': 'manoeuvres', 'pediatrics': 'paediatrics',
    'pediatric': 'paediatric', 'anemia': 'anaemia', 'esthetic': 'aesthetic', 'esthetics': 'aesthetics',
    'fetus': 'foetus', 'estrogen': 'oestrogen', 'diarrhea': 'diarrhoea', 'leukemia': 'leukaemia',
    'encyclopedia': 'encyclopaedia', 'medieval': 'medieval', 'program': 'programme', 'programs': 'programmes',
    'check': 'check', 'practicing': 'practising', 'judgment': 'judgement', 'judgments': 'judgements',
    'acknowledgment': 'acknowledgement', 'airplane': 'aeroplane', 'airplanes': 'aeroplanes',
    'curb': 'curb', 'mom': 'mum', 'favoritism': 'favouritism', 'vapors': 'vapours',
    'colorless': 'colourless', 'harboring': 'harbouring', 'armored': 'armoured', 'armory': 'armoury',
    'savory': 'savoury', 'savor': 'savour', 'rumored': 'rumoured', 'endeavored': 'endeavoured', 'odorless': 'odourless',
    'neighborly': 'neighbourly', 'unfavorable': 'unfavourable', 'dishonor': 'dishonour', 'dishonorable': 'dishonourable',
    'misdemeanor': 'misdemeanour', 'kidnaping': 'kidnapping', 'woolen': 'woollen', 'marvelous': 'marvellous',
    'jeweler': 'jeweller', 'quarreling': 'quarrelling', 'leveling': 'levelling', 'signaling': 'signalling',
    'totaling': 'totalling', 'fueling': 'fuelling', 'tranquility': 'tranquillity', 'cancelation': 'cancellation',
    'gage': 'gauge', 'ton': 'tonne', 'tons': 'tonnes', 'storey': 'storey', 'math': 'maths', 'gasoline': 'petrol',
    'meter': 'metre', 'meters': 'metres', 'sizable': 'sizeable', 'armoring': 'armouring', 'armored': 'armoured',
    'honoring': 'honouring', 'hypocenter': 'hypocentre', 'epicenter': 'epicentre', 'advisor': 'adviser',
    'advisors': 'advisers', 'fetal': 'foetal', 'sulfuric': 'sulphuric', 'desulfurization': 'desulphurisation',
    'desulfurisation': 'desulphurisation', 'unskillful': 'unskilful', 'floatation': 'flotation', 'aging': 'ageing',
    'chili': 'chilli', 'toward': 'towards', 'skeptic': 'sceptic', 'skeptical': 'sceptical', 'skepticism': 'scepticism',
    'multistory': 'multi-storey', 'gray-haired': 'grey-haired', 'paralyze': 'paralyse', 'catalyze': 'catalyse',
    'saltpeter': 'saltpetre', 'defense': 'defence', 'criticize': 'criticise', 'thru': 'through',
    'judgmental': 'judgemental',
}
UK_KEEP_IZE = {'size', 'sizes', 'sized', 'sizing', 'seize', 'seizes', 'seized', 'seizing', 'prize', 'prizes', 'prized',
               'capsize', 'capsized', 'maize', 'baize', 'oversize', 'oversized', 'undersized', 'downsize', 'downsizing'}


def uk_word(m):
    word = m.group(0)
    low = word.lower()
    if low in UK:
        new = UK[low]
    elif low in UK_KEEP_IZE or 'size' in low:
        return word
    elif re.fullmatch(r'[a-z]{3,}i[sz](e|es|ed|ing|ation|ations|er|ers)', low) and 'iz' in low:
        new = re.sub(r'iz(e|es|ed|ing|ation|ations|er|ers)$', r'is\1', low)
    elif re.fullmatch(r'[a-z]{2,}lyz(e|es|ed|ing|er|ers)', low):
        new = re.sub(r'lyz', 'lys', low)
    else:
        return word
    return new[0].upper() + new[1:] if word[0].isupper() else new


def uk(text):
    return re.sub(r'[A-Za-z]+', uk_word, text)


ROMAJI = {}
for kana, roma in zip('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'
                      'がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ',
                      'a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu '
                      'me mo ya yu yo ra ri ru re ro wa o n ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo '
                      'pa pi pu pe po'.split()):
    ROMAJI[kana] = roma


def romanise(r):
    out = ''
    i = 0
    while i < len(r):
        c, n = r[i], r[i + 1] if i + 1 < len(r) else ''
        if n in SMALL_Y and c in ROMAJI:
            base = ROMAJI[c]
            v = {'ゃ': 'a', 'ゅ': 'u', 'ょ': 'o'}[n]
            out += (base[:-1] if base in ('shi', 'chi', 'ji') else base[:-1] + 'y') + v
            i += 2
            continue
        if c == 'っ':
            nxt = romanise(r[i + 1:i + 3])[:1]
            out += 't' if nxt == 'c' else nxt
            i += 1
            continue
        out += ROMAJI.get(c, c)
        i += 1
    return out


def plain_letters(s):
    s = s.lower()
    for a, b in (('ā', 'a'), ('ī', 'i'), ('ū', 'u'), ('ē', 'e'), ('ō', 'o'), ('â', 'a'), ('î', 'i'), ('û', 'u'), ('ê', 'e'), ('ô', 'o')):
        s = s.replace(a, b)
    s = re.sub(r'[^a-z]', '', s)
    s = re.sub(r'm(?=[bpm])', 'n', s)
    s = s.replace('ou', 'o').replace('oo', 'o').replace('uu', 'u').replace('aa', 'a').replace('ii', 'i').replace('ei', 'e')
    return s


def is_romanised(g, r):
    """a gloss that only spells the word's reading in Latin letters (nimono, kanreki), however long vowels are written"""
    return bool(re.fullmatch(r"[A-Za-zāīūēōâîûêô' -]+", g)) and plain_letters(g) == plain_letters(romanise(r))


# romanised words an English reader knows, kept as a gloss
LOANWORDS = {'sumo', 'haiku', 'tofu', 'sake', 'kimono', 'samurai', 'tsunami', 'karaoke', 'karate', 'judo', 'origami',
             'ninja', 'sushi', 'zen', 'shogun', 'geisha', 'bonsai', 'futon', 'emoji', 'anime', 'manga', 'ramen', 'miso',
             'wasabi', 'sashimi', 'tempura', 'kabuki', 'noh', 'shinto', 'daimyo', 'ronin', 'tatami', 'kanji', 'kana',
             'sensei', 'tanka', 'ikebana', 'bento', 'dojo', 'kendo', 'aikido', 'jujitsu', 'shiatsu', 'sudoku', 'yen',
             'shamisen', 'koto', 'shakuhachi', 'nori', 'udon', 'soba', 'mochi', 'yakuza', 'koi', 'torii', 'obi',
             'umami', 'kamikaze', 'harakiri', 'seppuku', 'go', 'shogi', 'matcha', 'sakura', 'kaizen', 'tycoon'}


def short_gloss(gl, r, limit=30):
    """the glosses of a sense that fit in limit characters, joined with '; ', without what is in brackets, in British
    spelling (the duplicate a US and UK pair leaves dropped), the romanised reading left out where another gloss
    follows (nimono, kanreki; sumo and haiku stay); a first gloss that is longer is kept whole, never cut (the
    caller sends one over 40 characters to GLOSSES)"""
    out = []
    for g in gl:
        g = uk(re.sub(r'\s*\([^)]*\)', '', g).strip())
        if g and g.lower() not in [x.lower() for x in out]:
            out.append(g)
    kept = [g for g in out if not (is_romanised(g, r) and g.lower() not in LOANWORDS and not g[0].isupper())]
    if kept:
        out = kept
    text = ''
    for g in out:
        cand = g if not text else text + '; ' + g
        if len(cand) > limit and text:
            break
        text = cand
    return text


# ---------- readings of a kanji ----------
class Reading:
    """one reading of a kanji: kind on or kun, stem (hiragana), okurigana, from the jōyō table or not, special
    (bracketed in the table), affix (KANJIDIC2's prefix and suffix forms), label (as kanji.json shows it)"""
    __slots__ = ('kind', 'stem', 'oku', 'jy', 'sp', 'affix', 'label', 'order')

    def __init__(self, kind, stem, oku, jy, sp, affix, label, order):
        self.kind, self.stem, self.oku, self.jy, self.sp, self.affix, self.label, self.order = kind, stem, oku, jy, sp, affix, label, order

    def __repr__(self):
        return self.label


def readings_of_kanji(c, joyo, kd):
    out = []
    seen = set()
    for label, sp in joyo.get(c, []):
        if re.fullmatch('[ァ-ヶー]+', label):
            r = Reading('on', kata2hira(label), '', True, sp, False, label, len(out))
        else:
            stem, _, oku = label.partition('.')
            r = Reading('kun', stem, oku, True, sp, False, label, len(out))
        seen.add((r.kind, r.stem, r.oku))
        out.append(r)
    info = kd.get(c) or {'on': [], 'kun': []}
    for o in info['on']:
        key = ('on', kata2hira(o.replace('-', '')), '')
        if key not in seen and key[1]:
            seen.add(key)
            out.append(Reading('on', key[1], '', False, False, '-' in o, o.replace('-', ''), len(out)))
    for q in info['kun']:
        stem, _, oku = q.replace('-', '').partition('.')
        key = ('kun', stem, oku)
        if key not in seen and stem:
            seen.add(key)
            out.append(Reading('kun', stem, oku, False, False, q.startswith('-') or q.endswith('-'), q.replace('-', ''), len(out)))
    return out


def oku_written(stem, oku, kana):
    """do the kana written after a kanji spell this okurigana, inflected as a verb or adjective may be? (扱う and 扱い
    for あつか.う; 扱う not for あつか.る, 煮え湯 for に.える, not for に.る)"""
    if kana.startswith(oku):
        return True
    if not oku:
        return False
    head, last = oku[:-1], oku[-1]
    if not kana.startswith(head):
        return False
    rest = kana[len(head):]
    ichidan = last == 'る' and ((head or stem)[-1:] in E_ROW or (head or stem)[-1:] in I_COL)
    if ichidan and (not rest and head or rest[:1] in set('るれろよたてなずまさらぬ')):
        return True          # 一段: its stem alone (煮え湯) or with an ending
    if last in ROWS:
        return bool(rest) and rest[0] in ROWS[last]
    if last == 'い':
        # an adjective: inflected, or its stem alone before another word (悔し泣き for くや.しい)
        return not rest and bool(head) or bool(rest) and rest[0] in 'くさみかけげそき'
    return False


def oku_left_out(r, whole=True):
    """the forms a kun reading takes where the word leaves its okurigana out (取締役 しまり, 煮物 に, 高値 たか): a
    verb's stem as it joins another word (an 一段 verb's without る, a 五段 verb's with its i-row kana), an
    adjective's without い, or the whole reading"""
    if not r.oku:
        return [r.stem]
    forms = [r.stem + r.oku] if whole else []
    head, last = r.oku[:-1], r.oku[-1]
    if r.oku == 'つ' and r.stem in ('ひと', 'ふた', 'みっ', 'よっ', 'いつ', 'むっ', 'なな', 'やっ', 'ここの', 'いく'):
        return [f for f in (r.stem + r.oku, r.stem) if whole or f == r.stem]      # a counting word (一つ, 幾つ)
    before = (head or r.stem)[-1:]
    ichidan = last == 'る' and (before in E_ROW or before in I_COL)
    godan = last in I_ROW and not (ichidan and head)       # る after a stem alone may be either (着る, 切る)
    if ichidan or last == 'い':
        forms.append(r.stem + head)
    if godan:
        forms.append(r.stem + head + I_ROW[last])
    return [f for f in dict.fromkeys(forms) if f]


class Bank:
    """the readings of every kanji, and the alignment of a word's reading with its kanji"""

    def __init__(self, joyo, kd):
        self.joyo, self.kd = joyo, kd
        self.cache = {}

    def readings(self, c):
        if c not in self.cache:
            self.cache[c] = readings_of_kanji(c, self.joyo, self.kd)
        return self.cache[c]

    def forms(self, w, i, x):
        """(form, changes, cost) for reading x of the kanji at w[i]: v voiced, h p for h, t a small っ, o okurigana
        left out of the spelling; a kun reading whose okurigana is inflected or leaves kana over costs a little more"""
        first, last = i == 0, i == len(w) - 1
        k = i + 1
        while k < len(w) and is_kana(w[k]):
            k += 1
        kana = kata2hira(''.join(w[i + 1:k]))
        if x.kind == 'on' or not x.oku:
            # kana after a kun reading without okurigana are a word of their own (花びら), or another reading's
            # okurigana, inflected or not (静か: しず.か rather than しず; 陰り: かげ.る rather than かげ)
            base = [(x.stem, '', 0.15 * len(kana) if x.kind == 'kun' else 0)]
        elif kana:
            extra = 0 if kana == x.oku else 0.05 * (len(kana) - len(x.oku)) if kana.startswith(x.oku) else 0.1
            base = [(x.stem, '', extra)] if oku_written(x.stem, x.oku, kana) else []
        else:
            base = [(f, 'o', 0) for f in oku_left_out(x)]
        out = []
        for f, ch, extra in base:
            out.append((f, ch, extra))
            if not first and f[0] in VOICED:
                out.append((VOICED[f[0]] + f[1:], ch + 'v', extra))
            if not first and f[0] in HALF:
                out.append((HALF[f[0]] + f[1:], ch + 'h', extra))
        if not last and not kana:
            out += [(f[:-1] + 'っ', ch + 't', extra) for f, ch, extra in list(out) if len(f) > 1 and f[-1] in 'くきちつ']
        return out

    def align(self, w, r):
        """the likeliest way to read w as r kanji by kanji: [(char, part of r, Reading or None, changes)], or None.
        Kana are matched as hiragana, and a kana part keeps the reading's own (消しゴム けしゴム)."""
        w = list(w)
        orig, r = r, kata2hira(r)
        memo = {}

        def cost_of(x, ch):
            return (0 if x.jy and not x.sp else 1 if x.jy else 3) + (2 if x.affix else 0) + 0.4 * len(ch.replace('o', '')) + (0.2 if 'o' in ch else 0)

        def go(i, j):
            if i == len(w):
                return (0, []) if j == len(r) else None
            key = (i, j)
            if key in memo:
                return memo[key]
            best = None
            c = w[i]
            if not is_kanji(c):
                h = kata2hira(c)
                if r.startswith(h, j):
                    rest = go(i + 1, j + len(h))
                    if rest:
                        best = (rest[0], [(c, orig[j:j + len(h)], None, '')] + rest[1])
            else:
                src = w[i - 1] if c == '々' and i else c
                for x in self.readings(src):
                    for f, ch, extra in self.forms(w, i, x):
                        if f and r.startswith(f, j):
                            rest = go(i + 1, j + len(f))
                            if rest:
                                cost = rest[0] + cost_of(x, ch) + extra
                                if best is None or cost < best[0]:
                                    best = (cost, [(c, f, x, ch)] + rest[1])
            memo[key] = best
            return best

        res = go(0, 0)
        return res[1] if res else None

    def usage(self, common, kanji):
        """how many common words use each reading of the given kanji, read kanji by kanji: {kanji: {label: n}}"""
        want = set(kanji)
        out = {c: {} for c in want}
        for w, r in common:
            if not any(ch in want for ch in w):
                continue
            seg = self.align(w, r)
            if not seg:
                continue
            for i, (c, f, x, ch) in enumerate(seg):
                src = w[i - 1] if c == '々' and i else c
                if src in want and x is not None:
                    out[src][x.label] = out[src].get(x.label, 0) + 1
        return out

    def shown(self, c, used):
        """the readings a kanji's sheet shows: (on, kun), each in the jōyō table, those common words use most first;
        a special reading only when a common word uses it or the kanji has no other"""
        rs = [x for x in self.readings(c) if x.jy]
        if not rs:          # not a jōyō kanji: the readings common words use
            rs = [x for x in self.readings(c) if not x.affix and used.get(x.label)]
        main = [x for x in rs if not x.sp]
        keep = [x for x in rs if not x.sp or used.get(x.label) or not main]
        keep.sort(key=lambda x: (-used.get(x.label, 0), x.order))
        return [x.label for x in keep if x.kind == 'on'], [x.label for x in keep if x.kind == 'kun']


# ---------- wrong readings for the quiz ----------
VOWEL = {}
CONS = {}
for row, kana in (('', 'あいうえお'), ('k', 'かきくけこ'), ('g', 'がぎぐげご'), ('s', 'さしすせそ'), ('z', 'ざじずぜぞ'),
                  ('t', 'たちつてと'), ('d', 'だぢづでど'), ('n', 'なにぬねの'), ('h', 'はひふへほ'), ('b', 'ばびぶべぼ'),
                  ('p', 'ぱぴぷぺぽ'), ('m', 'まみむめも'), ('y', 'や ゆ よ'), ('r', 'らりるれろ'), ('w', 'わ   を')):
    for v, ch in zip('aiueo', kana):
        if ch != ' ':
            VOWEL[ch], CONS[ch] = v, row


def likeness(a, b):
    """how alike two readings sound: the same first or last kana, the same consonant or vowel there, the same length"""
    s = 0
    if a[:1] == b[:1]:
        s += 2
    elif CONS.get(a[:1]) == CONS.get(b[:1]) or VOWEL.get(a[:1]) == VOWEL.get(b[:1]):
        s += 1
    if a[-1:] == b[-1:]:
        s += 1.5
    elif VOWEL.get(a[-1:]) == VOWEL.get(b[-1:]):
        s += 0.5
    if morae(a) == morae(b):
        s += 1
    return s


def fix_p(parts):
    """a p-sound only after ん or っ, and only a p-sound after っ: がく+ぺい is がくへい, かっ+へい is かっぺい"""
    out = list(parts)
    for i in range(1, len(out)):
        prev, cur = out[i - 1], out[i]
        if cur and cur[0] in UNHALF and prev[-1:] not in ('ん', 'っ'):
            out[i] = UNHALF[cur[0]] + cur[1:]
        elif cur and cur[0] in HALF and prev[-1:] == 'っ':
            out[i] = HALF[cur[0]] + cur[1:]
    return out


CRUDE = ('ちんこ', 'ちんぽ', 'まんこ', 'うんこ', 'ちんちん', 'きちがい', 'めくら', 'つんぼ', 'かたわ')
# readings a word also has that JMdict does not give it (a place's own reading), never made a wrong reading:
# 埼玉 is also さきたま (the 埼玉 district of 行田市, 埼玉古墳群 さきたまこふんぐん, the old 埼玉郡)
ALSO_READ = {'埼玉': ('さきたま',)}
# the kinds of change that are sounds alone, two of which may be made in one kanji
SOUND = ('voice', 'long', 'sokuon', 'nasal')


def hashed(*xs):
    return int(hashlib.sha1('|'.join(xs).encode()).hexdigest(), 16)


class Wrong:
    """three wrong readings of a word that a learner could take for the right one"""

    def __init__(self, bank, jd, joyo, kd):
        self.bank, self.jd = bank, jd
        self.freq = {c: (kd.get(c, {}).get('freq') or 9999) for c in joyo}
        self.rad = {}
        for c in joyo:
            self.rad.setdefault((kd.get(c) or {}).get('rad', ''), []).append(c)
        # okurigana -> [(kanji, stem)]: the jōyō table's kun readings (main ones), for borrowing a reading of the
        # same shape
        self.by_oku = {}
        for c in joyo:
            for x in bank.readings(c):
                if x.jy and not x.sp and x.kind == 'kun':
                    self.by_oku.setdefault(x.oku, []).append((c, x.stem))
        # kanji -> the kanji it may be taken for (LOOKALIKE)
        self.alike = {}
        for g in LOOKALIKE:
            for c in g:
                self.alike.setdefault(c, set()).update(set(g) - {c})
        # how hard a kanji is: the old JLPT levels 4 (N5) to 1, the kanji of no level (added in 2010) with level 1
        self.rank = {c: {'4': 0, '3': 1, '2': 2}.get((kd.get(c) or {}).get('jlpt'), 3) for c in joyo}

    def on_of(self, c, main=False):
        """a kanji's on readings in the jōyō table (main: not the special ones)"""
        return [x.stem for x in self.bank.readings(c) if x.jy and x.kind == 'on' and not (main and x.sp)]

    def kun_of(self, c, oku):
        """a kanji's main kun readings in the jōyō table that have the given okurigana ('' for none)"""
        return [x.stem for x in self.bank.readings(c) if x.jy and not x.sp and x.kind == 'kun' and x.oku == oku]

    def part_alts(self, w, seg, i, swap=True):
        """other readings for the part of the reading that kanji i spells: (form, kind, cost), cheapest first; swap:
        whether the kanji may be taken for another (a look-alike, or one of the same radical)"""
        c, f, x, ch = seg[i]
        src = w[i - 1] if c == '々' and i else c
        first, last = i == 0, i == len(seg) - 1
        n_kanji = sum(1 for s in seg if s[2] is not None)
        kana_after = not last and seg[i + 1][2] is None
        prev_f = seg[i - 1][1] if i else ''
        next_f = seg[i + 1][1] if not last else ''
        out = {}

        def add(g, kind, cost):
            if g and g != f and (g not in out or out[g][1] > cost):
                out[g] = (kind, cost)

        def placed(g):
            """a reading put where this one stands: voiced or with p for h if this one is, and with a small っ before
            the next kanji if this one has it"""
            forms = [g]
            if 'v' in ch and g[0] in VOICED:
                forms = [VOICED[g[0]] + g[1:]]
            if 'h' in ch and g[0] in HALF:
                forms = [HALF[g[0]] + g[1:]]
            if 't' in ch and g[-1] in 'くきちつ':
                forms.append(forms[0][:-1] + 'っ')
            return forms

        # another reading of the kanji, in the same kind of place: 前提 ぜんちょう, 猿 えん
        for y in self.bank.readings(src):
            if not y.jy or y.sp or y.label == x.label:
                continue
            if x.kind == 'on' and y.kind == 'on':
                for g in placed(y.stem):
                    add(g, 'other', 1.0)
            elif x.kind == 'kun' and y.kind == 'kun':
                if kana_after and x.oku:
                    if y.oku == x.oku:
                        add(y.stem, 'other', 1.0)
                elif not x.oku and not y.oku:
                    for g in placed(y.stem):
                        add(g, 'other', 1.2)
                elif 'o' in ch:
                    for g in oku_left_out(y, whole=False):
                        add(g, 'other', 1.5)
            elif not kana_after:
                if n_kanji == 1 and (y.kind == 'on' or not y.oku):
                    add(y.stem, 'other', 1.0)
                elif n_kanji == 1 and y.kind == 'kun':
                    # a word of the kanji alone read as another of its kun words (嫌 きらい)
                    for g in oku_left_out(y, whole=False):
                        add(g, 'other', 1.5)
                elif y.kind == 'on' and x.kind == 'kun' and not x.oku:
                    for g in placed(y.stem):
                        add(g, 'other', 2.0)
                elif y.kind == 'kun' and not y.oku and x.kind == 'on':
                    add(y.stem, 'other', 3.5)
        # voiced or unvoiced where the kanji meet (獲得 かくどく, 手紙 てかみ), or at the start (現実 けんじつ)
        h0 = f[0]
        if h0 in VOICED:
            if not first:
                if not prev_f.endswith('っ'):
                    add(VOICED[h0] + f[1:], 'voice', 1.5)
            elif x.kind == 'on':
                add(VOICED[h0] + f[1:], 'voice', 1.6 if n_kanji == 1 else 3.0)
            elif not kana_after:
                add(VOICED[h0] + f[1:], 'voice', 3.2)
        if h0 in UNVOICED:
            add(UNVOICED[h0] + f[1:], 'voice', 1.5 if not first else 2.0)
        if h0 in HALF and prev_f.endswith('ん'):
            add(HALF[h0] + f[1:], 'voice', 2.0)
        if h0 in UNHALF and prev_f.endswith('ん'):
            add(UNHALF[h0] + f[1:], 'voice', 1.5)
            add(VOICED[UNHALF[h0]] + f[1:], 'voice', 2.0)
        if x.kind == 'kun' and (x.oku or n_kanji == 1):
            # inside a kun reading, a sound voiced or unvoiced (なぐる なくる, さかん さがん)
            for k in range(1, len(f)):
                if f[k] in VOICED and VOICED[f[k]] not in 'ぢづ':
                    add(f[:k] + VOICED[f[k]] + f[k + 1:], 'voice', 2.6)
                elif f[k] in UNVOICED:
                    add(f[:k] + UNVOICED[f[k]] + f[k + 1:], 'voice', 2.6)
        if x.kind == 'on':
            # a long or short vowel (処方 しょうほう, 古 こう, 名 め)
            if len(f) >= 2 and f[-1] == 'う' and (f[-2] in O_ROW or f[-2] in U_ROW):
                add(f[:-1], 'long', 1.0)
            if f[-1] in O_ROW or (f[-1] in U_ROW and morae(f) == 1):
                add(f + 'う', 'long', 1.2)
            if len(f) >= 2 and f[-1] == 'い' and f[-2] in E_ROW:
                add(f[:-1], 'long', 2.6)
            if f[-1] in E_ROW and morae(f) == 1:
                add(f + 'い', 'long', 2.6)
            # ん left out (難民 なみん), or a vowel said once where two meet (隊員 たいん)
            if len(f) >= 2 and f[-1] == 'ん' and not last:
                add(f[:-1], 'nasal', 2.2)
            if not first and len(f) >= 2 and f[0] in 'あいうえお' and VOWEL.get(prev_f[-1:]) == VOWEL[f[0]]:
                add(f[1:], 'long', 2.0)
        # a small っ taken away or added before the next kanji or kana (学校 がくこう, 獲得 かっとく, 属する ぞっする),
        # but not before a written は-row kana, which it would turn into a p-sound (実は is not read じっぱ). A つ before
        # the next kanji is never made っ: where a word keeps its つ there before k, s, t or p, speech often says っ all
        # the same (吸血鬼 きゅうけっき, 前立腺 ぜんりっせん, 錬金術師 れんきんじゅっし, 奪三振 だっさんしん, 警察署 けいさっしょ,
        # 靴下 くっした), so such a wrong reading would be one a learner hears every day (before okurigana it stays:
        # 懐かしい なっかしい is no one's)
        if f.endswith('っ') and not last:
            if 't' in ch:
                add(f[:-1] + x.stem[-1], 'sokuon', 1.0)
            else:
                for e in 'つく':
                    add(f[:-1] + e, 'sokuon', 1.5)
        elif len(f) >= 2 and f[-1] in 'くきちつ' and not (f[-1] == 'つ' and not kana_after) and not last and next_f[:1] and (next_f[0] in KSTP or next_f[0] in HALF and not kana_after):
            add(f[:-1] + 'っ', 'sokuon', 1.2)
        if x.kind == 'kun':
            # inside a kun reading, a small っ said as つ (最も もつとも; not before a p-sound), or つ or く said as っ
            # before k, s, t or p (取り扱い とりあっかい)
            for k in range(1, len(f) - 1):
                if f[k] == 'っ' and f[k + 1] not in P_ROW:
                    add(f[:k] + 'つ' + f[k + 1:], 'sokuon', 1.5)
                elif f[k] in 'つく' and f[k + 1] in KSTP and f[k - 1] not in 'ういんっ':
                    add(f[:k] + 'っ' + f[k + 1:], 'sokuon', 2.4)
        # a big や, ゆ or よ
        m = re.search('[ゃゅょ]', f)
        if m:
            add(f[:m.start()] + SMALL_Y[m.group(0)] + f[m.end():], 'yoon', 4.0)
        # a kun word: a look-alike kanji read with the same okurigana (扱う すう, from 吸う), a kanji of the same
        # radical so read (扱う はらう, 嫁 ひめ), or, for a word of one kanji, any kanji's reading of that shape (嫁ぐ
        # みつぐ, 尽くす かくす, 誠に ことに)
        alike = self.alike.get(src, set()) if swap else set()
        same_rad = set(self.rad.get((self.bank.kd.get(src) or {}).get('rad', ''), [])) - {src} if swap else set()
        if x.kind == 'kun':
            written = ''
            if kana_after:
                k = i + 1
                while k < len(seg) and seg[k][2] is None:
                    written += kata2hira(seg[k][1])
                    k += 1
            for c2, stem in self.by_oku.get(x.oku if x.oku else '', []):
                if c2 == src:
                    continue
                near = likeness(f, stem) / 10 + (0.05 if self.freq.get(c2, 9999) < 2500 else 0)
                kin = 'look' if c2 in alike else 'kin' if c2 in same_rad else 'shape'
                if 'o' in ch:
                    # okurigana left out (届 とどけ): another kanji's reading with the same okurigana, as it joins
                    if n_kanji == 1:
                        for g in oku_left_out(Reading('kun', stem, x.oku, True, False, False, '', 0), whole=False):
                            if morae(g) == morae(f):
                                add(g, kin, {'look': 2.0, 'kin': 2.2, 'shape': 3.0}[kin] - near)
                    continue
                if not kana_after and x.oku or abs(morae(stem) - morae(f)) > (1 if kin != 'look' else 3):
                    continue
                if n_kanji > 1:
                    # in a longer word only a look-alike kanji or one of the same radical, as long, and only where
                    # nothing likelier is left (花嫁 はなむこ)
                    if morae(stem) == morae(f) and kin != 'shape':
                        add(stem, kin, (3.0 if kin == 'look' else 3.5 if not x.oku else 3.6) - near)
                    continue
                longer = max(0, abs(morae(stem) - morae(f)) - 1)       # a look-alike's reading may differ more
                add(stem, kin, {'look': 1.6, 'kin': 2.0, 'shape': 3.0}[kin] + 0.2 * longer - near)
            if n_kanji == 1 and x.oku and written == x.oku:
                # another kanji's kun reading that ends in the same kana, its kanji part put before them
                for oku, pairs in self.by_oku.items():
                    if not oku or oku == x.oku or not (oku.endswith(written) or written.endswith(oku)):
                        continue
                    for c2, stem in pairs:
                        whole = stem + oku
                        if c2 == src or not whole.endswith(written) or len(whole) <= len(written):
                            continue
                        g = whole[:-len(written)]
                        if abs(morae(g) - morae(f)) <= 1:
                            add(g, 'shape', 3.1 - likeness(f, g) / 10)
        if x.kind == 'on' and (not kana_after or n_kanji == 1):
            # a look-alike kanji's on reading (廉価 けんか, from 兼; 秩序 てつじょ, from 鉄; 刑 けん, from 研), and for
            # a word of the kanji alone its kun reading too (刑 かた, from 形)
            for c2 in alike:
                for g in self.on_of(c2, main=True):
                    if abs(morae(g) - morae(f)) <= 1:
                        for h in placed(g):
                            add(h, 'look', (2.0 if n_kanji == 1 else 2.4) + (0.3 if morae(g) != morae(f) else 0)
                                + (0.2 if kana_after else 0) - likeness(f, h) / 10)
                if len(w) == 1:
                    for g in self.kun_of(c2, ''):
                        add(g, 'look', 2.6 - likeness(f, g) / 10)
            # last of all, a kanji of the same radical read the same length (欄 はん, from 板), only where nothing
            # likelier is left
            for c2 in same_rad - alike:
                for g in self.on_of(c2, main=True):
                    if morae(g) == morae(f):
                        for h in placed(g):
                            add(h, 'kin', (3.4 if n_kanji == 1 else 4.8) - likeness(f, h) / 10)
        alts = sorted(out.items(), key=lambda kv: (kv[1][1], hashed(w, kv[0])))
        return [(g, kind, cost) for g, (kind, cost) in alts]

    def ok(self, w, r, d, real):
        """not the reading or any other the dictionary gives the word, sounding as a word can, no shorter than two
        kana unless the reading is one kana, and not a crude word nor one whose every sense JMdict marks vulgar or
        derogatory"""
        h = kata2hira(d)
        return (d != r and h != kata2hira(r) and h not in real and len(d) >= min(2, len(r)) and sounds_right(h, kata2hira(r))
                and not any(v in h for v in CRUDE) and h not in self.jd.rude
                and h not in ('しね', 'くそ', 'ばか', 'あほ', 'ぶす', 'でぶ', 'はげ', 'かす', 'ろり'))

    def misplaced(self, w, seg, changed):
        """a part changed to another kanji's reading, that kanji of the word keeping its own (申請 せいせい), or to the
        very reading another kanji of the word has there (曖昧 まいまい)"""
        for i, g in changed.items():
            f = seg[i][1]
            for j, (c, f2, x, ch) in enumerate(seg):
                if j == i or x is None or j in changed:
                    continue
                kj = w[j - 1] if c == '々' and j else c
                ki = w[i - 1] if seg[i][0] == '々' and i else seg[i][0]
                on = self.on_of(kj)
                if f in on and g in on or g == f2 and kj != ki:
                    return True
        return False

    def twice(self, w, seg, i, alts):
        """[(form, cost)]: the part of kanji i with two sound changes of different kinds (voiced, long or short, a
        small っ, ん), neither of which alone is the form"""
        c, f, x, ch = seg[i]
        one = {g for g, kind, cost in alts}
        out = {}
        for g1, k1, c1 in alts:
            if k1 not in SOUND:
                continue
            for g2, k2, c2 in self.part_alts(w, seg[:i] + [(c, g1, x, ch)] + seg[i + 1:], i):
                if k2 in SOUND and k2 != k1 and g2 != f and g2 not in one and (g2 not in out or out[g2] > c1 + c2 + 0.5):
                    out[g2] = c1 + c2 + 0.5
        return sorted(out.items(), key=lambda kv: (kv[1], hashed(w, kv[0])))

    def pick(self, w, r, target=None):
        """up to three wrong readings, the best first. target: the kanji the word is shown for; another kanji of the
        word is taken for a look-alike only when it is as hard (懇談 is not read こんえん, after 炎)"""
        real = self.jd.readings.get(w, set()) | {r} | set(ALSO_READ.get(w, ()))
        seg = self.bank.align(w, r)
        if seg is None:
            m = re.fullmatch('(.)([぀-ゟ]+)', w)
            tail = m and kata2hira(m.group(2))
            if m and is_kanji(m.group(1)) and kata2hira(r).endswith(tail) and len(r) > len(tail):
                # one kanji and its okurigana, read with a kun reading KANJIDIC2 does not have (摘む つまむ): the
                # kanji's part is what comes before the okurigana
                stem = r[:len(r) - len(tail)]
                seg = [(m.group(1), stem, Reading('kun', stem, tail, False, False, False, stem + '.' + tail, 0), '')]
                seg += [(ch, ch, None, '') for ch in m.group(2)]
            else:
                return self.irregular(w, r, real)
        K = [i for i, s in enumerate(seg) if s[2] is not None]
        def swap(i):
            src = w[i - 1] if seg[i][0] == '々' and i else seg[i][0]
            return target is None or src == target or self.rank.get(src, 3) >= self.rank.get(target, 3)
        alts = {i: self.part_alts(w, seg, i, swap(i)) for i in K}

        def good(changed):
            d = ''.join(fix_p([changed.get(i, s[1]) for i, s in enumerate(seg)]))
            return d if self.ok(w, r, d, real) and not self.misplaced(w, seg, changed) else None

        # two kanji changed once each and both together, as the exam does, where both changes are likely ones
        grids = []
        for a in range(len(K)):
            for b in range(a + 1, len(K)):
                i, j = K[a], K[b]
                for ga, ka, ca in alts[i][:5]:
                    for gb, kb, cb in alts[j][:5]:
                        if max(ca, cb) <= 2.0:
                            grids.append((ca + cb, hashed(w, ga, gb), i, ga, j, gb))
        grids.sort()
        for cost, _, i, ga, j, gb in grids:
            ds = [good({i: ga}), good({j: gb}), good({i: ga, j: gb})]
            if all(ds) and len(set(ds)) == 3:
                return ds
        # otherwise the likeliest single changes, then two changes at once: in two kanji, or two sounds of one kanji
        # (距離 ぎょうり, voiced and long, beside ぎょり and きょうり)
        cands = [(cost, hashed(w, g), {i: g}) for i in K for g, kind, cost in alts[i]]
        cands += [(ca + cb + 0.5, hashed(w, ga, gb), {i: ga, j: gb}) for a in range(len(K)) for b in range(a + 1, len(K))
                  for i, j in [(K[a], K[b])] for ga, ka, ca in alts[i][:4] for gb, kb, cb in alts[j][:4]]
        cands += [(cost, hashed(w, g), {i: g}) for i in K for g, cost in self.twice(w, seg, i, alts[i])]
        cands.sort(key=lambda c: c[:2])
        out = []
        for cost, _, changed in cands:
            d = good(changed)
            if d and d not in out:
                out.append(d)
            if len(out) == 3:
                break
        return out

    def irregular(self, w, r, real):
        """a word that cannot be read kanji by kanji (為替 かわせ, 相撲 すもう): its kanji read with their usual
        readings, as a learner who does not know it would (相撲 そうぼく), or its reading with a sound changed"""
        ks = [c for c in w if is_kanji(c)]
        if not ks or len(ks) > 4 or any(not is_kanji(c) and not is_kana(c) for c in w):
            return []
        opts = []
        for i, c in enumerate(w):
            if not is_kanji(c):
                continue
            src = w[i - 1] if c == '々' and i else c
            rs = [x for x in self.bank.readings(src) if x.jy and not x.sp and (x.kind == 'on' or not x.oku)]
            opts.append([(x.stem, 0 if x.kind == 'on' else 1) for x in rs][:4] or [('', 9)])
        combos = [([], 0)]
        for o in opts:
            combos = [(p + [g], cost + c) for p, cost in combos for g, c in o]
        cands = []
        for parts, cost in combos:
            d, k = [], 0
            for ch in w:
                if is_kanji(ch):
                    d.append(parts[k])
                    k += 1
                else:
                    d.append(ch)
            d = ''.join(fix_p(d))
            if re.fullmatch('[ァ-ヶー]+', r):        # a reading in katakana (香港 ホンコン): the wrong ones too
                d = ''.join(chr(ord(ch) + 0x60) if 'ぁ' <= ch <= 'ゖ' else ch for ch in d)
            cands.append((cost, hashed(w, *parts), d))
        # the reading itself with one sound changed: voiced or unvoiced after the first kana, a long vowel dropped; the
        # kana the word writes kept as they are (悔し泣き is not read くやしなぎ, 仰向け not あおむげ)
        pat = ''.join('(.+?)' if is_kanji(ch) else '(%s)' % re.escape(kata2hira(ch)) for ch in w)
        m = re.fullmatch(pat, kata2hira(r))
        written = {p for g, ch in enumerate(w, 1) if not is_kanji(ch) for p in range(m.start(g), m.end(g))} if m else set()
        for i, ch in enumerate(r):
            if i in written:
                continue
            if i and ch in VOICED:
                cands.append((len(ks) + 0.5, hashed(w, str(i)), r[:i] + VOICED[ch] + r[i + 1:]))
            if i and ch in UNVOICED:
                cands.append((len(ks) + 0.5, hashed(w, str(i)), r[:i] + UNVOICED[ch] + r[i + 1:]))
            if i and ch == 'う' and (r[i - 1] in O_ROW or r[i - 1] in U_ROW):
                cands.append((len(ks) + 0.4, hashed(w, str(i)), r[:i] + r[i + 1:]))
            if i and ch == 'っ' and r[i + 1:i + 2] not in P_ROW:
                cands.append((len(ks) + 0.5, hashed(w, str(i)), r[:i] + 'つ' + r[i + 1:]))
        cands.sort()
        out = []
        for cost, _, d in cands:
            if self.ok(w, r, d, real) and d not in out and cost <= len(ks) + 0.5:
                out.append(d)
            if len(out) == 3:
                break
        return out


# ---------- the bank ----------
KANA_RE = re.compile(r'^[぀-ヿ]$')


def meanings(en):
    """KANJIDIC2's first three meanings, in British spelling, leaving out radical names (dots and cross radical (no. 68))
    and (kokuji) notes"""
    out = []
    for m in en:
        m = uk(re.sub(r',? ?\(kokuji\)', '', m)).strip()
        if m and 'radical (no.' not in m and m.lower() not in [x.lower() for x in out]:
            out.append(m)
    return out[:3]


def choose_words(c, jd, joyo, by_kanji):
    """up to three words for a kanji not in the file yet: common words, those showing a reading not yet shown first,
    and a word written with the kanji alone (a kun word such as 拒む)"""
    def plain_word(w):
        """a word whose other kanji are all jōyō (so the learner meets no unknown character in it)"""
        return all(KANA_RE.match(ch) or ch in joyo for ch in w)
    cand = [x for x in by_kanji.get(c, []) if len(x['w']) <= 4 and plain_word(x['w'])]
    cand.sort(key=lambda x: (-x['score'], len(x['w']), x['w']))
    chosen = []
    for x in cand:
        # a common word, or failing that one from the dictionary (some N1 kanji have no common word)
        if len(chosen) < 3 and all(x['r'] != y['r'] for y in chosen) and (x['score'] > 0 or not chosen):
            chosen.append(x)
    solo = [x for x in by_kanji.get(c, []) if x['w'].startswith(c) and len(x['w']) >= 2 and all(KANA_RE.match(ch) for ch in x['w'][1:]) and x['score'] > 0]
    solo.sort(key=lambda x: -x['score'])
    if solo and all(solo[0]['w'] != y['w'] for y in chosen):
        if len(chosen) == 3:
            chosen[2] = solo[0]
        else:
            chosen.append(solo[0])
    return [(x['w'], x['r']) for x in chosen[:3]]


def build(kd, entries, joyo, reader, review=False, old=None, log=print):
    """the bank: {'source', 'count', 'kanji'}; old is the file as it stands (its kanji order and words are kept), None
    to choose every kanji's words afresh"""
    jd = Dict(entries, reader)
    bank = Bank(joyo, kd)
    wrong = Wrong(bank, jd, joyo, kd)
    picked = [(c, k) for c, k in kd.items() if k['grade'] in JOYO_GRADES and ((k['jlpt'] == '2') if review else (k['jlpt'] not in ('2', '3', '4')))]
    # most frequent first; without a rank, the old N1 list before the 2010 additions, then fewer strokes first
    picked.sort(key=lambda ck: (ck[1]['freq'] is None, ck[1]['freq'] or 0, ck[1]['jlpt'] != '1', ck[1]['s']))
    order = [c for c, k in picked]
    kept = {}
    if old:
        kept = {k['c']: k for k in old['kanji']}
        new = [c for c in order if c not in kept]
        gone = [c for c in kept if c not in set(order)]
        if new:
            log('new kanji, added at the end: ' + ''.join(new))
        if gone:
            log('kanji no longer in the list, kept in their places: ' + ''.join(gone))
        order = [k['c'] for k in old['kanji']] + new
    by_kanji = {}
    if len(kept) < len(order):
        for x in jd.words.values():
            for ch in set(x['w']):
                by_kanji.setdefault(ch, []).append(x)
    used = bank.usage(jd.common, order)
    out = []
    long_glosses = []
    for c in order:
        k = kd.get(c) or {'en': [], 's': 0}
        on, kun = bank.shown(c, used.get(c, {}))
        words = [(w['w'], w['r']) for w in kept[c]['w']] if c in kept else choose_words(c, jd, joyo, by_kanji)
        old_en = {w['w']: w['en'] for w in kept[c]['w']} if c in kept else {}
        ws = []
        for w, r in words:
            if w in GLOSSES:
                en = GLOSSES[w]
            else:
                gl = jd.glosses(w, r)
                if gl is None:
                    log('%s %s: not in JMdict as it stands; its meaning kept' % (w, r))
                    en = old_en.get(w, '')
                else:
                    en = short_gloss(gl, r)
                    if len(en) > 40:
                        long_glosses.append(w)
            ws.append({'w': w, 'r': r, 'en': en, 'x': wrong.pick(w, r, c)})
        out.append({'c': c, 'on': on, 'kun': kun, 'en': MEANINGS.get(c) or meanings(k['en']), 's': k['s'], 'w': ws})
    if long_glosses:
        log('%d meanings over 40 characters, to write in GLOSSES: %s' % (len(long_glosses), ' '.join(long_glosses)))
    return {'source': 'KANJIDIC2 and JMdict (EDRDG, CC BY-SA 4.0); readings shown from the jōyō table (2010); '
                      'look-alike kanji from KanjiVG (CC BY-SA 3.0)',
            'count': len(out), 'kanji': out}


def moved(old, new):
    """what a regeneration must never do, as a list of lines: a kanji out of its place, or a word (spelling or
    reading) out of its place in its kanji's list. Saved plans and notebooks name both by index."""
    out = []
    if len(new['kanji']) < len(old['kanji']):
        out.append('%d kanji, %d before' % (len(new['kanji']), len(old['kanji'])))
    for i, (a, b) in enumerate(zip(old['kanji'], new['kanji'])):
        if a['c'] != b['c']:
            out.append('kanji %d: %s became %s' % (i, a['c'], b['c']))
            continue
        wa, wb = [(w['w'], w['r']) for w in a['w']], [(w['w'], w['r']) for w in b['w']]
        if wa != wb[:len(wa)]:
            out.append('kanji %d %s: words %s became %s' % (i, a['c'], wa, wb))
    return out


def main(argv):
    args = [a for a in argv[1:] if not a.startswith('--')]
    if len(args) < 2:
        sys.exit(__doc__)
    review, fresh = '--review' in argv, '--fresh' in argv
    out_path = os.path.join(HERE, '..', 'content', 'kanji-review.json' if review else 'kanji.json')
    old = json.load(open(out_path, encoding='utf-8')) if os.path.exists(out_path) else None
    root = os.path.join(HERE, '..', '..')
    reader = read_reader_list([os.path.join(root, 'docs', 'reader', 'engine', f) for f in ('jm-1.txt', 'jm-2.txt')])
    bank = build(read_kanjidic(args[0]), read_jmdict(args[1]), read_joyo(JOYO_FILE), reader, review, None if fresh else old)
    if old and not fresh:
        bad = moved(old, bank)
        if bad:
            sys.exit('not written: a kanji or word would move, and saved plans name them by place\n' + '\n'.join(bad))
    elif old:
        print('--fresh: every kanji\'s words chosen again; %d moves from the file as it was' % len(moved(old, bank)))
    json.dump(bank, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    ks = bank['kanji']
    nw = sum(len(k['w']) for k in ks)
    print('%d kanji, %d words, %d kanji without a word; %d words with three wrong readings of their own, %d with two, '
          '%d with one, %d with none; %d kanji without a word that has three; %d bytes' % (
              len(ks), nw, sum(1 for k in ks if not k['w']), sum(1 for k in ks for w in k['w'] if len(w['x']) >= 3),
              sum(1 for k in ks for w in k['w'] if len(w['x']) == 2), sum(1 for k in ks for w in k['w'] if len(w['x']) == 1),
              sum(1 for k in ks for w in k['w'] if not w['x']), sum(1 for k in ks if not any(len(w['x']) >= 3 for w in k['w'])),
              os.path.getsize(out_path)))


if __name__ == '__main__':
    main(sys.argv)
