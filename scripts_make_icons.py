import json, pathlib, html, math
relic_dir = pathlib.Path('client/src/config/relics')
out_dir = pathlib.Path('client/public/relics')
out_dir.mkdir(parents=True, exist_ok=True)

THEMES = {
    'fire':      dict(bg1='#ff4b1f', bg2='#28040a', a='#fff06a', b='#ff8a2a', c='#ff2e63', glow='#ffb000'),
    'cold':      dict(bg1='#2cf7ff', bg2='#071637', a='#effdff', b='#77d7ff', c='#7a5cff', glow='#90f7ff'),
    'light':     dict(bg1='#fff36b', bg2='#160d35', a='#fffbd1', b='#ffd54a', c='#ff4fc4', glow='#fff06a'),
    'physical':  dict(bg1='#d7b36a', bg2='#100b08', a='#ffe1a3', b='#a66f35', c='#5cffb1', glow='#f0b45b'),
    'mana':      dict(bg1='#8b5cff', bg2='#100a2f', a='#f0dcff', b='#9b66ff', c='#24d9ff', glow='#b56cff'),
    'health':    dict(bg1='#ff315a', bg2='#24050b', a='#ffd0c9', b='#ff477e', c='#ffb000', glow='#ff4d6d'),
    'defense':   dict(bg1='#a7e8ff', bg2='#0b111c', a='#f4fbff', b='#7aa2ff', c='#f6c35f', glow='#9ec8ff'),
    'offense':   dict(bg1='#ff7a22', bg2='#18070a', a='#fff09b', b='#ff5038', c='#c64cff', glow='#ff8a2a'),
    'nature':    dict(bg1='#55ff9a', bg2='#071a12', a='#ddffd8', b='#4fd06f', c='#ffe45e', glow='#72ff8a'),
}

def theme_for(d):
    tags = set(d.get('tags', [])); text = (d.get('id','')+' '+d.get('name','')).lower()
    if 'fire' in tags or 'ember' in text or 'cinder' in text or 'ashen' in text: return 'fire'
    if 'cold' in tags or 'frost' in text or 'moon' in text: return 'cold'
    if 'light' in tags or 'radiant' in text or 'storm' in text: return 'light'
    if 'physical' in tags or 'stone' in text or 'iron' in text: return 'physical'
    if 'mana' in tags or 'arcane' in text: return 'mana'
    if 'health' in tags or 'hp' in tags or 'blood' in text or 'vital' in text: return 'health'
    if 'defense' in tags or 'ward' in text: return 'defense'
    if 'regen' in tags or 'verdant' in text: return 'nature'
    return 'offense'

def shape_for(d):
    t=(d.get('id','')+' '+d.get('name','')).lower(); tags=set(d.get('tags', []))
    if any(x in t for x in ['ward','guard','iron']): return 'shield'
    if any(x in t for x in ['fang','edge','bite','strike']): return 'blade'
    if any(x in t for x in ['heart','vitality','blood']): return 'heart'
    if any(x in t for x in ['thread','weave','current']): return 'rune'
    if any(x in t for x in ['reservoir','core','pulse']): return 'core'
    if any(x in t for x in ['rhythm','verdant']): return 'leaf'
    if any(x in t for x in ['force','stone']): return 'hammer'
    if any(x in t for x in ['storm','momentum']): return 'storm'
    if any(x in t for x in ['growth','transcendent']): return 'crown'
    return 'crystal'

SHAPES = {
'shield': '<path d="M64 13 101 28v30c0 28-15 49-37 59-22-10-37-31-37-59V28L64 13Z" fill="url(#gem)" stroke="url(#rim)" stroke-width="4"/><path d="M64 23v83M39 43c15 7 35 7 50 0M42 64c12 7 32 7 44 0" stroke="#fff" stroke-opacity=".42" stroke-width="4" stroke-linecap="round"/><path d="M64 33 78 58l-14 34-14-34 14-25Z" fill="url(#spark)" opacity=".9"/>',
'blade': '<path d="M76 10 104 33 61 101l-28 10 9-29 34-72Z" fill="url(#gem)" stroke="url(#rim)" stroke-width="4" stroke-linejoin="round"/><path d="M87 25 51 85M40 93l-16 16" stroke="#fff" stroke-opacity=".45" stroke-width="5" stroke-linecap="round"/><path d="m87 25 10 9-18 7Z" fill="url(#spark)"/>',
'heart': '<path d="M64 108C43 89 25 74 25 49c0-15 11-27 25-27 7 0 12 3 14 8 3-5 8-8 15-8 14 0 25 12 25 27 0 25-19 40-40 59Z" fill="url(#gem)" stroke="url(#rim)" stroke-width="4"/><path d="M38 65h16l7-16 12 34 10-21h17" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M52 39c6-6 15-7 23-1" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>',
'rune': '<path d="M25 88c22-64 56-64 78 0" fill="none" stroke="url(#gem)" stroke-width="12" stroke-linecap="round"/><path d="M103 40c-22 64-56 64-78 0" fill="none" stroke="url(#spark)" stroke-width="8" stroke-linecap="round"/><circle cx="64" cy="64" r="17" fill="url(#gem)" stroke="#fff" stroke-opacity=".55" stroke-width="3"/><path d="M45 51h38M45 77h38M64 37v54" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>',
'core': '<circle cx="64" cy="64" r="34" fill="url(#gem)" stroke="url(#rim)" stroke-width="4"/><path d="M24 64h22M82 64h22M64 24v22M64 82v22" stroke="url(#spark)" stroke-width="7" stroke-linecap="round"/><path d="M43 73c13 8 30 8 43 0M45 51c12-9 27-9 38 0" stroke="#fff" stroke-opacity=".45" stroke-width="4" stroke-linecap="round"/><circle cx="64" cy="64" r="12" fill="url(#spark)"/>',
'leaf': '<path d="M101 23C56 23 25 51 29 101c45 2 72-27 72-78Z" fill="url(#gem)" stroke="url(#rim)" stroke-width="4"/><path d="M35 96c22-28 42-49 63-69M55 77l-4-27M72 58l24 3" stroke="#fff" stroke-opacity=".48" stroke-width="5" stroke-linecap="round"/><circle cx="44" cy="37" r="7" fill="url(#spark)"/>',
'hammer': '<path d="M41 20h51l15 18-19 22H43L21 38l20-18Z" fill="url(#gem)" stroke="url(#rim)" stroke-width="4"/><path d="M58 59h18v54H58z" fill="url(#spark)" stroke="url(#rim)" stroke-width="4"/><path d="M36 39h55M49 28l-9 22M80 28l9 22" stroke="#fff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>',
'storm': '<path d="M74 9 27 70h31l-8 49 51-67H70L74 9Z" fill="url(#gem)" stroke="url(#rim)" stroke-width="4" stroke-linejoin="round"/><path d="M30 33c12-13 28-17 47-10M53 105c14 4 29 0 43-12" fill="none" stroke="url(#spark)" stroke-width="6" stroke-linecap="round"/><circle cx="97" cy="32" r="6" fill="url(#spark)"/>',
'crown': '<path d="M25 93h78l-8-50-20 19-11-35-12 35-20-19-7 50Z" fill="url(#gem)" stroke="url(#rim)" stroke-width="4" stroke-linejoin="round"/><path d="M33 101h62" stroke="url(#rim)" stroke-width="8" stroke-linecap="round"/><circle cx="64" cy="24" r="7" fill="url(#spark)"/><circle cx="31" cy="39" r="6" fill="url(#spark)"/><circle cx="97" cy="39" r="6" fill="url(#spark)"/>',
'crystal': '<path d="M64 11 97 43 84 109H44L31 43 64 11Z" fill="url(#gem)" stroke="url(#rim)" stroke-width="4"/><path d="M64 11v98M31 43h66M44 109l20-66 20 66" stroke="#fff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/><path d="M51 33c8-8 18-8 27 0" stroke="#fff" stroke-opacity=".6" stroke-width="5" stroke-linecap="round"/>'
}

def svg(d):
    th=THEMES[theme_for(d)]; shape=shape_for(d); title=html.escape(d.get('name', d['id']))
    # deterministic ornament rotation by id
    n=sum(map(ord,d['id']))%360
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-labelledby="title desc">
  <title id="title">{title} relic icon</title>
  <desc id="desc">A vibrant, shiny, high-fantasy relic icon for {title}.</desc>
  <defs>
    <radialGradient id="bg" cx="50%" cy="40%" r="65%"><stop offset="0" stop-color="{th['bg1']}" stop-opacity=".62"/><stop offset=".55" stop-color="{th['c']}" stop-opacity=".28"/><stop offset="1" stop-color="{th['bg2']}"/></radialGradient>
    <linearGradient id="gem" x1="24" y1="14" x2="104" y2="114"><stop offset="0" stop-color="{th['a']}"/><stop offset=".45" stop-color="{th['b']}"/><stop offset="1" stop-color="{th['c']}"/></linearGradient>
    <linearGradient id="rim" x1="20" y1="20" x2="108" y2="108"><stop offset="0" stop-color="#ffffff"/><stop offset=".42" stop-color="{th['glow']}"/><stop offset="1" stop-color="#3b1640"/></linearGradient>
    <radialGradient id="spark" cx="35%" cy="25%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="{th['glow']}"/><stop offset="1" stop-color="{th['c']}"/></radialGradient>
    <filter id="shine" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.2" result="b"/><feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 .7 0"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <circle cx="64" cy="64" r="58" fill="url(#bg)" stroke="url(#rim)" stroke-width="4"/>
  <g opacity=".42" stroke="{th['glow']}" stroke-width="2.5" stroke-linecap="round">
    <path d="M64 9v14M64 105v14M9 64h14M105 64h14"/>
    <path d="M24 24l10 10M94 94l10 10M104 24 94 34M34 94l-10 10"/>
  </g>
  <g transform="rotate({n} 64 64)" opacity=".28" fill="none" stroke="{th['a']}" stroke-width="3"><circle cx="64" cy="64" r="47"/><path d="M64 17 83 64 64 111 45 64Z"/></g>
  <g filter="url(#shine)">{SHAPES[shape]}</g>
  <g fill="#fff" opacity=".85"><circle cx="35" cy="29" r="2.6"/><circle cx="94" cy="42" r="2"/><circle cx="99" cy="91" r="2.8"/></g>
</svg>'''

count=0; updated=[]
for p in sorted(relic_dir.glob('*.json')):
    if p.name.endswith('.tmp'): continue
    d=json.load(open(p))
    if d.get('id') in {'ashen-heart','moonlit-keystone'}: continue
    img=d.get('image') or f"/relics/{d['id']}.svg"
    d['image']=img
    p.write_text(json.dumps(d, indent=2)+"\n")
    (pathlib.Path('client/public') / img.lstrip('/')).write_text(svg(d))
    count+=1; updated.append(d['id'])
print('reworked old relic icons:', count)
print(', '.join(updated))
