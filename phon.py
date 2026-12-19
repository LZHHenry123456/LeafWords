from pathlib import Path
import re
phones=dict(zip('AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH'.split(),'ɑ æ ʌ ɔ aʊ aɪ b tʃ d ð ɛ ɝ eɪ f ɡ h ɪ i dʒ k l m n ŋ oʊ ɔɪ p ɹ s ʃ t θ ʊ u v w j z ʒ'.split()))
dictionary={}
for row in Path('phonetics/cmudict/data/cmudict.dict').read_text('utf8').splitlines():
    key, *tokens=row.split('#')[0].split()
    syllables=sum(token[-1].isdigit() for token in tokens)
    pieces=[];previous=-1
    for index,token in enumerate(tokens):
        if token[-1].isdigit():
            if syllables>1 and token[-1]!='0':
                onset=0 if previous<0 else max(previous+1,index-1)
                if onset>previous+1 and tokens[onset] in ['R','L','W','Y'] and tokens[onset-1] in ['B','D','F','G','K','P','T','V']:onset-=1
                pieces[onset:] = ['ˈ' if token[-1]=='1' else 'ˌ',*pieces[onset:]]
            previous=index
        pieces.append({'AH0':'ə','ER0':'ɚ'}.get(token,phones[token.rstrip('012')]))
    dictionary[key]=''.join(pieces)
dictionary.update({'guitar':'ɡɪˈtɑɹ','honest':'ˈɑnɪst','patient':'ˈpeɪʃənt','confident':'ˈkɑnfədənt','courage':'ˈkɝɪdʒ','friendship':'ˈfɹɛndʃɪp','admiration':'ˌædməˈɹeɪʃən','support':'səˈpɔɹt','improve':'ɪmˈpɹuv','respect':'ɹɪˈspɛkt','survey':'ˈsɝveɪ','a':'ə','the':'ðə','of':'əv','to':'tə','and':'ænd','practise':'ˈpɹæktɪs','metre':'ˈmitɚ','kilometre':'kɪˈlɑmətɚ','neighbour':'ˈneɪbɚ','programme':'ˈpɹoʊɡɹæm','centre':'ˈsɛntɚ','sb':'ˈsʌmbədi','sth':'ˈsʌmθɪŋ','somebody':'ˈsʌmbədi','read':'ɹid','live':'lɪv','use':'juz','produce':'pɹəˈdus','object':'ˈɑbdʒɛkt','desert':'ˈdɛzɚt','present':'ˈpɹɛzənt','record':'ˈɹɛkɚd'})
dictionary['sandcastle']='ˈsændˌkæsəl'
missing=set()
def ipa(text):
    tokens=re.findall("[a-z]+(?:'[a-z]+)?|/",text.lower());result=[]
    for token in tokens:
        if token=='/': result.append('或');continue
        if token not in dictionary:missing.add(token)
        result.append(dictionary.get(token,'?'))
    return ' '.join(result)
if __name__=='__main__':
    from words import records
    for group,en,cn,note in records:ipa(en)
    print('unmapped',missing)
