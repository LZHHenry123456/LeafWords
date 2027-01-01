from pathlib import Path
from phon import ipa,missing
import json,re,base64
def read(name):return Path(name).read_text('utf8')
def encoded(name):return base64.b64encode(Path(name).read_bytes()).decode()
def lessons(records):
    numbers=list(map(int,read('photoids.txt').split()))
    entries=[];images={}
    for line in (read('examples.txt')+'\n'+read('phrases.txt')).splitlines():
        if not line:continue
        start,row=line.split(' ',1);assert int(start)==len(entries),start
        for example in row.split('|'):
            index=len(entries);en=records[index][1]
            text=re.sub(r'^[^a-zA-Z~\[]+','',example)
            if text.startswith('~'):text='['+en[0].upper()+en[1:]+']'+text[1:]
            text=text.replace('~','['+en+']');assert '[' in text and ']' in text,(index,text)
            if text[-1] not in '?!':text+='.'
            photo=numbers[index]
            if photo not in images:images[photo]=encoded(f'photos/{photo}.jpg')
            entries.append([ipa(en),text,photo])
    assert not missing and len(numbers)==len(entries)==len(records),(missing,len(entries),len(numbers))
    print('Cards:',len(entries),'photos:',len(images))
    return entries,images
def compose(records,audio):
    cards,images=lessons(records)
    files={key:encoded(name) for key,name in [('entry','ocr.js'),('worker','worker.js'),('core','core.js'),('lang','eng.gz'),('chinese','chi_sim.gz')]}
    data={'cards':cards,'images':images,'ocrFiles':files,'credits':read('phonetics/cmudict/data/LICENSE')+'\n\nTesseract.js · tessdata_fast / chi_sim (tesseract-ocr) · Apache 2.0\n'+read('ocr-license.txt')}
    script='\n'.join('const '+name+'='+json.dumps(value,ensure_ascii=False)+';' for name,value in data.items())+'\n'+'\n'.join(read(name) for name in ['app.js','pronounce.js','hand-model.js','paper.js','camera.js','dictate.js','updates.js','study.js'])
    return read('app.html').replace('</style>',read('update.css')+'</style>').replace('JS_HERE',script).replace('DATA_HERE',json.dumps(records,ensure_ascii=False)).replace('AUDIO_HERE',json.dumps(audio))
