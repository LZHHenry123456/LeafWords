import hashlib,struct,zipfile,subprocess
from pathlib import Path

def inspect(binary,signed):
    count,length=struct.unpack_from('<II',binary,16)
    cursor=32
    signature=None
    segments={}
    entry=None
    first=None
    for index in range(count):
        command,size=struct.unpack_from('<II',binary,cursor)
        assert size>=8 and size%8==0
        if command==25:
            name=binary[cursor+8:cursor+24].rstrip(b'\0').decode('ascii')
            address,vm_size,offset,file_size=struct.unpack_from('<4Q',binary,cursor+24)
            assert offset%16384==address%16384==0 and file_size<=vm_size, name
            assert offset+file_size<=len(binary), name
            if name!='__LINKEDIT':
                assert vm_size%16384==file_size%16384==0, name
            segments[name]=(offset,file_size)
            if name=='__TEXT':
                first=struct.unpack_from('<I',binary,cursor+120)[0]
        if command==0x80000028:
            entry=struct.unpack_from('<Q',binary,cursor+8)[0]
        if command==29:
            signature=struct.unpack_from('<II',binary,cursor+8)
        cursor+=size
    assert segments['__TEXT'][0]==0 and first<=entry<segments['__TEXT'][1]
    assert sum(segments['__LINKEDIT'])==len(binary)
    assert cursor==32+length and first-cursor>=16352 and not any(binary[cursor:first])
    print('Free space:',first-cursor)
    if not signed:
        assert signature is None
        return
    start,size=signature
    assert start>=segments['__LINKEDIT'][0] and start+size==len(binary)
    magic,total,slots=struct.unpack_from('>III',binary,start)
    assert magic==0xfade0cc0 and total<=size
    offsets=dict(struct.unpack_from('>II',binary,start+12+slot*8) for slot in range(slots))
    directory=start+offsets[0]
    magic,length,version,flags,hash_start,identity,special,pages,limit,hash_length,hash_type,platform,shift=struct.unpack_from('>9I4B',binary,directory)
    assert magic==0xfade0c02 and limit==start and hash_type==2 and hash_length==32
    stride=1<<shift
    assert pages==(limit+stride-1)//stride
    for index in range(pages):
        expected=hashlib.sha256(binary[index*stride:min((index+1)*stride,limit)]).digest()
        location=directory+hash_start+index*hash_length
        assert binary[location:location+hash_length]==expected
    print('Verified CodeDirectory:',pages,'SHA-256 pages')
    return binary[directory+identity:].split(b'\0',1)[0].decode()

def resign_test(ipa,folder):
    with zipfile.ZipFile(ipa) as archive:
        source=folder/'resign-input'
        source.write_bytes(archive.read('Payload/LeafWords.app/LeafWords'))
    inspect(source.read_bytes(),False)
    for number in [1,2]:
        destination=folder/f'resign-test-{number}'
        name=f'cn.leafwords.study.test{number}'
        subprocess.run([Path('ios-tools/rcodesign.exe').resolve(),'sign','--binary-identifier',name,source,destination],check=True)
        assert inspect(destination.read_bytes(),True)==name
        source=destination
