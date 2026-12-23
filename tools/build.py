"""Builds the whole site into docs/. Add a game = one line in tools/games.json, then: python3 tools/build.py
line: [slug, name, kind, one sentence, package id, live on Google Play 1/0, folder of the web build]"""
import json,os,shutil,html,re,sys
from PIL import Image;import segno
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));SRC=os.path.dirname(R);O=R+'/docs';BASE=os.environ.get('BASE','https://simozin1989.github.io/game-preview')
G=[dict(zip(('slug','name','kind','text','id','live','src'),g)) for g in json.load(open(R+'/tools/games.json'))];e=html.escape
PAD={'let-go-crab','circle-maze','quicksilver-lab','doodle-tidy'}                              # no banner slot of their own: the bar gets its own strip
SKIP={'release','orig.html','README.md','listing.md','android','store','tools','source','icon-512.png','icon-1024.png','admob-prod-config.js','native-ad-bundle.js.map'}
def pics(g):
    d=f"{O}/{g['slug']}";p=f"{R}/tools/art/{g['slug']}";ic,fe=p+'-icon.png',p+'-feature.png'
    i=Image.open(ic).convert('RGB');i.resize((256,256),Image.LANCZOS).save(d+'/icon.jpg',quality=88)
    f=Image.open(fe).convert('RGB');w=800;f.resize((w,f.height*w//f.width),Image.LANCZOS).save(d+'/card.jpg',quality=86)
def build(g):
    d=f"{O}/{g['slug']}";s=f"{SRC}/{g['src']}"
    if os.path.isdir(s):
        shutil.rmtree(d,ignore_errors=True);os.makedirs(d);shutil.copytree(s,d+'/play',ignore=lambda a,n:[x for x in n if x in SKIP or x.startswith('.')])
        for q,_,n in os.walk(d+'/play'):                          # the web never shows AdMob: real ad ids stay out of the public repo
            for x in n:
                if x.endswith(('.js','.html')):
                    y=open(q+'/'+x,encoding='utf8').read();z=re.sub(r'ca-app-pub-(?!3940256099942544)\d{16}([/~])\d+',r'ca-app-pub-0000000000000000\g<1>0000000000',y)
                    if z!=y:open(q+'/'+x,'w',encoding='utf8').write(z)
        t=open(d+'/play/index.html',encoding='utf8').read();open(d+'/play/index.html','w',encoding='utf8').write(re.sub(r'(<head[^>]*>)',r'\1<meta name="robots" content="noindex">',t,count=1))
    os.makedirs(d,exist_ok=True);pics(g)
    others=[x for x in G if x['live'] and x is not g];url=f"{BASE}/{g['slug']}/"
    title=f"{g['name']}: {g['kind']} - Play Free Online"
    q=segno.make(f"https://play.google.com/store/apps/details?id={g['id']}&referrer=utm_source%3Dweb_arcade%26utm_medium%3Dqr" if g['live'] else url,error='m').svg_inline(scale=4,border=0,dark='#2a1036')
    ld=json.dumps({'@context':'https://schema.org','@type':'VideoGame','name':g['name'],'description':g['text'],'url':url,'image':url+'card.jpg','genre':g['kind'],'gamePlatform':['Web browser','Android'],'operatingSystem':'Android','applicationCategory':'Game','author':{'@type':'Organization','name':'Simozin'},'offers':{'@type':'Offer','price':'0','priceCurrency':'USD'}})
    get=f'<a class="get" data-play="{g["id"]}" href="https://play.google.com/store/apps/details?id={g["id"]}" target="_blank" rel="noopener">Get it on Google Play</a>' if g['live'] else '<span class="soon">Coming soon to Google Play</span>'
    more=''.join(f'<li><a href="../{x["slug"]}/index.html"><img src="../{x["slug"]}/icon.jpg" alt="" width="76" height="76" loading="lazy">{e(x["name"])}</a></li>' for x in (others+[x for x in G if not x['live'] and x is not g])[:10])
    data=json.dumps({**{k:g[k] for k in('slug','name','id','live')},'others':[{k:x[k] for k in('slug','name','id')} for x in others]})
    open(d+'/index.html','w').write(f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>{e(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Play {e(g['name'])} free in your browser. {e(g['text'])} No download needed.">
<link rel="canonical" href="{url}"><link rel="icon" href="icon.jpg"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(g['text'])}"><meta property="og:image" content="{url}card.jpg"><meta property="og:url" content="{url}"><meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="../static/game.css"><script type="application/ld+json">{ld}</script></head>
<body><main id="stage"{' class="pad"' if g['slug'] in PAD else ''}><iframe id="play" src="play/index.html" title="{e(g['name'])}" allow="autoplay; fullscreen; clipboard-write; web-share; accelerometer; gyroscope"></iframe>
<div id="bar"><img id="bi" alt="" width="38" height="38"><div><span id="bt"></span><span id="bs"></span></div><a id="bg" class="get" target="_blank" rel="noopener" href="https://play.google.com/store/apps/dev?id=6495529660811945720">Install</a><button id="info" aria-label="About this game and more games">i</button></div></main>
<aside id="side"><button id="shut" aria-label="Back to the game">✕</button><a class="home" href="../index.html">← Simozin Games</a><h1>{e(g['name'])}</h1><p class="kind">{e(g['kind'])}</p><p>{e(g['text'])} Play it free in your browser, no download needed.</p>{get}
<div class="qr">{q}<p>{'Scan to install it on your Android phone.' if g['live'] else 'Scan to play it on your phone.'}</p></div><h2>More games to play</h2><ul class="more">{more}</ul></aside>
<script>const G={data}</script><script src="../static/ads.js"></script><script src="../static/game.js"></script></body></html>''')
only=set(sys.argv[1:]);shutil.rmtree(O+'/static',ignore_errors=True);shutil.copytree(R+'/static',O+'/static')
for g in G:
    if not only or g['slug'] in only or not os.path.isdir(f"{O}/{g['slug']}/play"):build(g)
    elif only:build({**g,'src':'-'})                             # keep its files, refresh its page
T=open(R+'/tools/home.html').read();cards=''.join(f'''<li><a href="{g['slug']}/index.html"><img src="{g['slug']}/card.jpg" alt="" width="800" height="391" loading="lazy"><b>{e(g['name'])}</b><span>{e(g['text'])}</span><em{' class="on"' if g['live'] else ''}>{'On Google Play' if g['live'] else 'Play in browser'}</em></a></li>''' for g in G)
open(O+'/index.html','w').write(T.replace('__CARDS__',cards).replace('__N__',str(len(G))).replace('__BASE__',BASE).replace('__DATA__',json.dumps([{k:g[k] for k in('slug','name','text')} for g in G])))
open(O+'/sitemap.xml','w').write('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join(f'<url><loc>{u}</loc></url>' for u in[BASE+'/']+[f"{BASE}/{g['slug']}/" for g in G])+'</urlset>')
open(O+'/robots.txt','w').write(f'User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml\n');open(O+'/.nojekyll','w').close();print(len(G),'games built')
