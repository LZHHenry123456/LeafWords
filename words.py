from pathlib import Path
import re,json,collections,hashlib,base64,sys,wave
def read(name):return Path(name).read_text(encoding='utf-8')
def write(name,data):Path(name).write_text(data,encoding='utf-8')
records=[]
def add(group,english,meaning,note=''):
    english=english.strip().replace('’',"'").replace('．','.').replace('＝','=').replace('（','(').replace('）',')')
    english=re.sub(r'\s+',' ',english).strip()
    meaning=re.sub(r'\.{2,}|…+','……',meaning.strip()).replace('宜判','宣判').replace('上了年级','上了年纪')
    if english.startswith('*'):english,note=english[1:],'教材标星 · 只需理解'
    if '=' in english:
        english,other=english.split('=',1);note+=' 亦可用 '+other.strip();english=english.strip()
    records.append([group,english,meaning,note.strip()])
for num,line in enumerate(read('units.txt').splitlines(),1):
    for item in line.split('|'):add('Unit '+str(num),*re.split(r' (?=[（\u4e00-\u9fff])',item,1))
pages=['\n'.join(read(f'page{num}.txt').splitlines()[2:]) for num in range(1,19)]
for line in pages[0].split('中文意思\n')[1].split('\n名词')[0].splitlines():
    word,forms=line.split(' ',1); forms,cn=forms.rsplit(' ',1);add('不规则动词',word,cn,'过去式 / 过去分词：'+(forms.replace('(am, is, are) ','').replace('were been','were / been') if word=='be' else forms.replace(' ',' / ')))
front=('\n'.join(pages[:3])).split('\n名词\n')[1].split('超纲单词')[0]; groups=re.split('\n(动词|形容词|副词|短语)\n',front); groups.insert(0,'名词')
for group,chunk in zip(groups[::2],groups[1::2]):
    for item in chunk.replace('\n','').strip('；').split('；'):
        add(group,*item.split(' ',1))
for start,end,group in [(2,7,'拓展认读'),(7,18,'高频短语')]:
    rows=[]
    for line in '\n'.join(pages[start:end]).splitlines():
        if not line or line[0] in '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚㉛㉜㉝㉞㉟㊱㊲㊳㊴㊵㊶㊷㊸㊹㊺→':continue
        if re.match(r'^\d+、',line):rows.append(line.split('、',1)[1])
        elif rows:rows[-1]+= (' ' if re.search('[A-Za-z]$',rows[-1]) and re.match('[a-z]',line) else '')+line
    for row in rows:
        row=row.replace('（','(').replace('）',')').replace('．','.').replace('’',"'").replace('＝','=')
        match=re.search(r'[\u4e00-\u9fff]',row)
        if not match:print('skip',row);continue
        pos=match.start();pos-=int(row[pos-1]=='(');eng,cn=row[:pos].strip(),row[pos:].strip()
        tag=re.search(r'\s+((?:(?:adj|adv|v|n|prep|conj|pron|num|interj|aux)\.?[&＆/ ]*)+\.)$',eng)
        if tag:eng=eng[:tag.start()]
        add(group,eng,cn,tag[1] if tag else '')
for rec in records:
    rec[1]=rec[1].replace('tum into','turn into').replace('one;s',"one's").replace('sigh up','sign up').replace('cleanup','clean up')
    rec[1]=rec[1].replace('dare v.&modal','dare').replace('sb.a','sb. a').replace('sb. around','sb. around').replace('......','...')
    rec[2]=rec[2].replace('保护户','保护').replace('过去尝尝','过去常常')
print(collections.Counter(rec[0] for rec in records),len(records))
write('check.txt','\n'.join(str(idx)+' '+row[1]+' '+row[2] for idx,row in enumerate(records)))
def speech(eng):
    return re.sub(r'\s+',' ',eng.replace('sth.','something').replace('sb.','somebody').replace('sth)','something)').replace('...',' ').replace('(',' ').replace(')',' ').replace('/',' or ').strip())
sounds=list(dict.fromkeys(speech(rec[1]) for rec in records)); Path('audio').mkdir(exist_ok=True)
def key(text):return hashlib.sha256(text.encode()).hexdigest()[:16]
write('say.txt','\n'.join(key(text)+'|'+text for text in sounds))
if 'build' in sys.argv:
    sys.path.insert(0,'libs');import lameenc
    audio=[]
    for text in sounds:
        wav=Path('audio')/(key(text)+'.wav');mp3=wav.with_suffix('.mp3')
        if not mp3.exists():
            with wave.open(str(wav)) as source:
                assert source.getnchannels()==1 and source.getsampwidth()==2
                codec=lameenc.Encoder();codec.set_bit_rate(48);codec.set_in_sample_rate(source.getframerate());codec.set_channels(1);codec.set_quality(3);mp3.write_bytes(codec.encode(source.readframes(source.getnframes()))+codec.flush())
        audio.append(base64.b64encode(mp3.read_bytes()).decode())
    for rec in records:rec.append(sounds.index(speech(rec[1])))
    print('voices',len(audio),min(map(len,audio)),max(map(len,audio)))
    from enrich import compose
    write('../outputs/LeafWords.html',compose(records,audio))
