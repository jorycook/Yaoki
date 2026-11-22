"""Makes the N1 app's spoken clips: project/audio/ (every lesson's clips, one MP3 file each, named in audio/clips.js)
and project/sound-mock.js (the first mini mock and the sound check, as base64 text).

usage: python3 make-sound.py            (from this folder; the first run takes a while, later runs only redo what changed)
       python3 make-sound.py --check    (makes nothing: reads every piece for numbers the voice would misread, and lists
                                         the clips a run would make; needs misaki[ja] and UniDic, not the voice model)
Needs Python 3.10 to 3.12 with kokoro 0.9.4, misaki[ja] and numpy, the UniDic dictionary (python3 -m unidic download,
about 500 MB) and ffmpeg on the path. The voice model (hexgrad/Kokoro-82M, Apache-2.0) is fetched from Hugging Face
on first use.

Voices: the narrator jf_gongitsune and the man jm_kumo, as named in the N5 to N2 app's licences (both built from
Koniwa recordings, CC BY 3.0), and the woman jf_alpha. Every clip is MP3, 24 kHz mono, 32 kbit/s,
with its length in milliseconds, which the screens use to keep time with it. The sound check (m_check)
says nothing about the level, so it is the same clip as in the N5 to N2 app.

Where the text-to-speech would misread a word, the spoken text spells it out (SAY) and the screen keeps
the written form. A number is said together with its choice, as one sentence: said alone, いち comes out unclear.
Kokoro's Japanese front end leaves out 、 and 。, so the text is cut at them and the model's own pause marks are put
back between the pieces. Before anything is made, every piece is read as the front end reads it, and the run stops
on a number it would say wrong (misread(): 一か月 as いちかげつ, 年に一度 as いっど); a readings.json entry fixes it."""
import base64
import os
import re
import subprocess
import sys
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.join(HERE, 'project')
N2_PROJECT = os.path.join(HERE, '..', 'yaoki', 'project')
SR = 24000
NARR, MAN, WOMAN = 'jf_gongitsune', 'jm_kumo', 'jf_alpha'
NUM = ['いち、', 'に、', 'さん、', 'よん、']
# written form -> what the voice is given, where the voice would misread a word: these, and content/readings.json
# (a fragment of a lesson or mock text, long enough to be unique, and the same with the word in kana)
SAY = {'技術畑': '技術ばたけ', '何分不慣れ': 'なにぶん不慣れ', '何分ほど': 'なんぷんほど'}
_readings = os.path.join(HERE, 'content', 'readings.json')
if os.path.exists(_readings):
    import json as _json
    SAY.update(_json.load(open(_readings, encoding='utf-8')))

_pipe = None


def pipeline():
    """the voice, loaded on first use (--check needs none)"""
    global _pipe
    if _pipe is None:
        from kokoro import KPipeline
        _pipe = KPipeline(lang_code='j', repo_id='hexgrad/Kokoro-82M')
    return _pipe


PAUSE = {'、': ',', '。': '.', '？': '?', '！': '!'}


def phonemes(sentence):
    out = ''
    for piece, mark in re.findall(r'([^、。？！]*)([、。？！]?)', sentence):
        if piece.strip():
            out += pipeline().g2p(piece)[0].strip()
        if mark:
            out = out.rstrip() + PAUSE[mark] + ' '
    return out.strip()


def said(text):
    """the text with the fixed readings (SAY): what the voice is given"""
    for k, v in SAY.items():
        text = text.replace(k, v)
    return text


def speak(text, voice, speed):
    text = said(text)
    pipe = pipeline()
    pack = pipe.load_voice(voice)
    # one sentence at a time, each with its commas
    audio = np.concatenate([type(pipe).infer(pipe.model, phonemes(s), pack, speed).audio.numpy()
                            for s in re.findall(r'[^。？！]+[。？！]?', text) if s.strip()])
    # trim the model's own silence: the clip timing is set by the gaps below
    on = np.where(np.abs(audio) > 0.01)[0]
    return audio[max(0, on[0] - int(0.03 * SR)):on[-1] + int(0.08 * SR)]


# ---------- numbers the voice would misread ----------
# The front end (misaki) reads each piece with UniDic, which takes a number as a word of its own. In some sentences it
# then misses the sound change before a counter (一か月 said いちかげつ, 一回 いちかい, 一周 いちしゅう, 一審 いちしん) or
# makes one where there is none (年に一度 said いっど), it may say 十 as じっ, heard as 実, and it gives a number its
# everyday reading where the counter takes another (九月 said きゅうがつ, 四時 しじ). misread() finds these the way the
# front end reads, piece by piece; the author then adds a content/readings.json entry that writes the number in kana
# (順番待ちが一か月ほど -> 順番待ちがいっかげつほど), or, where the reading is right after all, adds the number and the
# word after it to READ_OK.
# A number, the end of its reading when nothing changes, and the sounds that change it (the next word's first consonant;
# h is said p after the change: いっぱい): 一 and 八 before k, s, t, h, p; 六 and 百 before k, h, p only (ろくさい,
# ひゃくとう). UniDic may keep a number of several kanji as one word (二十 read ニジッ before 歳, 三十 サンジッ before 年),
# also after 何 or 数 (何百 before 回, said なんびゃくかい): such a number is read by its last kanji.
CHANGES = {'一': ('イチ', 'kstph'), '六': ('ロク', 'khp'), '八': ('ハチ', 'kstph'), '百': ('ャク', 'khp')}
# A number and a counter that fix its reading, and how that reading ends: よじ, よじかん, しがつ, しちがつ, くじ, くじかん
# and くがつ, which UniDic reads しじ (or よんじ), よんじかん, よんがつ, なながつ, きゅうじ, きゅうじかん and きゅうがつ.
FIXED = {('四', '時'): 'ヨ', ('四', '時間'): 'ヨ', ('四', '月'): 'シ', ('七', '月'): 'シチ',
         ('九', '時'): 'ク', ('九', '時間'): 'ク', ('九', '月'): 'ク'}
NUMERALS = '一二三四五六七八九十百千万'
READ_OK = {'一から'}  # 一から (from scratch) keeps いち
_ROW = {}
for _row, _kana in (('k', 'カキクケコ'), ('s', 'サシスセソ'), ('t', 'タチツテト'), ('h', 'ハヒフヘホ'), ('p', 'パピプペポ')):
    for _k in _kana:
        _ROW[_k] = _row
_tagger = None


def misread(text):
    """the numbers the voice would say wrong in a text it is given (after SAY), as messages"""
    global _tagger
    if _tagger is None:
        from misaki.cutlet import Cutlet  # the front end's own reader: the same dictionary and the same clean-up
        _tagger = Cutlet()
    import jaconv
    out = []
    for piece in re.split(r'[、。？！]', text):
        if not piece.strip():
            continue
        words = list(_tagger.tagger(_tagger._normalize_text(piece)))
        for w, n in zip(words, words[1:]):
            num = w.surface[1:] if w.surface[:1] in '何数' else w.surface  # 何百, 数千: the number after 何 or 数
            if not num or any(c not in NUMERALS for c in num):
                continue  # not a number in kanji (一人, 十分 and 一緒 are words of their own)
            last = num[-1]
            read = w.feature.pron or w.feature.kana or w.surface
            nread = jaconv.hira2kata(n.feature.pron or n.feature.kana or n.surface)
            row = _ROW.get(nread[:1], '')
            pair = w.surface + n.surface
            loan = re.match(r'[ァ-ヺー]{2}', n.surface)  # ページ, メートル: no change (いちページ)
            fixed = FIXED.get((last, n.surface))
            what = None
            if pair in READ_OK or last + n.surface in READ_OK:
                continue
            if fixed and not read.endswith(fixed):
                what = 'say %s' % jaconv.kata2hira(fixed)
            elif last in CHANGES and read.endswith(CHANGES[last][0]) and row and row in CHANGES[last][1] and not loan:
                what = 'no small っ'
            elif read.endswith('ッ') and row not in ('k', 's', 't', 'p'):
                what = 'a small っ before %s' % nread[:1]
            elif last == '十' and read.endswith('ジッ'):
                what = 'じっ (say じゅっ)'
            elif last == '十' and read.endswith(('ジュウ', 'ジュー')) and row and n.feature.pos2 != '数詞' and not loan:
                what = 'no small っ (say じゅっ)'
            if what:
                out.append('%s read %s+%s, %s, in 「%s」' % (pair, read, nread, what, piece))
    return out


def silence(sec):
    return np.zeros(int(sec * SR), dtype=np.float32)


def clip(parts, speed=1.0):
    """parts: (voice, text) to say, or a number of seconds of silence. Gaps stretch with a slower speed."""
    out = [silence(0.1)]
    for p in parts:
        out.append(silence(p / speed) if isinstance(p, (int, float)) else speak(p[1], p[0], speed))
    out.append(silence(0.2))
    return np.concatenate(out).astype(np.float32)


def numbered(voice, options, gap=1.0):
    """the way the exam reads choices: each one after its number, with a pause between them"""
    parts = []
    for n, t in enumerate(options):
        parts += [gap, (voice, NUM[n] + t)]
    return parts


def mp3(audio):
    with tempfile.TemporaryDirectory() as d:
        wav, out = os.path.join(d, 'a.f32'), os.path.join(d, 'a.mp3')
        audio.astype(np.float32).tofile(wav)
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', wav,
                        '-codec:a', 'libmp3lame', '-b:a', '32k', '-ar', str(SR), '-ac', '1', out], check=True)
        return open(out, 'rb').read()


def entry(key, audio):
    ms = int(round(len(audio) / SR * 100)) * 10
    return "c['%s'] = { ms: %d, b: '%s' };" % (key, ms, base64.b64encode(mp3(audio)).decode('ascii'))


def write(name, comment, entries):
    body = '\n'.join(entries)
    text = '/* %s Played by sound.js. */\n(function () {\nvar c = window.__ykClips = window.__ykClips || {};\n%s\n})();\n' % (comment, body)
    open(os.path.join(PROJECT, name), 'w', encoding='utf-8').write(text)
    print('%s: %d clips, %d bytes' % (name, len(entries), len(text)))


# ---------- lessons: every lesson's teach page examples, words and listening item, one MP3 file each ----------
# Kept as files in project/audio (the build copies them), named in audio/clips.js. A clip is made again only when
# its text or voice changes: audio/clips.json keeps what each file says.
AUDIO = os.path.join(PROJECT, 'audio')
VOICE = {'男': MAN, '女': WOMAN}


def spoken(text):
    """what the voice is given for a text with markup: the furigana instead of its kanji, no 【】, and the fixed readings"""
    text = re.sub(r'[一-鿿々〆ヶ]+《([^》]+)》', r'\1', text)
    text = text.replace('【', '').replace('】', '')
    return said(text)


def lesson_clips(lesson):
    """(key, parts) for one lesson"""
    lid = lesson['id']
    out = []
    for p, pat in enumerate(lesson['grammar']['patterns']):
        for e, ex in enumerate(pat['ex']):
            out.append(('g.%s.%d.%d' % (lid, p, e), [(NARR, spoken(ex['ja']))]))
    # the lesson's five words, then the fifteen of its word bank (BANKS.md), numbered on from 5
    for n, w in enumerate(list(lesson.get('vocab', [])) + list(lesson.get('vocab2', []))):
        out.append(('w.%s.%d' % (lid, n), [(NARR, w['r'] + '。'), 0.6, (NARR, spoken(w['ex']['ja']))]))
    t = lesson['listening']
    other = WOMAN if t['who'] == '男' else MAN
    # the replies as said, so that a readings.json entry for a reply changes the clip's signature too
    parts = [(VOICE[t['who']], spoken(t['line']))] + numbered(other, [spoken(r) for r in t['replies']])
    out.append(('l.%s' % lid, parts))
    # the slower take, for the 0.8x button
    out.append(('l.%s.slow' % lid, parts, 0.8))
    # the longer listening item of the bank: one clip per part, as a mock's (l.<lesson id>.<part>)
    t2 = lesson.get('listening2')
    if t2:
        for a in t2['audio']:
            out.append(('l.%s.%s' % (lid, a['part']), part_lines(a['lines'], t2['kind'])))
    return out


def part_lines(lines, kind):
    """the parts of a listening item (a mock's or the bank's) as (voice, text) with pauses: a numbered choice is said
    by the narrator, or in a quick-response item by the other speaker than the line's"""
    speakers = [w for w, _ in lines if w in VOICE]
    parts = []
    for who, text in lines:
        if who in ('1', '2', '3', '4'):
            voice = NARR if kind != 'quick' else (WOMAN if speakers and speakers[0] == '男' else MAN)
            parts += [1.0, (voice, NUM[int(who) - 1] + spoken(text))]
        else:
            parts += [0.5, (VOICE.get(who, NARR), spoken(text))]
    return parts[1:]


def mock_clips(mock):
    """(key, parts) for each listening part of a mock that names no clips of its own (mock 2 on; see content/MOCKS.md)"""
    out = []
    n = 0
    for sec in mock['sections']:
        for it in sec['items']:
            n += 1
            if 'audio' not in it or any('clip' in a for a in it['audio']):
                continue
            for a in it['audio']:
                out.append(('m%d.%d.%s' % (mock['id'], n, a['part']), part_lines(a['lines'], it['kind'])))
    return out


def signature(parts, speed):
    import hashlib
    import json
    return hashlib.sha1(json.dumps([parts, speed], ensure_ascii=False).encode('utf-8')).hexdigest()[:12]


def known_clips():
    import json
    known_path = os.path.join(AUDIO, 'clips.json')
    return json.load(open(known_path, encoding='utf-8')) if os.path.exists(known_path) else {}


def stale(items, known):
    """the keys of the items whose file is missing or says something else"""
    out = []
    for key, parts, *rest in items:
        speed = rest[0] if rest else 1.0
        if not (key in known and known[key]['sig'] == signature(parts, speed) and os.path.exists(os.path.join(AUDIO, key + '.mp3'))):
            out.append(key)
    return out


def make_files(items):
    """items: (key, parts). Writes the MP3 files that are missing or out of date, and audio/clips.js"""
    import json
    os.makedirs(AUDIO, exist_ok=True)
    known_path = os.path.join(AUDIO, 'clips.json')
    known = known_clips()
    keep = {}
    made = 0
    for key, parts, *rest in items:
        speed = rest[0] if rest else 1.0
        sig = signature(parts, speed)
        f = os.path.join(AUDIO, key + '.mp3')
        if key in known and known[key]['sig'] == sig and os.path.exists(f):
            keep[key] = known[key]
            continue
        audio = clip(parts, speed)
        open(f, 'wb').write(mp3(audio))
        keep[key] = {'sig': sig, 'ms': int(round(len(audio) / SR * 100)) * 10}
        made += 1
        print('  made %s (%d ms)' % (key, keep[key]['ms']), flush=True)
    for f in os.listdir(AUDIO):
        if f.endswith('.mp3') and f[:-4] not in keep:
            os.remove(os.path.join(AUDIO, f))
    json.dump(keep, open(known_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
    lines = ["c['%s'] = { ms: %d, u: 'audio/%s.mp3' };" % (k, v['ms'], k) for k, v in sorted(keep.items())]
    open(os.path.join(AUDIO, 'clips.js'), 'w', encoding='utf-8').write(
        '/* Generated by make-sound.py: the spoken clips kept as files next to this one. Synthetic voices. Played by sound.js. */\n'
        '(function () {\nvar c = window.__ykClips = window.__ykClips || {};\n%s\n})();\n' % '\n'.join(lines))
    size = sum(os.path.getsize(os.path.join(AUDIO, k + '.mp3')) for k in keep)
    print('audio/: %d clips (%d made now), %d bytes' % (len(keep), made, size))


def lessons_in_order():
    """the lessons with their banks, as build-content.mjs joins them (so the clips follow the same numbering)"""
    import json
    syllabus = json.load(open(os.path.join(HERE, 'content', 'syllabus.json'), encoding='utf-8'))
    out = []
    for w in syllabus['weeks']:
        banks = {}
        for kind in ('words', 'reading', 'listening'):
            f = os.path.join(HERE, 'content', kind, 'u%d.json' % w['n'])
            banks[kind] = json.load(open(f, encoding='utf-8')) if os.path.exists(f) else None
        for d in w['days']:
            f = os.path.join(HERE, 'content', 'lessons', 'u%dl%d.json' % (w['n'], d['d']))
            if not os.path.exists(f):
                continue
            lesson = json.load(open(f, encoding='utf-8'))
            lesson['vocab2'] = (banks['words'] or {}).get('lessons', {}).get(str(d['d']), [])
            items = (banks['listening'] or {}).get('items') or []
            lesson['listening2'] = items[d['d'] - 1] if len(items) >= d['d'] else None
            out.append(lesson)
    return out


# ---------- mini mock listening ----------
Q10 = '男の人は、このあとまず何をしなければなりませんか。'
TALK10 = [
    (WOMAN, '来週の発表、資料はもうできてる？'),
    (MAN, 'はい、ほぼ。あとはグラフを最新の数字に差し替えるだけです。'),
    (WOMAN, 'そう。それがね、先方の担当の方が替わったらしいのよ。今度の方は技術畑の出身だそうだから、細かい質問が出るかもしれない。'),
    (MAN, 'そうですか。じゃあ、想定される質問と答えをまとめておきます。'),
    (WOMAN, 'それもお願い。でも、その前に、当日何人いらっしゃるのか先方に確認してくれる？ 人数によっては、会議室を変えてもらわないといけないから。'),
    (MAN, 'わかりました。すぐ問い合わせます。'),
]
TALK11 = '「最近の若者は本を読まない」とよく言われます。確かに、紙の本の売り上げは年々減っています。ところが、調査を見ると、若い人たちが一日に読む文字の量は、むしろ増えているんです。スマートフォンでニュースや記事を読み、友人と長い文章をやり取りしている。問題は、読む量ではなく、一つの文章とじっくり向き合う時間が減っていることではないでしょうか。'
CHOICES11 = ['紙の本の売り上げが減っている理由', '若者が読む量と、読み方の変化', 'スマートフォンで読書をする利点', '若者に本を読ませるための方法']
# (key, parts) of the first mini mock's clips, kept in sound-mock.js
MOCK1 = [
    ('m10_q', [(NARR, '会社で、女の人と男の人が、取引先での発表について話しています。' + Q10)]),
    ('m10_talk', [x for t in TALK10 for x in (0.5, t)][1:]),
    ('m10_q2', [(NARR, Q10)]),
    ('m11_talk', [(NARR, 'ラジオで、大学の先生が話しています。'), 0.8, (MAN, TALK11)]),
    ('m11_q', [(NARR, '先生は、何について話していますか。')] + numbered(NARR, CHOICES11)),
    ('m12_line', [(WOMAN, '部長、お言葉を返すようですが、その計画には少々無理があるかと存じます。')]),
    ('m12_replies', numbered(MAN, ['いや、言葉は返さなくていいよ。', 'うん、無理をしないで進めてくれ。', 'そうか。どこが気になるのか聞かせてくれ。'])[1:]),
]


def mocks_in_order():
    import json
    d = os.path.join(HERE, 'content', 'mocks')
    return [json.load(open(os.path.join(d, f), encoding='utf-8')) for f in sorted(os.listdir(d)) if f.endswith('.json')]


def misreadings(items):
    """every misread number in these clips, as 'key: message'"""
    out = []
    for key, parts, *rest in items:
        for p in parts:
            if not isinstance(p, (int, float)):
                out += ['%s: %s' % (key, m) for m in misread(said(p[1]))]
    return list(dict.fromkeys(out))


def main():
    items = [c for lesson in lessons_in_order() for c in lesson_clips(lesson)] + [c for m in mocks_in_order() for c in mock_clips(m)]
    wrong = misreadings(items + MOCK1)
    for m in wrong:
        print('misread: ' + m)
    if '--check' in sys.argv[1:]:
        todo = stale(items, known_clips())
        print('%d clips read, %d misread number(s); a run would make %d clip(s)%s' % (
            len(items) + len(MOCK1), len(wrong), len(todo), (': ' + ' '.join(todo)) if todo else ''))
        sys.exit(1 if wrong else 0)
    if wrong:
        sys.exit('%d misread number(s): add a content/readings.json entry for each (or the pair to READ_OK), then run again' % len(wrong))
    make_files(items)
    check = re.search(r"c\['m_check'\] = \{[^}]*\};", open(os.path.join(N2_PROJECT, 'sound-mock.js'), encoding='utf-8').read()).group(0)
    write('sound-mock.js', 'Yaoki prototype sound data, N1: the mini mock listening section and its sound check. Synthetic voices, MP3 as base64.',
          [check] + [entry(k, clip(parts)) for k, parts in MOCK1])


if __name__ == '__main__':
    main()
